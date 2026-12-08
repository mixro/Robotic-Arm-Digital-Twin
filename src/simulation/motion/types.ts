import type { ProfileKind } from '../trajectory/profiles';
import type { InjectableFault } from '../safety/faults';
import type { MotionType } from './program';

export type OperatingMode = 'manual' | 'teach' | 'auto' | 'simulation';
export type ControllerState = 'ready' | 'moving' | 'paused' | 'estop' | 'fault';
export type EventLevel = 'info' | 'warn' | 'error';

export interface ControllerEvent {
  id: number;
  time: number;
  level: EventLevel;
  message: string;
}

export type CartesianAxis = 'x' | 'y' | 'z' | 'rx' | 'ry' | 'rz';
export type CartesianFrame = 'base' | 'tool';

/** Every way to change the robot goes through one of these commands. Angles in radians. */
export type RobotCommand =
  | { type: 'SET_JOINT'; joint: number; value: number }
  | { type: 'JOG_JOINT'; joint: number; delta: number }
  | { type: 'JOG_START'; joint: number; direction: 1 | -1 }
  | { type: 'JOG_STOP' }
  | { type: 'MOVE_J'; target: number[]; label?: string }
  /** Step the TCP: delta in mm for x/y/z, radians for rx/ry/rz. */
  | { type: 'JOG_CARTESIAN'; axis: CartesianAxis; delta: number; frame: CartesianFrame }
  | { type: 'CART_JOG_START'; axis: CartesianAxis; direction: 1 | -1; frame: CartesianFrame }
  /** Move the TCP to a pose: position in mm, ZYX Euler A/B/C in radians. */
  | {
      type: 'MOVE_TO_POSE';
      position: [number, number, number];
      orientation: [number, number, number];
      /** PTP (default) or LIN. */
      motion?: MotionType;
      label?: string;
    }
  | { type: 'SET_PROFILE'; profile: ProfileKind }
  | { type: 'TEACH_SAVE' }
  | { type: 'TEACH_TOUCHUP'; instructionId: string }
  | { type: 'PROGRAM_SET_MOTION'; instructionId: string; motion: MotionType }
  | { type: 'PROGRAM_MOVE'; instructionId: string; offset: -1 | 1 }
  | { type: 'PROGRAM_DELETE'; instructionId: string }
  | { type: 'PROGRAM_SELECT'; index: number }
  /** Replace the points and program with one from the program library. */
  | { type: 'PROGRAM_LOAD'; programId: string }
  | { type: 'GO_TO_INSTRUCTION'; instructionId: string }
  | { type: 'RUN_PROGRAM' }
  | { type: 'STEP_PROGRAM' }
  | { type: 'HOME' }
  | { type: 'READY' }
  | { type: 'GRIPPER'; action: 'open' | 'close' }
  /** Put every part back on its start station and rewind the sequence. */
  | { type: 'WORKCELL_RESET' }
  /** Run the pick-and-place sequence; from/to pick the route (station ids), restart rewinds. */
  | { type: 'SCENARIO_RUN'; from?: string; to?: string; restart?: boolean }
  | { type: 'SCENARIO_STEP' }
  /** Simulate a fault for testing (joint index for per-joint faults). */
  | { type: 'INJECT_FAULT'; kind: InjectableFault; joint?: number }
  | { type: 'DISARM_FAULT'; id: number }
  | { type: 'SET_COLLISION_CHECK'; enabled: boolean }
  | { type: 'SET_SPEED'; value: number }
  | { type: 'SET_MODE'; mode: OperatingMode }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'STOP' }
  | { type: 'ESTOP' }
  | { type: 'RESET' };

export type CommandResult = { ok: true } | { ok: false; reason: string };

export interface ContinuousJog {
  joint: number;
  direction: 1 | -1;
}

export interface ContinuousCartesianJog {
  axis: CartesianAxis;
  direction: 1 | -1;
  frame: CartesianFrame;
}

/** Outcome of the last inverse-kinematics request, for the operator. */
export interface IkStatus {
  ok: boolean;
  message: string;
  iterations: number;
  positionErrorMm: number;
  orientationErrorDeg: number;
}
