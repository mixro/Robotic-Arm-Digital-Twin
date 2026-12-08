import type { MotionType } from '../../simulation/motion/program';

/**
 * Sample program loaded at start-up so Auto mode has something to run: a 300 x 100 mm
 * rectangle traced with the tool pointing straight down, then back home.
 * Positions in mm; orientation A/B/C in degrees (B = 90: tool x axis down).
 */
export interface DemoPoint {
  name: string;
  position?: [number, number, number];
  orientation?: [number, number, number];
  /** Use a named joint pose instead of a Cartesian position. */
  pose?: 'home';
}

export const DEMO_POINTS: DemoPoint[] = [
  { name: 'Home', pose: 'home' },
  { name: 'P1', position: [450, -150, 300], orientation: [0, 90, 0] },
  { name: 'P2', position: [450, 150, 300], orientation: [0, 90, 0] },
  { name: 'P3', position: [350, 150, 300], orientation: [0, 90, 0] },
  { name: 'P4', position: [350, -150, 300], orientation: [0, 90, 0] },
];

export const DEMO_PROGRAM: { point: string; motion: MotionType }[] = [
  { point: 'Home', motion: 'PTP' },
  { point: 'P1', motion: 'PTP' },
  { point: 'P2', motion: 'LIN' },
  { point: 'P3', motion: 'LIN' },
  { point: 'P4', motion: 'LIN' },
  { point: 'P1', motion: 'LIN' },
  { point: 'Home', motion: 'PTP' },
];
