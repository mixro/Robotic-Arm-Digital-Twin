import type { RobotDefinition } from '../../types/robot';
import { clamp, degArrayToRad, degToRad } from '../../utils/units';
import { forwardKinematics } from '../kinematics/fk';
import { solveIK, type IkResult } from '../kinematics/ik';
import { checkJointLimits, clampJoint, describeViolation } from '../kinematics/limits';
import {
  multiply,
  poseFromXyzAbc,
  rotation,
  rotationPart,
  translation,
  withPosition,
  getPosition,
  type Mat4,
} from '../../utils/math';
import { planJointMove, sampleJointMove, type JointMotionPlan } from '../trajectory/profiles';
import type {
  CartesianAxis,
  CartesianFrame,
  CommandResult,
  ContinuousCartesianJog,
  IkStatus,
  ContinuousJog,
  ControllerEvent,
  ControllerState,
  EventLevel,
  OperatingMode,
  RobotCommand,
} from './types';

/** Fraction of a joint's max velocity used by continuous (hold-to-jog) jogging. */
export const JOG_VELOCITY_FRACTION = 0.25;
/** Continuous Cartesian jog speeds at 100% override. */
export const CART_JOG_LINEAR_MM_S = 100;
export const CART_JOG_ANGULAR_DEG_S = 30;
const MAX_EVENTS = 200;

export interface ControllerSnapshot {
  q: number[];
  qd: number[];
  mode: OperatingMode;
  state: ControllerState;
  speedOverride: number;
  gripper: { opening: number; target: number };
  activeMotion: JointMotionPlan | null;
  jog: ContinuousJog | null;
  cartJog: ContinuousCartesianJog | null;
  lastIk: IkStatus | null;
  simTime: number;
  events: ControllerEvent[];
}

const MODE_LABEL: Record<OperatingMode, string> = {
  manual: 'Manual',
  teach: 'Teach',
  auto: 'Automatic',
  simulation: 'Simulation',
};

/**
 * Motion controller: validates commands, runs the operating-state machine and advances
 * motion on each simulation step. Pure TypeScript with no rendering dependencies.
 *
 * States: ready -> moving -> ready, moving <-> paused, any -> estop -> (RESET) -> ready.
 * E-stop is a latched state, not a pause: it discards the active motion and refuses every
 * motion command until an explicit RESET.
 */
export class RobotController {
  readonly def: RobotDefinition;
  private q: number[];
  private qd: number[];
  private mode: OperatingMode = 'manual';
  private state: ControllerState = 'ready';
  private speedOverride = 0.3;
  private gripper: { opening: number; target: number };
  private motion: JointMotionPlan | null = null;
  private motionTime = 0;
  private jog: ContinuousJog | null = null;
  private cartJog: (ContinuousCartesianJog & { target: Mat4 }) | null = null;
  private lastIk: IkStatus | null = null;
  private simTime = 0;
  private events: ControllerEvent[] = [];
  private eventId = 0;
  private version = 0;

  constructor(def: RobotDefinition, initialDeg: number[] = def.poses.home) {
    this.def = def;
    this.q = degArrayToRad(initialDeg);
    this.qd = this.q.map(() => 0);
    this.gripper = { opening: def.gripper.strokeMm, target: def.gripper.strokeMm };
    this.log('info', 'Controller ready. Robot at home.');
  }

  /** Increments whenever anything observable changes. */
  get revision(): number {
    return this.version;
  }

  snapshot(): ControllerSnapshot {
    return {
      q: [...this.q],
      qd: [...this.qd],
      mode: this.mode,
      state: this.state,
      speedOverride: this.speedOverride,
      gripper: { ...this.gripper },
      activeMotion: this.motion,
      jog: this.jog ? { ...this.jog } : null,
      cartJog: this.cartJog
        ? { axis: this.cartJog.axis, direction: this.cartJog.direction, frame: this.cartJog.frame }
        : null,
      lastIk: this.lastIk,
      simTime: this.simTime,
      events: this.events,
    };
  }

