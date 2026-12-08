import { DEMO_POINTS, DEMO_PROGRAM } from '../../data/programs/demo';
import type { RobotDefinition } from '../../types/robot';
import {
  getPosition,
  multiply,
  norm,
  poseFromXyzAbc,
  rotation,
  rotationPart,
  sub,
  translation,
  withPosition,
  type Mat4,
} from '../../utils/math';
import { clamp, degArrayToRad, degToRad } from '../../utils/units';
import { forwardKinematics } from '../kinematics/fk';
import { solveIK, type IkResult } from '../kinematics/ik';
import { checkJointLimits, clampJoint, describeViolation } from '../kinematics/limits';
import { planLinearMove, sampleLinearMove, type LinearMotionPlan } from '../trajectory/linear';
import {
  planJointMove,
  sampleJointMove,
  type JointMotionPlan,
  type ProfileKind,
} from '../trajectory/profiles';
import type { MotionType, ProgramInstruction, ProgramState, Waypoint } from './program';
import type {
  CartesianAxis,
  CartesianFrame,
  CommandResult,
  ContinuousCartesianJog,
  ContinuousJog,
  ControllerEvent,
  ControllerState,
  EventLevel,
  IkStatus,
  OperatingMode,
  RobotCommand,
} from './types';

/** Fraction of a joint's max velocity used by continuous (hold-to-jog) jogging. */
export const JOG_VELOCITY_FRACTION = 0.25;
/** Continuous Cartesian jog speeds at 100% override. */
export const CART_JOG_LINEAR_MM_S = 100;
export const CART_JOG_ANGULAR_DEG_S = 30;
const MAX_EVENTS = 200;
/**
 * IK settings for tracking a moving setpoint every 1 ms. The per-step motion is far below the
 * default 0.1 mm tolerance, so the tolerance must be much tighter or the solver would skip
 * steps and the robot would move in jerks.
 */
const TRACKING_IK = {
  maxIterations: 12,
  positionToleranceMm: 0.0005,
  orientationToleranceDeg: 0.0005,
};

export type ActiveMotion =
  { kind: 'joint'; plan: JointMotionPlan } | { kind: 'linear'; plan: LinearMotionPlan };

export interface ProgramSnapshot {
  instructions: ProgramInstruction[];
  index: number;
  running: boolean;
  single: boolean;
  pathLengthMm: number;
  cycleSeconds: number;
  lastCycle: ProgramState['lastCycle'];
}

export interface ControllerSnapshot {
  q: number[];
  qd: number[];
  mode: OperatingMode;
  state: ControllerState;
  speedOverride: number;
  profile: ProfileKind;
  gripper: { opening: number; target: number };
  activeMotion: ActiveMotion | null;
  /** Fraction of the active motion completed, 0..1. */
  motionProgress: number;
  jog: ContinuousJog | null;
  cartJog: ContinuousCartesianJog | null;
  lastIk: IkStatus | null;
  waypoints: Waypoint[];
  program: ProgramSnapshot;
  simTime: number;
  events: ControllerEvent[];
}

const MODE_LABEL: Record<OperatingMode, string> = {
  manual: 'Manual',
  teach: 'Teach',
  auto: 'Automatic',
  simulation: 'Simulation',
};

const ESTOP_REFUSAL: CommandResult = { ok: false, reason: 'E-stop active. Press Reset first.' };

/**
 * Motion controller: validates commands, runs the operating-state machine and advances
 * motion on each simulation step. Pure TypeScript with no rendering dependencies.
 *
 * States: ready -> moving -> ready, moving <-> paused, any -> estop -> (RESET) -> ready.
 * E-stop is a latched state, not a pause: it discards the active motion and the running
 * program, and refuses every motion command until an explicit RESET.
 */
export class RobotController {
  readonly def: RobotDefinition;
  private q: number[];
  private qd: number[];
  private mode: OperatingMode = 'manual';
  private state: ControllerState = 'ready';
  private speedOverride = 0.3;
  private profileKind: ProfileKind = 'scurve';
  private gripper: { opening: number; target: number };
  private motion: ActiveMotion | null = null;
  private motionTime = 0;
  private jog: ContinuousJog | null = null;
  private cartJog: (ContinuousCartesianJog & { target: Mat4 }) | null = null;
  private lastIk: IkStatus | null = null;
  private waypoints: Waypoint[] = [];
  private program: ProgramState = {
    instructions: [],
    index: 0,
    running: false,
    single: false,
    cycleStart: 0,
    pathLengthMm: 0,
    lastCycle: null,
  };
  private lastTcp: number[] | null = null;
  private nextId = 0;
  private simTime = 0;
  private events: ControllerEvent[] = [];
  private eventId = 0;
  private version = 0;

