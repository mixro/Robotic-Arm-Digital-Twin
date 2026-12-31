import { PROGRAM_LIBRARY, type LibraryProgram } from '../../data/programs/library';
import { pickPlaceCell } from '../../data/workcells/pick-place-cell';
import type { RobotDefinition, Vec3 } from '../../types/robot';
import type { RobotPlacement, ToolKind, WorkcellDefinition } from '../../types/workcell';
import {
  cellInFrame,
  createSharedWorld,
  DEFAULT_PLACEMENT,
  placementMatrix,
  type SharedWorld,
} from '../cell/world';
import {
  getPosition,
  invertRigid,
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
import {
  dimsOf,
  footprintOf,
  graspHeight,
  resetObject,
  restingPose,
  stationOf,
  supportUnder,
  yawOf,
  type ProcessMark,
  type WorkObjectSnapshot,
  type WorkObjectState,
} from '../workcell/objects';
import {
  planPickAndPlace,
  type ScenarioPlan,
  type ScenarioStep,
  type StepStatus,
  type ToolEffect,
} from '../workcell/pickPlace';
import {
  bodiesInWorld,
  checkCollision,
  describeHit,
  robotBodies,
  type Body,
  type CollisionHit,
} from '../safety/collision';
import {
  DERATED_OVERRIDE,
  FAULTS,
  type ArmedFault,
  type Fault,
  type FaultKind,
} from '../safety/faults';
import type { ProgramInstruction, ProgramState, Waypoint } from './program';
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
/** A shared station is free for others once the tool is this far outside it. */
const ZONE_CLEARANCE_MM = 110;
const NO_MARKS: ProcessMark[] = [];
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
  name: string;
  instructions: ProgramInstruction[];
  index: number;
  running: boolean;
  single: boolean;
  pathLengthMm: number;
  cycleSeconds: number;
  lastCycle: ProgramState['lastCycle'];
}

export interface ScenarioSnapshot {
  name: string;
  route: string;
  steps: ScenarioStep[];
  status: StepStatus[];
  index: number;
  running: boolean;
  single: boolean;
  cycleSeconds: number;
  cycles: number;
  lastCycle: { seconds: number; pathLengthMm: number } | null;
  error: string | null;
  /** Zone the current step is waiting for, and who holds it. */
  waitingFor: { zone: string; holder: string } | null;
}

interface ScenarioState {
  /** What the sequence does, e.g. "Pick and place", "Sort", "Inspect". */
  name: string;
  /** The plan came from runPlan (a line task), not from the station-to-station planner. */
  custom: boolean;
  /** One instruction of a script: zones are held until the tool has left them. */
  script: boolean;
  /** Sim time the current step started (for dwell steps). */
  stepStart: number;
  route: string;
  steps: ScenarioStep[];
  status: StepStatus[];
  index: number;
  running: boolean;
  single: boolean;
  /** The current step's action has been started and is waiting to complete. */
  started: boolean;
  cycleStart: number;
  pathLengthMm: number;
  cycles: number;
  lastCycle: { seconds: number; pathLengthMm: number } | null;
  error: string | null;
  waitingFor: { zone: string; holder: string } | null;
  /** Route requested for the next cycle (station ids); null picks the other station. */
  request: { from?: string; to?: string } | null;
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
  workcell: WorkcellDefinition;
  objects: WorkObjectSnapshot[];
  /** Part held by the gripper, if any. */
  payload: { name: string; massKg: number } | null;
  scenario: ScenarioSnapshot;
  /** Active faults and warnings, newest first. */
  faults: Fault[];
  /** Injected faults waiting for their trigger condition. */
  armedFaults: ArmedFault[];
  collisionChecking: boolean;
  /** Speed limited by an over-temperature warning. */
  derated: boolean;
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
  /** Speed set by a running script (SPEED), on top of the operator's override. */
  programSpeed = 1;
  /** Slower moves within a task, e.g. along a weld seam. */
  private stepSpeed = 1;
  private profileKind: ProfileKind = 'scurve';
  private gripper: { opening: number; target: number };
  private motion: ActiveMotion | null = null;
  private motionTime = 0;
  private jog: ContinuousJog | null = null;
  private cartJog: (ContinuousCartesianJog & { target: Mat4 }) | null = null;
  private lastIk: IkStatus | null = null;
  private waypoints: Waypoint[] = [];
  private program: ProgramState = {
    name: 'Empty',
    instructions: [],
    index: 0,
    running: false,
    single: false,
    cycleStart: 0,
    pathLengthMm: 0,
    lastCycle: null,
  };
  private lastTcp: number[] | null = null;
  /** Robot id within the cell, and its world placement. */
  readonly id: string;
  readonly name: string;
  readonly placement: RobotPlacement;
  readonly tool: ToolKind;
  /** Home joint angles in this cell, degrees. */
  readonly homeDeg: number[];
  readonly base: Mat4;
  private readonly baseInv: Mat4;
  /** Stations, parts and zones shared with the other robots of the cell. */
  readonly world: SharedWorld;
  /** The cell's stations in this robot's base frame. */
  readonly workcell: WorkcellDefinition;
  /** q before the last step, so a cell-level collision can undo it. */
  private prevQ: number[];
  /** Part the closing gripper is closing on; attached when the fingers reach it. */
  private pendingGrasp: WorkObjectState | null = null;
  private faults: Fault[] = [];
  private armedFaults: ArmedFault[] = [];
  private faultId = 0;
  private collisionChecking = true;
  /** Overlap at the previous step, so moving out of a contact is allowed. */
  private lastContactMm = 0;
  private scenario: ScenarioState = {
    name: 'Pick and place',
    custom: false,
    script: false,
    stepStart: 0,
    route: '',
    steps: [],
    status: [],
    index: 0,
    running: false,
    single: false,
    started: false,
    cycleStart: 0,
    pathLengthMm: 0,
    cycles: 0,
    lastCycle: null,
    error: null,
    waitingFor: null,
    request: null,
  };
  private nextId = 0;
  private simTime = 0;
  private events: ControllerEvent[] = [];
  private eventId = 0;
  private version = 0;

