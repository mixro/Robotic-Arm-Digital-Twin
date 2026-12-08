import type {
  CellLayout,
  ConveyorDefinition,
  FeederDefinition,
  StationDefinition,
} from '../../types/workcell';

/**
 * Conveyor cells. Parts arrive on a belt from the feeder; the robots sort, inspect and stack
 * them. Every conveyor is also a station (a box of its belt's size), so parts rest on it and
 * the collision checks see it.
 */
export function conveyorStation(c: ConveyorDefinition): StationDefinition {
  const alongX = c.from[1] === c.to[1];
  const length = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]);
  return {
    id: c.id,
    name: c.name,
    kind: 'conveyor',
    center: [(c.from[0] + c.to[0]) / 2, (c.from[1] + c.to[1]) / 2],
    size: alongX ? [length, c.widthMm, c.heightMm] : [c.widthMm, length, c.heightMm],
  };
}

const infeed: ConveyorDefinition = {
  id: 'infeed',
  name: 'Infeed conveyor',
  from: [450, -1100],
  to: [450, -200],
  widthMm: 120,
  heightMm: 100,
  speedMmS: 160,
};

const PART = { sizeMm: 40, massKg: 0.2 };

const feeder = (intervalS: number): FeederDefinition => ({
  conveyor: 'infeed',
  intervalS,
  // Roughly one part in four is bad.
  pattern: ['good', 'good', 'reject', 'good', 'good', 'good', 'reject', 'good'],
  ...PART,
});

const rejectBin: StationDefinition = {
  id: 'bin',
  name: 'Reject bin',
  kind: 'bin',
  center: [130, -420],
  size: [150, 150, 60],
  slots: { cols: 2, rows: 2, pitchMm: 55, layers: 2 },
};

const pallet = (id: string, center: [number, number]): StationDefinition => ({
  id,
  name: 'Pallet',
  kind: 'pallet',
  center,
  size: [200, 150, 100],
  slots: { cols: 3, rows: 2, pitchMm: 55, layers: 2 },
});

/** One robot: picks parts off the infeed, rejects into a bin, good parts onto a pallet. */
export const sortingLayout: CellLayout = {
  id: 'sorting',
  name: 'Conveyor sorting',
  description:
    'Parts arrive on a conveyor. Robot A puts good parts (blue) on a pallet and rejects (red) in a bin.',
  workcell: {
    id: 'sorting',
    name: 'Conveyor sorting cell',
    stations: [conveyorStation(infeed), rejectBin, pallet('pallet', [450, 300])],
    objects: [],
    approachHeightMm: 100,
    graspToleranceMm: 15,
  },
  robots: [{ id: 'A', name: 'Robot A', position: [0, 0], yawDeg: 0 }],
  sharedStations: [],
  job: 'line',
  conveyors: [infeed],
  feeder: feeder(5),
  roles: { A: { kind: 'sort', pick: 'infeed', good: { pallet: 'pallet' }, reject: 'bin' } },
};

const transfer: ConveyorDefinition = {
  id: 'transfer',
  name: 'Transfer conveyor',
  from: [380, 250],
  to: [1420, 250],
  widthMm: 120,
  heightMm: 100,
  speedMmS: 160,
  // Inspection gate in front of Robot C.
  gateMm: 570,
};

/**
 * Three robots on one line: Robot A sorts parts off the infeed (rejects into the bin, good parts
 * onto the transfer conveyor), Robot C inspects each good part at a gate, and Robot B stacks the
 * inspected parts on a pallet at the end of the line.
 */
export const conveyorLineLayout: CellLayout = {
  id: 'line',
  name: 'Conveyor line',
  description:
    'Robot A sorts, Robot C inspects at a gate on the transfer conveyor, Robot B palletizes.',
  workcell: {
    id: 'line',
    name: 'Three-robot conveyor line',
    stations: [
      conveyorStation(infeed),
      rejectBin,
      conveyorStation(transfer),
      pallet('pallet', [1450, -250]),
    ],
    objects: [],
    approachHeightMm: 100,
    graspToleranceMm: 15,
  },
  robots: [
    { id: 'A', name: 'Robot A', position: [0, 0], yawDeg: 0 },
    { id: 'B', name: 'Robot B', position: [1900, 0], yawDeg: 180 },
    { id: 'C', name: 'Robot C', position: [950, 700], yawDeg: 270 },
  ],
  sharedStations: [],
  job: 'line',
  conveyors: [infeed, transfer],
  feeder: feeder(6),
  roles: {
    A: { kind: 'sort', pick: 'infeed', good: { conveyor: 'transfer' }, reject: 'bin' },
    C: { kind: 'inspect', conveyor: 'transfer' },
    B: { kind: 'palletize', pick: 'transfer', pallet: 'pallet' },
  },
};