  dispatch(cmd: RobotCommand): CommandResult {
    const result = this.handle(cmd);
    if (!result.ok) this.log('warn', `Refused: ${result.reason}`);
    this.version++;
    return result;
  }

  /** Advance the simulation by `dt` seconds. */
  tick(dt: number): void {
    if (this.state === 'estop' || this.state === 'paused') {
      this.qd = this.q.map(() => 0);
      return;
    }
    this.simTime += dt;
    const prev = [...this.q];

    if (this.jog) {
      const { joint, direction } = this.jog;
      const j = this.def.joints[joint];
      const next =
        this.q[joint] +
        direction * degToRad(j.maxVelDegS) * this.speedOverride * JOG_VELOCITY_FRACTION * dt;
      const clamped = clampJoint(this.def, joint, next);
      this.q[joint] = clamped;
      if (clamped !== next) {
        this.log(
          'warn',
          `${j.id} reached its ${direction > 0 ? '+' + j.maxDeg : j.minDeg}° limit. Jog stopped.`,
        );
        this.jog = null;
      }
    }

    if (this.cartJog) this.stepCartesianJog(dt);

    if (this.motion) {
      this.motionTime += dt;
      const sample = sampleJointMove(this.motion, this.motionTime);
      this.q = sample.q;
      if (sample.done) this.motion = null;
    }

    if (this.gripper.opening !== this.gripper.target) {
      const step = this.def.gripper.speedMmS * dt;
      const diff = this.gripper.target - this.gripper.opening;
      this.gripper.opening =
        Math.abs(diff) <= step
          ? this.gripper.target
          : this.gripper.opening + Math.sign(diff) * step;
    }

    this.qd = this.q.map((v, i) => (v - prev[i]) / dt);
    const busy =
      this.motion !== null || this.jog !== null || this.gripper.opening !== this.gripper.target;
    this.state = busy ? 'moving' : 'ready';
    this.version++;
  }