  constructor(
    def: RobotDefinition,
    options: {
      initialDeg?: number[];
      demoProgram?: boolean;
      workcell?: WorkcellDefinition;
      /** Share stations, parts and zones with other robots (multi-robot cell). */
      world?: SharedWorld;
      placement?: RobotPlacement;
    } = {},
  ) {
    this.def = def;
    this.placement = options.placement ?? DEFAULT_PLACEMENT;
    this.id = this.placement.id;
    this.name = this.placement.name;
    this.tool = this.placement.tool ?? 'gripper';
    this.base = placementMatrix(this.placement);
    this.baseInv = invertRigid(this.base);
    this.world = options.world ?? createSharedWorld(options.workcell ?? pickPlaceCell);
    this.workcell = cellInFrame(this.world.cell, this.placement);
    this.world.robotNames.set(this.id, this.name);
    this.homeDeg = this.placement.home ?? def.poses.home;
    this.q = degArrayToRad(options.initialDeg ?? this.homeDeg);
    this.prevQ = [...this.q];
    this.qd = this.q.map(() => 0);
    this.gripper = { opening: def.gripper.strokeMm, target: def.gripper.strokeMm };
    if (options.demoProgram !== false) this.loadProgram(PROGRAM_LIBRARY[0]);
    this.planScenario();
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
        name: p.name,
        instructions: p.instructions,
        index: p.index,
        running: p.running,
        single: p.single,
        pathLengthMm: p.pathLengthMm,
        cycleSeconds: p.running ? this.simTime - p.cycleStart : (p.lastCycle?.seconds ?? 0),
        lastCycle: p.lastCycle,
      },
      workcell: this.workcell,
      objects: this.objectSnapshots(),
      payload: this.heldObject()
        ? { name: this.heldObject()!.def.name, massKg: this.heldObject()!.def.massKg }
        : null,
      scenario: this.scenarioSnapshot(),
      faults: this.faults,
      armedFaults: this.armedFaults,
      collisionChecking: this.collisionChecking,
      derated: this.isDerated(),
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
    if (this.state === 'estop' || this.state === 'paused' || this.state === 'fault') {
      this.qd = this.q.map(() => 0);
      return;
    }
    this.simTime += dt;
    const prev = [...this.q];
    this.prevQ = prev;

    if (this.jog) this.stepJointJog(dt);
    if (this.cartJog) this.stepCartesianJog(dt);
    if (this.motion) this.stepMotion(dt);
    if (this.supervise(prev, dt)) return;

    if (this.gripper.opening !== this.gripper.target) {
      const step = this.def.gripper.speedMmS * dt;
      const diff = this.gripper.target - this.gripper.opening;
      this.gripper.opening =
        Math.abs(diff) <= step
          ? this.gripper.target
          : this.gripper.opening + Math.sign(diff) * step;
      if (this.gripper.opening === this.gripper.target) this.gripperArrived();
    }

    this.qd = this.q.map((v, i) => (v - prev[i]) / dt);
    if (this.program.running || this.scenario.running) {
      const p = forwardKinematics(this.def, this.q).position;
      if (this.lastTcp) {
        const d = norm(sub(p, this.lastTcp as typeof p));
        if (this.program.running) this.program.pathLengthMm += d;
        else this.scenario.pathLengthMm += d;
      }
      this.lastTcp = p;
    }
    if (this.scenario.running) this.stepScenario();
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
        this.pendingGrasp = null;
        this.qd = this.q.map(() => 0);
        this.state = 'estop';
        this.log('error', 'EMERGENCY STOP: motion halted and active command discarded.');
        return { ok: true };

      case 'RESET': {
        if (this.state !== 'estop' && !this.faults.length)
          return { ok: false, reason: 'Nothing to reset: no E-stop or active fault.' };
        const was = this.state;
        const n = this.faults.length;
        this.faults = [];
        this.lastContactMm = 0;
        this.state = 'ready';
        if (was === 'estop') this.log('info', 'E-stop reset by operator.');
        if (n) this.log('info', `${n} fault${n > 1 ? 's' : ''} acknowledged by operator.`);
        this.log('info', 'Controller ready.');
        return { ok: true };
      }

      case 'INJECT_FAULT': {
        const spec = FAULTS[cmd.kind];
        if (spec.perJoint && (cmd.joint === undefined || !this.def.joints[cmd.joint]))
          return { ok: false, reason: 'Choose a joint for this fault.' };
        const where = spec.perJoint ? ` on ${this.def.joints[cmd.joint!].id}` : '';
        if (spec.trigger === 'immediate') {
          this.log('warn', `Fault injected: ${spec.title}${where}.`);
          this.raiseFault(cmd.kind, 'Injected by the operator for testing.', cmd.joint);
        } else {
          this.armedFaults = [
            ...this.armedFaults,
            { id: ++this.faultId, kind: cmd.kind, joint: spec.perJoint ? cmd.joint : undefined },
          ];
          this.log('warn', `Fault armed: ${spec.title}${where}. ${spec.description}`);
        }
        return { ok: true };
      }

