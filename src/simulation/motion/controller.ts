import type { RobotDefinition } from '../../types/robot';
import { clamp, degArrayToRad, degToRad } from '../../utils/units';
import { checkJointLimits, clampJoint, describeViolation } from '../kinematics/limits';
import { planJointMove, sampleJointMove, type JointMotionPlan } from '../trajectory/profiles';
import type {
  CommandResult,
  ContinuousJog,
  ControllerEvent,
  ControllerState,
  EventLevel,
  OperatingMode,
  RobotCommand,
} from './types';

/** Fraction of a joint's max velocity used by continuous (hold-to-jog) jogging. */
export const JOG_VELOCITY_FRACTION = 0.25;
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
        return { ok: true };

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