  constructor(
    def: RobotDefinition,
    options: { initialDeg?: number[]; demoProgram?: boolean } = {},
  ) {
    this.def = def;
    this.q = degArrayToRad(options.initialDeg ?? def.poses.home);
    this.qd = this.q.map(() => 0);
    this.gripper = { opening: def.gripper.strokeMm, target: def.gripper.strokeMm };
    if (options.demoProgram !== false) this.loadDemoProgram();
    this.log('info', 'Controller ready. Robot at home.');
  }

  /** Increments whenever anything observable changes. */
  get revision(): number {
    return this.version;
  }

  snapshot(): ControllerSnapshot {
    const p = this.program;
    return {
      q: [...this.q],
      qd: [...this.qd],
      mode: this.mode,
      state: this.state,
      speedOverride: this.speedOverride,
      profile: this.profileKind,
      gripper: { ...this.gripper },
      activeMotion: this.motion,
      motionProgress: this.motion
        ? Math.min(1, this.motionTime / Math.max(1e-9, this.motion.plan.duration))
        : 0,
      jog: this.jog ? { ...this.jog } : null,
      cartJog: this.cartJog
        ? { axis: this.cartJog.axis, direction: this.cartJog.direction, frame: this.cartJog.frame }
        : null,
      lastIk: this.lastIk,
      waypoints: this.waypoints,
      program: {
        instructions: p.instructions,
        index: p.index,
        running: p.running,
        single: p.single,
        pathLengthMm: p.pathLengthMm,
        cycleSeconds: p.running ? this.simTime - p.cycleStart : (p.lastCycle?.seconds ?? 0),
        lastCycle: p.lastCycle,
      },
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

    if (this.jog) this.stepJointJog(dt);
    if (this.cartJog) this.stepCartesianJog(dt);
    if (this.motion) this.stepMotion(dt);

    if (this.gripper.opening !== this.gripper.target) {
      const step = this.def.gripper.speedMmS * dt;
      const diff = this.gripper.target - this.gripper.opening;
      this.gripper.opening =
        Math.abs(diff) <= step
          ? this.gripper.target
          : this.gripper.opening + Math.sign(diff) * step;
    }

    this.qd = this.q.map((v, i) => (v - prev[i]) / dt);
    if (this.program.running) {
      const p = forwardKinematics(this.def, this.q).position;
      if (this.lastTcp) this.program.pathLengthMm += norm(sub(p, this.lastTcp as typeof p));
      this.lastTcp = p;
    }
    const busy =
      this.motion !== null ||
      this.jog !== null ||
      this.cartJog !== null ||
      this.gripper.opening !== this.gripper.target;
    this.state = busy ? 'moving' : 'ready';
    this.version++;
  }

  // ---------------------------------------------------------------- commands

  private handle(cmd: RobotCommand): CommandResult {
    switch (cmd.type) {
      case 'ESTOP':
        if (this.state === 'estop') return { ok: true };
        this.haltAll();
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

      case 'SET_PROFILE':
        this.profileKind = cmd.profile;
        this.log(
          'info',
          `Motion profile: ${cmd.profile === 'scurve' ? 'S-curve' : 'trapezoidal'}.`,
        );
        return { ok: true };

      case 'SET_MODE':
        if (this.state === 'moving' || this.state === 'paused' || this.program.running) {
          return { ok: false, reason: 'Stop the robot before changing mode.' };
        }
        if (this.state === 'estop') return ESTOP_REFUSAL;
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
        if (this.program.running) this.log('info', 'Program stopped.');
        this.haltAll();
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
        return this.startJointMove(target);
      }

      case 'JOG_START': {
        const denied = this.checkJogAllowed() ?? this.checkIdle();
        if (denied) return denied;
        const j = this.def.joints[cmd.joint];
        const atLimit =
          (cmd.direction > 0 && this.q[cmd.joint] >= degToRad(j.maxDeg) - 1e-9) ||
          (cmd.direction < 0 && this.q[cmd.joint] <= degToRad(j.minDeg) + 1e-9);
        if (atLimit) {
          return {
            ok: false,
            reason: `${j.id} is at its ${cmd.direction > 0 ? '+' + j.maxDeg : j.minDeg}° limit.`,
          };
        }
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
        const base =
          this.motion?.kind === 'linear'
            ? this.motion.plan.endPose
            : forwardKinematics(this.def, this.motion ? this.motion.plan.to : this.q).tcp;
        return this.startLinearMove(displacePose(base, cmd.axis, cmd.delta, cmd.frame));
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
        if (this.state === 'estop') return ESTOP_REFUSAL;
        const denied = this.checkIdle() ?? this.checkProgramIdle();
        if (denied) return denied;
        if (cmd.label)
          this.log('info', `${cmd.motion === 'LIN' ? 'Linear move' : 'Move'} to ${cmd.label}.`);
        const target = poseFromXyzAbc(cmd.position, cmd.orientation);
        return cmd.motion === 'LIN' ? this.startLinearMove(target) : this.moveToTarget(target);
      }

      case 'MOVE_J': {
        if (this.state === 'estop') return ESTOP_REFUSAL;
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        if (cmd.label) this.log('info', `Move to ${cmd.label}.`);
        return this.startJointMove(cmd.target);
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
        if (this.state === 'estop') return ESTOP_REFUSAL;
        if (this.state === 'paused') return { ok: false, reason: 'Controller paused.' };
        this.gripper.target = cmd.action === 'open' ? this.def.gripper.strokeMm : 0;
        this.state = 'moving';
        this.log('info', `Gripper ${cmd.action === 'open' ? 'opening' : 'closing'}.`);
        return { ok: true };
      }

      // ---- teach and program
      case 'TEACH_SAVE': {
        if (this.mode !== 'teach') return { ok: false, reason: 'Saving points needs Teach mode.' };
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        const name = this.nextPointName();
        const wp = this.addWaypoint(name, [...this.q]);
        const instr: ProgramInstruction = { id: this.id('i'), waypointId: wp.id, motion: 'PTP' };
        const at = Math.min(this.program.instructions.length, this.program.index + 1);
        this.program.instructions = [
          ...this.program.instructions.slice(0, at),
          instr,
          ...this.program.instructions.slice(at),
        ];
        this.program.index = at;
        this.log('info', `Taught ${name} as instruction ${at + 1}.`);
        return { ok: true };
      }

      case 'TEACH_TOUCHUP': {
        if (this.mode !== 'teach') return { ok: false, reason: 'Touch-up needs Teach mode.' };
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        const instr = this.findInstruction(cmd.instructionId);
        if (!instr) return { ok: false, reason: 'Unknown instruction.' };
        this.waypoints = this.waypoints.map((w) =>
          w.id === instr.waypointId
            ? { ...w, q: [...this.q], pose: forwardKinematics(this.def, this.q).tcp }
            : w,
        );
        this.log('info', `Touched up ${this.waypointOf(instr)?.name}.`);
        return { ok: true };
      }

      case 'PROGRAM_SET_MOTION': {
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        this.program.instructions = this.program.instructions.map((i) =>
          i.id === cmd.instructionId ? { ...i, motion: cmd.motion } : i,
        );
        return { ok: true };
      }

      case 'PROGRAM_MOVE': {
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        const list = [...this.program.instructions];
        const i = list.findIndex((x) => x.id === cmd.instructionId);
        const j = i + cmd.offset;
        if (i < 0 || j < 0 || j >= list.length)
          return { ok: false, reason: 'Cannot move further.' };
        [list[i], list[j]] = [list[j], list[i]];
        this.program.instructions = list;
        return { ok: true };
      }

      case 'PROGRAM_DELETE': {
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        const list = this.program.instructions.filter((x) => x.id !== cmd.instructionId);
        this.program.instructions = list;
        const used = new Set(list.map((x) => x.waypointId));
        this.waypoints = this.waypoints.filter((w) => used.has(w.id));
        this.program.index = Math.min(this.program.index, Math.max(0, list.length - 1));
        return { ok: true };
      }

      case 'PROGRAM_SELECT': {
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        if (cmd.index < 0 || cmd.index >= this.program.instructions.length) {
          return { ok: false, reason: 'No such instruction.' };
        }
        this.program.index = cmd.index;
        return { ok: true };
      }

      case 'GO_TO_INSTRUCTION': {
        if (this.state === 'estop') return ESTOP_REFUSAL;
        const denied = this.checkIdle() ?? this.checkProgramIdle();
        if (denied) return denied;
        const idx = this.program.instructions.findIndex((x) => x.id === cmd.instructionId);
        if (idx < 0) return { ok: false, reason: 'Unknown instruction.' };
        const r = this.startInstruction(idx);
        if (r.ok) this.program.index = idx;
        return r;
      }

      case 'RUN_PROGRAM':
      case 'STEP_PROGRAM': {
        if (this.state === 'estop') return ESTOP_REFUSAL;
        const single = cmd.type === 'STEP_PROGRAM';
        const allowed: OperatingMode[] = single
          ? ['teach', 'auto', 'simulation']
          : ['auto', 'simulation'];
        if (!allowed.includes(this.mode)) {
          return {
            ok: false,
            reason: single
              ? 'Stepping a program needs Teach, Auto or Simulation mode.'
              : 'Running a program needs Auto or Simulation mode.',
          };
        }
        if (this.program.running) return { ok: false, reason: 'Program is already running.' };
        const denied = this.checkIdle();
        if (denied) return denied;
        if (!this.program.instructions.length)
          return { ok: false, reason: 'The program is empty.' };
        const p = this.program;
        if (p.index >= p.instructions.length) p.index = 0;
        if (p.index === 0 || !single) {
          p.cycleStart = this.simTime;
          p.pathLengthMm = 0;
        }
        this.lastTcp = null;
        p.running = true;
        p.single = single;
        if (!single && p.index === 0) this.log('info', 'Program cycle started.');
        const r = this.startInstruction(p.index);
        if (!r.ok) p.running = false;
        return r;
      }
    }
  }

