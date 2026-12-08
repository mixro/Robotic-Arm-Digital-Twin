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
      label?: string;
    }
  | { type: 'HOME' }
  | { type: 'READY' }
  | { type: 'GRIPPER'; action: 'open' | 'close' }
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
