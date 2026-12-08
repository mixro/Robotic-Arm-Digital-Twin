import type { MotionType } from '../../simulation/motion/program';
import { DEMO_POINTS, DEMO_PROGRAM, type DemoPoint } from './demo';

/**
 * Ready-made teach programs. Positions are in the robot's base frame (mm), orientation A/B/C in
 * degrees; B = 90 points the tool straight down. Each one starts and ends at Home.
 */
export interface LibraryProgram {
  id: string;
  name: string;
  description: string;
  points: DemoPoint[];
  program: { point: string; motion: MotionType }[];
}

const DOWN: [number, number, number] = [0, 90, 0];
const pt = (name: string, x: number, y: number, z: number): DemoPoint => ({
  name,
  position: [x, y, z],
  orientation: DOWN,
});

/** Weld seam along Y with a small side-to-side weave, at a constant torch height. */
const weave = Array.from({ length: 9 }, (_, i) =>
  pt(`W${i + 1}`, 420 + (i % 2 ? 14 : -14), -200 + i * 50, 240),
);

/** Glue bead: a 90 mm radius circle traced with 12 LIN segments. */
const bead = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * 2 * Math.PI;
  return pt(`G${i + 1}`, 420 + 90 * Math.cos(a), 90 * Math.sin(a), 230);
});

/** Camera sweep: hover over a 3 x 3 grid of inspection points. */
const grid = [0, 1, 2].flatMap((r) =>
  [0, 1, 2].map((c) =>
    pt(`S${r * 3 + c + 1}`, 340 + r * 80, (r % 2 ? 1 : -1) * (c - 1) * 120, 330),
  ),
);

export const PROGRAM_LIBRARY: LibraryProgram[] = [
  {
    id: 'rectangle',
    name: 'Rectangle',
    description: 'Trace a 300 x 100 mm rectangle with the tool down.',
    points: DEMO_POINTS,
    program: DEMO_PROGRAM,
  },
  {
    id: 'weld-seam',
    name: 'Weld seam (weave)',
    description: 'Arc-weld style seam: approach, 400 mm weave along Y in LIN, depart.',
    points: [
      { name: 'Home', pose: 'home' },
      pt('Approach', 406, -200, 320),
      ...weave,
      pt('Depart', 406, 200, 320),
    ],
    program: [
      { point: 'Home', motion: 'PTP' },
      { point: 'Approach', motion: 'PTP' },
      ...weave.map((p) => ({ point: p.name, motion: 'LIN' as MotionType })),
      { point: 'Depart', motion: 'LIN' },
      { point: 'Home', motion: 'PTP' },
    ],
  },
  {
    id: 'glue-bead',
    name: 'Glue bead (circle)',
    description: 'Dispense a round bead: 12 LIN segments around a 90 mm radius circle.',
    points: [{ name: 'Home', pose: 'home' }, pt('Above', 510, 0, 300), ...bead],
    program: [
      { point: 'Home', motion: 'PTP' },
      { point: 'Above', motion: 'PTP' },
      ...bead.map((p) => ({ point: p.name, motion: 'LIN' as MotionType })),
      { point: 'G1', motion: 'LIN' },
      { point: 'Above', motion: 'LIN' },
      { point: 'Home', motion: 'PTP' },
    ],
  },
  {
    id: 'inspection-sweep',
    name: 'Inspection sweep',
    description: 'Camera hovers over a 3 x 3 grid in a serpentine order (PTP between points).',
    points: [{ name: 'Home', pose: 'home' }, ...grid],
    program: [
      { point: 'Home', motion: 'PTP' },
      ...grid.map((p) => ({ point: p.name, motion: 'PTP' as MotionType })),
      { point: 'Home', motion: 'PTP' },
    ],
  },
];