  private handle(cmd: RobotCommand): CommandResult {
    switch (cmd.type) {
      case 'ESTOP':
        if (this.state === 'estop') return { ok: true };
        this.motion = null;
        this.jog = null;
        this.cartJog = null;
        this.gripper.target = this.gripper.opening;
        this.qd = this.q.map(() => 0);
        this.state = 'estop';
        this.log('error', 'EMERGENCY STOP: motion halted and active command discarded.');
        return { ok: true };

      case 'RESET':
        if (this.state !== 'estop') return { ok: false, reason: 'Controller is not in E-stop.' };
        this.state = 'ready';
        this.log('info', 'E-stop reset by operator. Controller ready.');
        return { ok: true };

      case 'SET_SPEED':
        this.speedOverride = clamp(cmd.value, 0.01, 1);
        return { ok: true };

      case 'SET_MODE':
        if (this.state === 'moving' || this.state === 'paused') {
          return { ok: false, reason: 'Stop the robot before changing mode.' };
        }
        if (this.state === 'estop')
          return { ok: false, reason: 'E-stop active. Press Reset first.' };
        this.mode = cmd.mode;
        this.log('info', `Mode: ${MODE_LABEL[cmd.mode]}`);
        return { ok: true };

      case 'PAUSE':
        if (this.state !== 'moving') return { ok: false, reason: 'Nothing is moving.' };
        this.jog = null;
        this.cartJog = null;
        this.state = 'paused';
        this.log('info', 'Motion paused.');
        return { ok: true };

      case 'RESUME':
        if (this.state !== 'paused') return { ok: false, reason: 'Controller is not paused.' };
        this.state = 'moving';
        this.log('info', 'Motion resumed.');
        return { ok: true };

      case 'STOP':
        if (this.state === 'estop') return { ok: true };
        this.motion = null;
        this.jog = null;
        this.cartJog = null;
        this.gripper.target = this.gripper.opening;
        this.state = 'ready';
        this.log('info', 'Motion stopped.');
        return { ok: true };

      case 'SET_JOINT': {
        const denied = this.checkJogAllowed() ?? this.checkIdle();
        if (denied) return denied;
        const target = [...this.q];
        target[cmd.joint] = cmd.value;
        const bad = this.checkTarget(target);
        if (bad) return bad;
        this.q = target;
        this.version++;
        return { ok: true };
      }

      case 'JOG_JOINT': {
        const denied = this.checkJogAllowed();
        if (denied) return denied;
        const target = [...this.q];
        target[cmd.joint] += cmd.delta;
        return this.startMove(target);
      }

      case 'JOG_START': {
        const denied = this.checkJogAllowed() ?? this.checkIdle();
        if (denied) return denied;
        const j = this.def.joints[cmd.joint];
        const atLimit =
          (cmd.direction > 0 && this.q[cmd.joint] >= degToRad(j.maxDeg) - 1e-9) ||
          (cmd.direction < 0 && this.q[cmd.joint] <= degToRad(j.minDeg) + 1e-9);
        if (atLimit)
          return {
            ok: false,
            reason: `${j.id} is at its ${cmd.direction > 0 ? '+' + j.maxDeg : j.minDeg}° limit.`,
          };
        this.jog = { joint: cmd.joint, direction: cmd.direction };
        this.state = 'moving';
        return { ok: true };
      }

      case 'JOG_STOP':
        this.jog = null;
        this.cartJog = null;
        return { ok: true };

      case 'JOG_CARTESIAN': {
        const denied = this.checkJogAllowed();
        if (denied) return denied;
        // Repeated taps chain from the end of the move in progress.
        const from = this.motion ? this.motion.to : this.q;
        const current = forwardKinematics(this.def, from).tcp;
        return this.moveToTarget(displacePose(current, cmd.axis, cmd.delta, cmd.frame), from);
      }

      case 'CART_JOG_START': {
        const denied = this.checkJogAllowed() ?? this.checkIdle();
        if (denied) return denied;
        this.jog = null;
        this.cartJog = {
          axis: cmd.axis,
          direction: cmd.direction,
          frame: cmd.frame,
          target: forwardKinematics(this.def, this.q).tcp,
        };
        this.state = 'moving';
        return { ok: true };
      }

      case 'MOVE_TO_POSE': {
        if (this.state === 'estop')
          return { ok: false, reason: 'E-stop active. Press Reset first.' };
        const denied = this.checkIdle();
        if (denied) return denied;
        if (cmd.label) this.log('info', `Move to ${cmd.label}.`);
        return this.moveToTarget(poseFromXyzAbc(cmd.position, cmd.orientation));
      }

      case 'MOVE_J': {
        if (this.state === 'estop')
          return { ok: false, reason: 'E-stop active. Press Reset first.' };
        if (cmd.label) this.log('info', `Move to ${cmd.label}.`);
        return this.startMove(cmd.target);
      }

      case 'HOME':
        return this.handle({
          type: 'MOVE_J',
          target: degArrayToRad(this.def.poses.home),
          label: 'Home',
        });

      case 'READY':
        return this.handle({
          type: 'MOVE_J',
          target: degArrayToRad(this.def.poses.ready),
          label: 'Ready',
        });

      case 'GRIPPER': {
        if (this.state === 'estop')
          return { ok: false, reason: 'E-stop active. Press Reset first.' };
        if (this.state === 'paused') return { ok: false, reason: 'Controller paused.' };
        this.gripper.target = cmd.action === 'open' ? this.def.gripper.strokeMm : 0;
        this.state = 'moving';
        this.log('info', `Gripper ${cmd.action === 'open' ? 'opening' : 'closing'}.`);
        return { ok: true };
      }
    }
  }

  /** Solve IK for a TCP target and start a joint-space move to the solution. */
  private moveToTarget(target: Mat4, seed: number[] = this.q): CommandResult {
    const ik = this.solve(target, seed, 150);
    if (!ik.ok) return { ok: false, reason: ik.message };
    if (ik.nearSingular) this.log('warn', 'Target is close to a singularity.');
    return this.startMove(ik.q);
  }

