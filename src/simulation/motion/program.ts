import type { Mat4 } from '../../utils/math';

/** PTP: joint-space move (fastest, curved TCP path). LIN: straight TCP line. */
export type MotionType = 'PTP' | 'LIN';

export interface Waypoint {
  id: string;
  name: string;
  /** Joint configuration recorded when the point was taught (radians). */
  q: number[];
  /** TCP pose recorded with it. */
  pose: Mat4;
}

export interface ProgramInstruction {
  id: string;
  waypointId: string;
  motion: MotionType;
}

export interface ProgramState {
  /** Name of the loaded library program ("Custom" once edited from scratch). */
  name: string;
  instructions: ProgramInstruction[];
  /** Next instruction to execute. */
  index: number;
  running: boolean;
  /** Stop after the current instruction (step mode). */
  single: boolean;
  cycleStart: number;
  pathLengthMm: number;
  lastCycle: { seconds: number; pathLengthMm: number } | null;
}