      case 'DISARM_FAULT':
        this.armedFaults = this.armedFaults.filter((f) => f.id !== cmd.id);
        return { ok: true };

      case 'SET_COLLISION_CHECK':
        this.collisionChecking = cmd.enabled;
        this.lastContactMm = 0;
        this.log(
          cmd.enabled ? 'info' : 'warn',
          `Collision checking ${cmd.enabled ? 'on' : 'OFF: the robot can pass through objects'}.`,
        );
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
        if (
          this.state === 'moving' ||
          this.state === 'paused' ||
          this.program.running ||
          this.scenario.running
        ) {
          return { ok: false, reason: 'Stop the robot before changing mode.' };
        }
        if (this.checkHalted()) return this.checkHalted()!;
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
        if (this.state === 'estop' || this.state === 'fault') return { ok: true };
        if (this.program.running) this.log('info', 'Program stopped.');
        if (this.scenario.running) this.log('info', 'Pick-and-place sequence stopped.');
        this.haltAll();
        this.gripper.target = this.gripper.opening;
        this.pendingGrasp = null;
        this.state = 'ready';
        this.log('info', 'Motion stopped.');
        return { ok: true };

      case 'SET_JOINT': {
        const denied = this.checkJogAllowed() ?? this.checkIdle();
        if (denied) return denied;
        const target = [...this.q];
        target[cmd.joint] = cmd.value;
        const bad = this.checkTarget(target) ?? this.checkPath([this.q, target]);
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
        if (this.checkHalted()) return this.checkHalted()!;
        const denied = this.checkIdle() ?? this.checkProgramIdle();
        if (denied) return denied;
        if (cmd.label)
          this.log('info', `${cmd.motion === 'LIN' ? 'Linear move' : 'Move'} to ${cmd.label}.`);
        const target = poseFromXyzAbc(cmd.position, cmd.orientation);
        return cmd.motion === 'LIN' ? this.startLinearMove(target) : this.moveToTarget(target);
      }

      case 'MOVE_J': {
        if (this.checkHalted()) return this.checkHalted()!;
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        if (cmd.label) this.log('info', `Move to ${cmd.label}.`);
        return this.startJointMove(cmd.target);
      }

      case 'HOME':
        return this.handle({
          type: 'MOVE_J',
          target: degArrayToRad(this.homeDeg),
          label: 'Home',
        });

      case 'READY':
        return this.handle({
          type: 'MOVE_J',
          target: degArrayToRad(this.def.poses.ready),
          label: 'Ready',
        });

      case 'GRIPPER': {
        if (this.checkHalted()) return this.checkHalted()!;
        if (this.state === 'paused') return { ok: false, reason: 'Controller paused.' };
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        this.actuateGripper(cmd.action);
        return { ok: true };
      }

      // ---- workcell and pick-and-place sequence
      case 'WORKCELL_RESET': {
        if (this.checkHalted()) return this.checkHalted()!;
        const denied = this.checkIdle() ?? this.checkProgramIdle();
        if (denied) return denied;
        this.pendingGrasp = null;
        for (const o of this.objects) {
          if (!o.def.startStation) continue;
          resetObject(this.world.cell, o);
        }
        this.world.zones.clear();
        this.scenario.index = 0;
        this.scenario.waitingFor = null;
        this.scenario.request = null;
        this.scenario.error = null;
        this.scenario.custom = false;
        this.scenario.script = false;
        this.scenario.steps = [];
        this.scenario.status = [];
        this.planScenario();
        this.log('info', 'Workcell reset: parts back on their start stations.');
        return { ok: true };
      }

      case 'SCENARIO_RUN':
      case 'SCENARIO_STEP': {
        if (this.checkHalted()) return this.checkHalted()!;
        const single = cmd.type === 'SCENARIO_STEP';
        const allowed: OperatingMode[] = single
          ? ['teach', 'auto', 'simulation']
          : ['auto', 'simulation'];
        if (!allowed.includes(this.mode)) {
          return {
            ok: false,
            reason: single
              ? 'Stepping the sequence needs Teach, Auto or Simulation mode.'
              : 'Running the sequence needs Auto or Simulation mode.',
          };
        }
        const denied = this.checkIdle() ?? this.checkProgramIdle();
        if (denied) return denied;
        if (this.state === 'paused')
          return { ok: false, reason: 'Controller paused. Resume or stop first.' };
        const sc = this.scenario;
        if (cmd.type === 'SCENARIO_RUN' && (cmd.from || cmd.to || cmd.restart)) {
          sc.request = cmd.from || cmd.to ? { from: cmd.from, to: cmd.to } : sc.request;
          sc.index = 0;
        }
        if (sc.index >= sc.steps.length) sc.index = 0;
        if (sc.custom && sc.index > 0) {
          // Continue an interrupted line task where it stopped.
        } else if (sc.index === 0) {
          const planned = this.planScenario();
          if (!planned.ok) return planned;
          sc.cycleStart = this.simTime;
          sc.pathLengthMm = 0;
          this.log('info', `Pick-and-place cycle started: ${sc.route}.`);
        }
        sc.error = null;
        sc.running = true;
        sc.single = single;
        this.lastTcp = null;
        const r = this.startScenarioStep();
        if (!r.ok) this.failScenario(r.reason);
        return r;
      }