  private solve(target: Mat4, seed: number[], maxIterations: number): IkResult {
    const ik = solveIK(this.def, target, seed, { maxIterations });
    this.lastIk = {
      ok: ik.ok,
      message: ik.message,
      iterations: ik.iterations,
      positionErrorMm: ik.positionErrorMm,
      orientationErrorDeg: ik.orientationErrorDeg,
    };
    return ik;
  }

  /** Advance the Cartesian setpoint and track it with IK; stop with a reason if it cannot. */
  private stepCartesianJog(dt: number): void {
    const jog = this.cartJog!;
    const linear = jog.axis === 'x' || jog.axis === 'y' || jog.axis === 'z';
    const speed = linear ? CART_JOG_LINEAR_MM_S : degToRad(CART_JOG_ANGULAR_DEG_S);
    const next = displacePose(
      jog.target,
      jog.axis,
      jog.direction * speed * this.speedOverride * dt,
      jog.frame,
    );
    const ik = solveIK(this.def, next, this.q, { maxIterations: 8 });
    if (!ik.ok) {
      this.lastIk = {
        ok: false,
        message: ik.message,
        iterations: ik.iterations,
        positionErrorMm: ik.positionErrorMm,
        orientationErrorDeg: ik.orientationErrorDeg,
      };
      this.log('warn', `Cartesian jog stopped: ${ik.message}`);
      this.cartJog = null;
      return;
    }
    const tooFast = this.def.joints.findIndex(
      (j, i) => Math.abs(ik.q[i] - this.q[i]) / dt > degToRad(j.maxVelDegS) * this.speedOverride,
    );
    if (tooFast >= 0) {
      this.log(
        'warn',
        `Cartesian jog stopped: ${this.def.joints[tooFast].id} would exceed its speed limit (near a singularity).`,
      );
      this.cartJog = null;
      return;
    }
    this.q = ik.q;
    jog.target = next;
  }

  private startMove(target: number[]): CommandResult {
    if (this.state === 'paused')
      return { ok: false, reason: 'Controller paused. Resume or stop first.' };
    const bad = this.checkTarget(target);
    if (bad) return bad;
    this.jog = null;
    this.motion = planJointMove(this.def, this.q, target, this.speedOverride);
    this.motionTime = 0;
    this.state = 'moving';
    return { ok: true };
  }

  private checkTarget(target: number[]): CommandResult | null {
    const violations = checkJointLimits(this.def, target);
    if (violations.length)
      return { ok: false, reason: `Target outside ${describeViolation(violations[0])}.` };
    return null;
  }

  private checkJogAllowed(): CommandResult | null {
    if (this.state === 'estop') return { ok: false, reason: 'E-stop active. Press Reset first.' };
    if (this.state === 'paused')
      return { ok: false, reason: 'Controller paused. Resume or stop first.' };
    if (this.mode !== 'manual' && this.mode !== 'teach') {
      return { ok: false, reason: 'Jogging needs Manual or Teach mode.' };
    }
    return null;
  }

  private checkIdle(): CommandResult | null {
    if (this.motion) return { ok: false, reason: 'Robot is executing a move.' };
    return null;
  }

  private log(level: EventLevel, message: string): void {
    this.events = [
      { id: ++this.eventId, time: this.simTime, level, message },
      ...this.events,
    ].slice(0, MAX_EVENTS);
  }
}

/** Displace a pose along/about a base-frame axis (about the TCP) or a tool-frame axis. */
export function displacePose(
  pose: Mat4,
  axis: CartesianAxis,
  delta: number,
  frame: CartesianFrame,
): Mat4 {
  const linear = axis === 'x' || axis === 'y' || axis === 'z';
  if (frame === 'tool') {
    const local = linear
      ? translation(axis === 'x' ? delta : 0, axis === 'y' ? delta : 0, axis === 'z' ? delta : 0)
      : rotation(axis.slice(1) as 'x' | 'y' | 'z', delta);
    return multiply(pose, local);
  }
  if (linear) {
    const p = getPosition(pose);
    const i = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
    p[i] += delta;
    return withPosition(pose, p);
  }
  return withPosition(
    multiply(rotation(axis.slice(1) as 'x' | 'y' | 'z', delta), rotationPart(pose)),
    getPosition(pose),
  );
}
