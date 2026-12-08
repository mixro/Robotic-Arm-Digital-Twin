export type OperatingMode = 'manual' | 'teach' | 'auto' | 'simulation';
export type ControllerState = 'ready' | 'moving' | 'paused' | 'estop' | 'fault';
export type EventLevel = 'info' | 'warn' | 'error';

export interface ControllerEvent {
  id: number;
  time: number;
  level: EventLevel;
  message: string;
}

/** Every way to change the robot goes through one of these commands. Angles in radians. */
export type RobotCommand =
  | { type: 'SET_JOINT'; joint: number; value: number }
  | { type: 'JOG_JOINT'; joint: number; delta: number }
  | { type: 'JOG_START'; joint: number; direction: 1 | -1 }
  | { type: 'JOG_STOP' }
  | { type: 'MOVE_J'; target: number[]; label?: string }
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