      // ---- teach and program
      case 'TEACH_SAVE': {
        if (this.mode !== 'teach') return { ok: false, reason: 'Saving points needs Teach mode.' };
        const denied = this.checkProgramIdle();
        if (denied) return denied;
        const name = this.nextPointName();
        const wp = this.addWaypoint(name, [...this.q]);
        const instr: ProgramInstruction = { id: this.newId('i'), waypointId: wp.id, motion: 'PTP' };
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

      case 'PROGRAM_LOAD': {
        const denied = this.checkIdle() ?? this.checkProgramIdle();
        if (denied) return denied;
        if (this.scenario.running) return { ok: false, reason: 'A sequence is running.' };
        const lib = PROGRAM_LIBRARY.find((p) => p.id === cmd.programId);
        if (!lib) return { ok: false, reason: `Unknown program ${cmd.programId}.` };
        const solved = this.loadProgram(lib);
        const missing = lib.points.length - solved;
        this.log(
          missing ? 'warn' : 'info',
          `Program "${lib.name}" loaded: ${this.program.instructions.length} instructions` +
            (missing ? `, ${missing} point(s) out of reach.` : '.'),
        );
        return { ok: true };
      }

      case 'GO_TO_INSTRUCTION': {
        if (this.checkHalted()) return this.checkHalted()!;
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
        if (this.checkHalted()) return this.checkHalted()!;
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
      direction * degToRad(j.maxVelDegS) * this.override() * JOG_VELOCITY_FRACTION * dt;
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
      const reason = `Linear move aborted at ${Math.round(s.s * 100)}%: ${ik.message}`;
      this.log('error', reason);
      const inScenario = this.scenario.running;
      this.haltAll();
      if (inScenario) this.failScenario(reason);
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
      jog.direction * speed * this.override() * dt,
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
      (j, i) => Math.abs(ik.q[i] - this.q[i]) / dt > degToRad(j.maxVelDegS) * this.override(),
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
    const blocked = this.checkPath(
      Array.from({ length: 41 }, (_, i) => this.q.map((v, j) => v + ((target[j] - v) * i) / 40)),
    );
    if (blocked) return blocked;
    this.jog = null;
    this.cartJog = null;
    this.motion = {
      kind: 'joint',
      plan: planJointMove(this.def, this.q, target, this.override(), this.profileKind),
    };
    this.motionTime = 0;
    this.state = 'moving';
    return { ok: true };
  }

  private startLinearMove(target: Mat4): CommandResult {
    if (this.state === 'paused')
      return { ok: false, reason: 'Controller paused. Resume or stop first.' };
    const plan = planLinearMove(this.def, this.q, target, this.override(), this.profileKind);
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
    const blocked = this.checkPath(plan.plan.checkpoints);
    if (blocked) return blocked;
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
    if (this.scenario.running) {
      this.scenario.running = false;
      this.scenario.started = false;
      const st = this.scenario.status[this.scenario.index];
      if (st === 'active' || st === 'waiting')
        this.scenario.status[this.scenario.index] = 'pending';
      this.scenario.waitingFor = null;
    }
  }

  // ---------------------------------------------------------------- checks

  private checkTarget(target: number[]): CommandResult | null {
    const violations = checkJointLimits(this.def, target);
    if (violations.length)
      return { ok: false, reason: `Target outside ${describeViolation(violations[0])}.` };
    return null;
  }

  private checkJogAllowed(): CommandResult | null {
    if (this.checkHalted()) return this.checkHalted()!;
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
    if (this.scenario.running)
      return { ok: false, reason: 'The pick-and-place sequence is running. Stop it first.' };
    return null;
  }

  // ---------------------------------------------------------------- safety

  private override(): number {
    const v = this.speedOverride * this.programSpeed * this.stepSpeed;
    return this.isDerated() ? Math.min(v, DERATED_OVERRIDE) : v;
  }

  private isDerated(): boolean {
    return this.faults.some((f) => f.kind === 'overtemp');
  }

  private checkHalted(): CommandResult | null {
    if (this.state === 'estop') return ESTOP_REFUSAL;
    if (this.state === 'fault')
      return { ok: false, reason: `Fault active (${this.faults[0]?.code}). Press Reset first.` };
    return null;
  }

  private collisionAt(q: number[]): CollisionHit | null {
    const held = this.heldObject();
    return checkCollision(
      this.def,
      this.workcell,
      q,
      held ? { name: held.def.name, dims: dimsOf(held.def), grasp: held.grasp! } : null,
    );
  }

  /** Refuse a move whose path (joint configurations) would collide deeper than now. */
  private checkPath(path: number[][]): CommandResult | null {
    if (!this.collisionChecking || path.length < 2) return null;
    const start = this.collisionAt(path[0])?.depthMm ?? 0;
    for (let i = 1; i < path.length; i++) {
      const hit = this.collisionAt(path[i]);
      if (hit && hit.depthMm > start + 0.01) {
        const pct = Math.round((i / (path.length - 1)) * 100);
        const reason = `Path blocked at ${pct}%: ${describeHit(hit)}.`;
        this.lastIk = {
          ok: false,
          message: reason,
          iterations: 0,
          positionErrorMm: NaN,
          orientationErrorDeg: NaN,
        };
        return { ok: false, reason };
      }
    }
    return null;
  }

  /**
   * Runs after each motion step: collision checking and armed faults. Returns true if a fault
   * stopped the robot (the step is then undone, so the robot stays where it was clear).
   */
  private supervise(prev: number[], dt: number): boolean {
    const moved = this.q.some((v, i) => v !== prev[i]);
    if (!moved) return false;
    if (this.collisionChecking) {
      const hit = this.collisionAt(this.q);
      const depth = hit?.depthMm ?? 0;
      if (hit && depth > this.lastContactMm + 0.01) {
        this.q = prev;
        this.raiseFault('collision', `${hit.a} hit ${hit.b}.`);
        return true;
      }
      this.lastContactMm = depth;
    }
    for (const armed of this.armedFaults) {
      const fire =
        armed.kind === 'following-error'
          ? Math.abs(this.q[armed.joint!] - prev[armed.joint!]) / dt > degToRad(1)
          : armed.kind === 'part-slip'
            ? this.heldObject() !== undefined
            : false;
      if (!fire) continue;
      this.armedFaults = this.armedFaults.filter((f) => f !== armed);
      if (armed.kind === 'part-slip') {
        const part = this.heldObject()!;
        this.raiseFault('part-slip', `${part.def.name} slipped out of the fingers.`);
        this.releaseHeld();
      } else {
        const j = this.def.joints[armed.joint!];
        this.raiseFault(
          'following-error',
          `${j.id} could not follow its setpoint while moving.`,
          armed.joint,
        );
      }
      return true;
    }
    return false;
  }

  private raiseFault(kind: FaultKind, detail: string, joint?: number): void {
    const spec = FAULTS[kind];
    const where = joint !== undefined ? `${this.def.joints[joint].id}: ` : '';
    const fault: Fault = {
      id: ++this.faultId,
      kind,
      code: spec.code,
      severity: spec.severity,
      title: spec.title,
      detail: where + detail,
      remedy: spec.remedy,
      time: this.simTime,
      joint,
    };
    this.faults = [fault, ...this.faults];
    this.version++;
    if (spec.severity === 'warning') {
      this.log('warn', `${spec.code} ${spec.title}. ${fault.detail} ${spec.remedy}`);
      return;
    }
    const inScenario = this.scenario.running;
    this.haltAll();
    this.gripper.target = this.gripper.opening;
    this.pendingGrasp = null;
    this.qd = this.q.map(() => 0);
    this.state = 'fault';
    this.log('error', `${spec.code} ${spec.title}. ${fault.detail} Robot stopped.`);
    if (inScenario) this.failScenario(`${spec.code} ${spec.title}`);
  }

  // ---------------------------------------------------------------- workcell

  private get objects(): WorkObjectState[] {
    return this.world.objects;
  }

  private heldObject(): WorkObjectState | undefined {
    return this.objects.find((o) => o.heldBy === this.id);
  }

  /** Part pose in this robot's base frame (free parts, and parts this robot holds). */
  private localPose(o: WorkObjectState): Mat4 {
    if (o.heldBy === this.id) return multiply(forwardKinematics(this.def, this.q).tcp, o.grasp!);
    return multiply(this.baseInv, o.pose);
  }

  /** World pose of a part this robot holds. */
  heldWorldPose(o: WorkObjectState): Mat4 {
    return multiply(this.base, this.localPose(o));
  }

  private stationOfPart(o: WorkObjectState) {
    if (o.heldBy) return null;
    return stationOf(this.workcell, { ...o, pose: this.localPose(o) });
  }

  private objectSnapshots(): WorkObjectSnapshot[] {
    return this.objects.map((o) => ({
      id: o.def.id,
      name: o.def.name,
      sizeMm: o.def.sizeMm,
      dims: dimsOf(o.def),
      shape: o.def.shape ?? 'box',
      marks: o.marks ?? NO_MARKS,
      isProduct: !!o.def.product,
      massKg: o.def.massKg,
      color: o.paint ?? o.def.color,
      pose: o.heldBy === this.id ? this.heldWorldPose(o) : o.pose,
      held: o.heldBy !== null,
      heldBy: o.heldBy,
      stationId: this.stationOfPart(o)?.id ?? null,
      inspected: !!o.inspected,
    }));
  }

  /** The free part closest to the TCP, if it is within the grasp tolerance. */
  private graspCandidate(tcp: Vec3, partId?: string): WorkObjectState | null {
    let best: WorkObjectState | null = null;
    let bestDist = this.workcell.graspToleranceMm;
    for (const o of this.objects) {
      if (o.heldBy || o.hidden || o.def.product) continue;
      if (partId !== undefined && o.def.id !== partId) continue;
      const p = getPosition(this.localPose(o));
      p[2] += graspHeight(o.def, this.tool);
      const d = norm(sub(p, tcp));
      if (d <= bestDist) {
        best = o;
        bestDist = d;
      }
    }
    return best;
  }

  /** Command the fingers. Closing stops on a part between the fingers; opening releases it. */
  private actuateGripper(
    action: 'open' | 'close',
    opts: { partId?: string; fit?: { product: string; point: string } } = {},
  ): void {
    if (action === 'open') {
      this.pendingGrasp = null;
      this.gripper.target = this.def.gripper.strokeMm;
      this.releaseHeld(opts.fit);
    } else {
      const part = this.graspCandidate(forwardKinematics(this.def, this.q).position, opts.partId);
      this.pendingGrasp = part;
      this.gripper.target = part ? Math.min(part.def.sizeMm, this.gripper.opening) : 0;
      if (this.gripper.target === this.gripper.opening) this.gripperArrived();
    }
    this.state = 'moving';
    this.log('info', `Gripper ${action === 'open' ? 'opening' : 'closing'}.`);
  }

  /** Fingers reached their target: attach the part they closed on. */
  private gripperArrived(): void {
    const part = this.pendingGrasp;
    this.pendingGrasp = null;
    if (!part) return;
    const tcp = forwardKinematics(this.def, this.q).tcp;
    if (this.graspCandidate(getPosition(tcp), part.def.id) !== part) return;
    part.grasp = multiply(invertRigid(tcp), this.localPose(part));
    part.heldBy = this.id;
    part.fitted = null;
    this.log('info', `${part.def.name} gripped (${part.def.massKg.toFixed(2)} kg payload).`);
  }

  /** Let go of the held part: it settles upright on the surface beneath it. */
  private releaseHeld(fit?: { product: string; point: string }): void {
    const part = this.heldObject();
    if (!part) return;
    const product = fit && this.objects.find((o) => o.def.id === fit.product);
    const point = fit && product?.def.product?.points[fit.point];
    if (fit && product && point) {
      const rel = translation(...point.pos);
      part.fitted = { ...fit, rel };
      part.pose = multiply(product.pose, rel);
      part.grasp = null;
      part.heldBy = null;
      this.log('info', `${part.def.name} fitted to ${product.def.name}.`);
      return;
    }
    const pose = this.localPose(part);
    const [x, y, z] = getPosition(pose);
    const height = dimsOf(part.def)[2];
    // Other resting parts below can carry it (stacking on a pallet).
    const others = this.objects
      .filter((o) => o !== part && !o.heldBy && !o.hidden)
      .map((o) => footprintOf(o, this.localPose(o)))
      .filter((p) => p.c[2] + p.dims[2] / 2 <= z - height / 2 + 5);
    part.pose = multiply(
      this.base,
      restingPose(this.workcell, part.def, x, y, yawOf(pose), others),
    );
    part.grasp = null;
    part.heldBy = null;
    const support = supportUnder(this.workcell, x, y, others);
    const drop = z - height / 2 - support.z;
    const where = support.onPart
      ? 'the part below'
      : support.station
        ? support.station.name
        : 'the floor';
    if (drop > 5) this.log('warn', `${part.def.name} dropped ${drop.toFixed(0)} mm onto ${where}.`);
    else this.log('info', `${part.def.name} released on ${where}.`);
  }

  // ---------------------------------------------------------------- cell hooks

  /** This robot's collision bodies in the world frame, for robot-to-robot checks. */
  worldBodies(): Body[] {
    const held = this.heldObject();
    return bodiesInWorld(
      robotBodies(
        this.def,
        this.q,
        held ? { name: held.def.name, dims: dimsOf(held.def), grasp: held.grasp! } : null,
      ),
      this.base,
    );
  }

  /** Cheap status for the cell's job supervisor (no forward kinematics). */
  status(): { state: ControllerState; mode: OperatingMode; fault: string | null } {
    return { state: this.state, mode: this.mode, fault: this.faults[0]?.title ?? null };
  }

  /** Whether the joints moved in the last step. */
  get movedLastStep(): boolean {
    return this.q.some((v, i) => v !== this.prevQ[i]);
  }

  /** A collision found by the cell: undo the last step (if moved) and raise E-101. */
  cellCollision(detail: string): void {
    if (this.state === 'fault' || this.state === 'estop') return;
    if (this.movedLastStep) this.q = [...this.prevQ];
    this.raiseFault('collision', detail);
  }

  // ---------------------------------------------------------------- pick-and-place sequence

  /** Plan the next cycle from where the part is now: to the requested or the other station. */
  private planScenario(): CommandResult {
    const sc = this.scenario;
    const part = this.objects[0];
    const fail = (reason: string): CommandResult => ({ ok: false, reason });
    if (!part) return fail('The workcell has no parts.');
    const name = part.def.name.toLowerCase();
    if (part.heldBy === this.id) return fail(`Release the ${name} or reset the workcell.`);
    if (part.heldBy) return fail(`The ${name} is held by another robot.`);
    const from = this.stationOfPart(part);
    if (!from) return fail(`The ${name} is not on a stand. Reset the workcell.`);
    if (sc.request?.from && sc.request.from !== from.id) {
      const want = this.workcell.stations.find((st) => st.id === sc.request!.from);
      return fail(`The ${name} is on ${from.name}, not on ${want?.name ?? sc.request.from}.`);
    }
    const to = sc.request?.to
      ? this.workcell.stations.find((st) => st.id === sc.request!.to)
      : this.workcell.stations.find((st) => st.id !== from.id);
    if (!to) return fail('The workcell needs a destination station.');
    const plan = planPickAndPlace(
      this.workcell,
      { ...part, pose: this.localPose(part) },
      from,
      to,
      this.world.sharedStations,
    );
    sc.name = 'Pick and place';
    sc.custom = false;
    sc.script = false;
    sc.route = plan.route;
    sc.steps = plan.steps;
    sc.status = plan.steps.map(() => 'pending');
    sc.index = 0;
    return { ok: true };
  }

  /**
   * Run a planned task (from the cell's line supervisor): same checks as running the
   * pick-and-place sequence, but with the given steps.
   */
  runPlan(plan: ScenarioPlan, name: string, script = false): CommandResult {
    const halted = this.checkHalted();
    if (halted) return halted;
    if (this.mode !== 'auto' && this.mode !== 'simulation')
      return { ok: false, reason: 'Running tasks needs Auto or Simulation mode.' };
    const denied = this.checkIdle() ?? this.checkProgramIdle();
    if (denied) return denied;
    if (this.state === 'paused') return { ok: false, reason: 'Controller paused.' };
    if (this.scenario.running) return { ok: false, reason: 'A sequence is already running.' };
    const sc = this.scenario;
    sc.name = name;
    sc.custom = true;
    sc.script = script;
    sc.route = plan.route;
    sc.steps = plan.steps;
    sc.status = plan.steps.map(() => 'pending');
    sc.index = 0;
    sc.cycleStart = this.simTime;
    sc.pathLengthMm = 0;
    sc.error = null;
    sc.running = true;
    sc.single = false;
    this.lastTcp = null;
    this.log('info', script ? name : `${name}: ${plan.route}.`);
    const r = this.startScenarioStep();
    if (!r.ok) this.failScenario(r.reason);
    this.version++;
    return r;
  }

  /** A world pose in this robot's base frame. */
  worldToLocal(m: Mat4): Mat4 {
    return multiply(this.baseInv, m);
  }

  /** Whether the robot can take a new line task now. */
  get idleForTask(): boolean {
    return (
      this.state === 'ready' &&
      !this.scenario.running &&
      !this.program.running &&
      (this.mode === 'auto' || this.mode === 'simulation')
    );
  }

  private startScenarioStep(): CommandResult {
    const sc = this.scenario;
    const step = sc.steps[sc.index];
    // Shared-zone interlock: take the zone before entering it, give zones back on leaving.
    if (step.zone) {
      if (!this.world.zones.acquire(step.zone, this.id)) {
        const holderId = this.world.zones.owner(step.zone)!;
        const holder = this.world.robotNames.get(holderId) ?? holderId;
        const zone = this.workcell.stations.find((st) => st.id === step.zone)?.name ?? step.zone;
        if (sc.status[sc.index] !== 'waiting')
          this.log('info', `Step ${sc.index + 1}: waiting for ${zone} (${holder} is inside).`);
        sc.status[sc.index] = 'waiting';
        sc.waitingFor = { zone, holder };
        sc.started = false;
        return { ok: true };
      }
    } else if (!sc.script) {
      this.world.zones.releaseAll(this.id);
    }
    sc.waitingFor = null;
    sc.status[sc.index] = 'active';
    sc.started = true;
    sc.stepStart = this.simTime;
    if (!sc.custom) this.log('info', `Step ${sc.index + 1}: ${step.label}.`);
    const a = step.action;
    this.stepSpeed = 1;
    if (a.kind === 'wait') return { ok: true };
    if (a.kind === 'apply') {
      const part = this.objects.find((o) => o.def.id === a.partId);
      if (!part) return { ok: false, reason: 'The part is gone.' };
      if (a.mark) part.marks = [...(part.marks ?? []), a.mark];
      if (a.paint !== undefined) {
        part.paint = a.paint;
        for (const o of this.objects)
          if (o.fitted?.product === a.partId && o.def.paintable) o.paint = a.paint;
      }
      return { ok: true };
    }
    if (a.kind === 'joints') return this.startJointMove(a.q);
    if (a.kind === 'mark') {
      const part = this.objects.find((o) => o.def.id === a.partId);
      if (!part) return { ok: false, reason: 'The part is gone.' };
      part.inspected = true;
      this.log('info', `${part.def.name} inspected: OK.`);
      return { ok: true };
    }
    if (a.kind === 'gripper') {
      this.actuateGripper(a.action, a);
      return { ok: true };
    }
    if (a.kind === 'home') return this.startJointMove(degArrayToRad(this.homeDeg));
    this.stepSpeed = a.speed ?? 1;
    if (a.motion === 'LIN') return this.startLinearMove(a.target);
    // Scripts reach every point in the same arm posture, whatever came before.
    const ik = this.solve(a.target, sc.script ? this.postureSeed(a.target) : this.q, 150);
    if (!ik.ok) return { ok: false, reason: ik.message };
    return this.startJointMove(ik.q);
  }

  /** IK seed for a tool-down target: J1 facing it, elbow up, wrist unrolled. */
  private postureSeed(target: Mat4): number[] {
    const [x, y] = getPosition(target);
    const seed = degArrayToRad(this.def.poses.home);
    // Straight overhead J1 has no preferred direction: keep the current one.
    seed[0] = Math.hypot(x, y) < 1 ? this.q[0] : Math.atan2(y, x);
    if (target[8] > -0.99) return this.q;
    const yaw = Math.atan2(-target[1], target[5]);
    const twist = seed[0] - yaw;
    seed[5] = Math.atan2(Math.sin(twist), Math.cos(twist));
    return seed;
  }

  /** Give back shared stations once the tool is clear of them (scripts). */
  releaseClearedZones(): void {
    const mine = this.world.zones.ownedBy(this.id);
    if (!mine.length) return;
    const step = this.scenario.running ? this.scenario.steps[this.scenario.index] : null;
    const [x, y, z] = forwardKinematics(this.def, this.q).position;
    for (const zone of mine) {
      if (step?.zone === zone) continue;
      const st = this.workcell.stations.find((k) => k.id === zone);
      const dx = st ? Math.abs(x - st.center[0]) - st.size[0] / 2 : Infinity;
      const dy = st ? Math.abs(y - st.center[1]) - st.size[1] / 2 : Infinity;
      // Parked well above the station (Home) is clear of it too.
      const parked = !step && !!st && z - st.size[2] > 200;
      if (parked || Math.max(dx, dy) > ZONE_CLEARANCE_MM) this.world.zones.release(zone, this.id);
    }
  }

  /** The part in the gripper, for the script runner. */
  get held(): WorkObjectState | undefined {
    return this.heldObject();
  }

  /** Cheap progress of the current task, for the script runner. */
  get task(): { running: boolean; index: number; steps: number; error: string | null } {
    const sc = this.scenario;
    return { running: sc.running, index: sc.index, steps: sc.steps.length, error: sc.error };
  }

  /** What the tool is doing right now (sparks, spray, light), for the 3D view. */
  get effect(): ToolEffect | null {
    const sc = this.scenario;
    if (!sc.running || !sc.started || this.state === 'paused') return null;
    return sc.steps[sc.index]?.effect ?? null;
  }

  get joints(): readonly number[] {
    return this.q;
  }

  /** Called every tick while the sequence runs: advance when the current step is complete. */
  private stepScenario(): void {
    const sc = this.scenario;
    if (!sc.started) {
      if (sc.status[sc.index] === 'waiting') {
        const r = this.startScenarioStep();
        if (!r.ok) this.failScenario(r.reason);
      }
      return;
    }
    const step = sc.steps[sc.index];
    const a = step.action;
    const done =
      a.kind === 'gripper'
        ? this.gripper.opening === this.gripper.target
        : a.kind === 'wait'
          ? this.simTime - sc.stepStart >= a.seconds - 1e-9
          : a.kind === 'mark' || a.kind === 'apply'
            ? true
            : this.motion === null;
    if (!done) return;
    if (a.kind === 'gripper' && a.expectPart && !this.heldObject()) {
      this.failScenario('Gripper closed but no part was gripped.');
      return;
    }
    sc.status[sc.index] = 'done';
    sc.started = false;
    sc.index++;
    if (sc.index >= sc.steps.length) {
      const seconds = this.simTime - sc.cycleStart;
      sc.lastCycle = { seconds, pathLengthMm: sc.pathLengthMm };
      sc.cycles++;
      sc.running = false;
      sc.request = null;
      if (!sc.script) this.world.zones.releaseAll(this.id);
      if (sc.script) return;
      if (sc.custom) this.log('info', `${sc.name} done in ${seconds.toFixed(2)} s.`);
      else
        this.log(
          'info',
          `Pick-and-place cycle ${sc.cycles} complete in ${seconds.toFixed(2)} s, TCP path ${sc.pathLengthMm.toFixed(0)} mm.`,
        );
      // Keep the finished plan on show; the next Run re-plans from where the part is now.
      return;
    }
    if (sc.single) {
      sc.running = false;
      return;
    }
    const r = this.startScenarioStep();
    if (!r.ok) this.failScenario(r.reason);
  }

  private failScenario(reason: string): void {
    const sc = this.scenario;
    sc.status[sc.index] = 'error';
    sc.running = false;
    sc.started = false;
    sc.error = `Step ${sc.index + 1} (${sc.steps[sc.index]?.label}): ${reason}`;
    this.log('error', `Sequence stopped at ${sc.error}`);
  }

  scenarioSnapshot(): ScenarioSnapshot {
    const sc = this.scenario;
    return {
      name: sc.name,
      route: sc.route,
      steps: sc.steps,
      status: [...sc.status],
      index: sc.index,
      running: sc.running,
      single: sc.single,
      cycleSeconds: sc.running ? this.simTime - sc.cycleStart : (sc.lastCycle?.seconds ?? 0),
      cycles: sc.cycles,
      lastCycle: sc.lastCycle,
      error: sc.error,
      waitingFor: sc.waitingFor,
    };
  }

  // ---------------------------------------------------------------- program helpers

  /** Replace the points and program with a library program. Returns how many points solved. */
  private loadProgram(lib: LibraryProgram): number {
    const byName = new Map<string, Waypoint>();
    this.waypoints = [];
    let seed = degArrayToRad(this.def.poses.home);
    for (const pt of lib.points) {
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
    this.program.instructions = lib.program
      .filter((s) => byName.has(s.point))
      .map((s) => ({
        id: this.newId('i'),
        waypointId: byName.get(s.point)!.id,
        motion: s.motion,
      }));
    this.program.index = 0;
    this.program.name = lib.name;
    this.program.lastCycle = null;
    return byName.size;
  }

  private addWaypoint(name: string, q: number[]): Waypoint {
    const wp: Waypoint = { id: this.newId('w'), name, q, pose: forwardKinematics(this.def, q).tcp };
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

  private newId(prefix: string): string {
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