  // ---------------------------------------------------------------- motion

  private stepJointJog(dt: number): void {
    const { joint, direction } = this.jog!;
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

  private stepMotion(dt: number): void {
    const m = this.motion!;
    this.motionTime += dt;
    if (m.kind === 'joint') {
      const s = sampleJointMove(m.plan, this.motionTime);
      this.q = s.q;
      if (s.done) this.finishMotion();
      return;
    }
    const s = sampleLinearMove(m.plan, this.motionTime);
    const ik = solveIK(this.def, s.pose, this.q, TRACKING_IK);
    if (!ik.ok) {
      this.log('error', `Linear move aborted at ${Math.round(s.s * 100)}%: ${ik.message}`);
      this.haltAll();
      return;
    }
    this.q = ik.q;
    if (s.done) this.finishMotion();
  }

  private finishMotion(): void {
    this.motion = null;
    const p = this.program;
    if (!p.running) return;
    p.index++;
    if (p.index >= p.instructions.length) {
      const seconds = this.simTime - p.cycleStart;
      p.lastCycle = { seconds, pathLengthMm: p.pathLengthMm };
      p.running = false;
      p.index = 0;
      this.log(
        'info',
        `Program cycle complete in ${seconds.toFixed(2)} s, TCP path ${p.pathLengthMm.toFixed(0)} mm.`,
      );
      return;
    }
    if (p.single) {
      p.running = false;
      return;
    }
    const r = this.startInstruction(p.index);
    if (!r.ok) {
      p.running = false;
      this.log('error', `Program stopped at instruction ${p.index + 1}: ${r.reason}`);
    }
  }

  private startInstruction(index: number): CommandResult {
    const instr = this.program.instructions[index];
    const wp = instr && this.waypointOf(instr);
    if (!wp) return { ok: false, reason: 'Instruction has no point.' };
    this.log('info', `${index + 1}: ${instr.motion} ${wp.name}`);
    return instr.motion === 'LIN' ? this.startLinearMove(wp.pose) : this.startJointMove(wp.q);
  }

  /** Solve IK for a TCP target and start a joint-space move to the solution. */
  private moveToTarget(target: Mat4, seed: number[] = this.q): CommandResult {
    const ik = this.solve(target, seed, 150);
    if (!ik.ok) return { ok: false, reason: ik.message };
    if (ik.nearSingular) this.log('warn', 'Target is close to a singularity.');
    return this.startJointMove(ik.q);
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
    const ik = solveIK(this.def, next, this.q, TRACKING_IK);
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

  private startJointMove(target: number[]): CommandResult {
    if (this.state === 'paused')
      return { ok: false, reason: 'Controller paused. Resume or stop first.' };
    const bad = this.checkTarget(target);
    if (bad) return bad;
    this.jog = null;
    this.cartJog = null;
    this.motion = {
      kind: 'joint',
      plan: planJointMove(this.def, this.q, target, this.speedOverride, this.profileKind),
    };
    this.motionTime = 0;
    this.state = 'moving';
    return { ok: true };
  }

  private startLinearMove(target: Mat4): CommandResult {
    if (this.state === 'paused')
      return { ok: false, reason: 'Controller paused. Resume or stop first.' };
    const plan = planLinearMove(this.def, this.q, target, this.speedOverride, this.profileKind);
    if (!plan.ok) {
      this.lastIk = {
        ok: false,
        message: plan.reason,
        iterations: 0,
        positionErrorMm: NaN,
        orientationErrorDeg: NaN,
      };
      return { ok: false, reason: plan.reason };
    }
    this.jog = null;
    this.cartJog = null;
    this.motion = { kind: 'linear', plan: plan.plan };
    this.motionTime = 0;
    this.state = 'moving';
    return { ok: true };
  }

  private haltAll(): void {
    this.motion = null;
    this.jog = null;
    this.cartJog = null;
    this.program.running = false;
  }

  // ---------------------------------------------------------------- checks

  private checkTarget(target: number[]): CommandResult | null {
    const violations = checkJointLimits(this.def, target);
    if (violations.length)
      return { ok: false, reason: `Target outside ${describeViolation(violations[0])}.` };
    return null;
  }

  private checkJogAllowed(): CommandResult | null {
    if (this.state === 'estop') return ESTOP_REFUSAL;
    if (this.state === 'paused')
      return { ok: false, reason: 'Controller paused. Resume or stop first.' };
    if (this.mode !== 'manual' && this.mode !== 'teach') {
      return { ok: false, reason: 'Jogging needs Manual or Teach mode.' };
    }
    return this.checkProgramIdle();
  }

  private checkIdle(): CommandResult | null {
    if (this.motion) return { ok: false, reason: 'Robot is executing a move.' };
    return null;
  }

  private checkProgramIdle(): CommandResult | null {
    if (this.program.running) return { ok: false, reason: 'A program is running. Stop it first.' };
    return null;
  }

  // ---------------------------------------------------------------- program helpers

  private loadDemoProgram(): void {
    const byName = new Map<string, Waypoint>();
    let seed = degArrayToRad(this.def.poses.home);
    for (const pt of DEMO_POINTS) {
      let q: number[] | null = null;
      if (pt.pose === 'home') q = degArrayToRad(this.def.poses.home);
      else if (pt.position && pt.orientation) {
        const ik = solveIK(
          this.def,
          poseFromXyzAbc(pt.position, degArrayToRad(pt.orientation) as [number, number, number]),
          seed,
        );
        if (ik.ok) q = ik.q;
      }
      if (!q) continue;
      seed = q;
      byName.set(pt.name, this.addWaypoint(pt.name, q));
    }
    this.program.instructions = DEMO_PROGRAM.filter((s) => byName.has(s.point)).map((s) => ({
      id: this.id('i'),
      waypointId: byName.get(s.point)!.id,
      motion: s.motion as MotionType,
    }));
  }

  private addWaypoint(name: string, q: number[]): Waypoint {
    const wp: Waypoint = { id: this.id('w'), name, q, pose: forwardKinematics(this.def, q).tcp };
    this.waypoints = [...this.waypoints, wp];
    return wp;
  }

  private nextPointName(): string {
    let n = 1;
    const names = new Set(this.waypoints.map((w) => w.name));
    while (names.has(`P${n}`)) n++;
    return `P${n}`;
  }

  private findInstruction(id: string): ProgramInstruction | undefined {
    return this.program.instructions.find((i) => i.id === id);
  }

  private waypointOf(instr: ProgramInstruction): Waypoint | undefined {
    return this.waypoints.find((w) => w.id === instr.waypointId);
  }

  private id(prefix: string): string {
    return `${prefix}${++this.nextId}`;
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
    p[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] += delta;
    return withPosition(pose, p);
  }
  return withPosition(
    multiply(rotation(axis.slice(1) as 'x' | 'y' | 'z', delta), rotationPart(pose)),
    getPosition(pose),
  );
}
