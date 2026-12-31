import type {
  PartShape,
  ProductDefinition,
  ProductPoint,
  WorkObjectDefinition,
} from '../../types/workcell';

/** A kind of part: size, how it is held and how it looks. Ids are added per cell (wheel-1 ...). */
export interface PartType {
  name: string;
  dims: [number, number, number];
  color: number;
  massKg: number;
  shape: PartShape;
  gripAcross?: 'x' | 'y';
  paintable?: boolean;
  /** Flat parts are stacked in the rack instead of laid side by side. */
  stack?: boolean;
}

const METAL = 0x9aa3ad;
const PRIMER = 0xaeb6be;

/**
 * Parts are illustrative, at roughly 1:10 scale for the car, and sized for the arm: at most
 * 56 mm across the fingers, or flat on top for the suction cup.
 */
export const PART_TYPES = {
  // Boxes and packing
  box: { name: 'Box', dims: [48, 48, 48], color: 0xc08a52, massKg: 0.3, shape: 'box' },
  bottle: { name: 'Bottle', dims: [44, 44, 92], color: 0x2e9e5b, massKg: 0.4, shape: 'cylinder' },
  can: { name: 'Can', dims: [48, 48, 58], color: 0xd0312d, massKg: 0.3, shape: 'cylinder' },
  carton: { name: 'Carton', dims: [70, 48, 60], color: 0x3a8fe0, massKg: 0.3, shape: 'box' },
  jar: { name: 'Jar', dims: [50, 50, 46], color: 0xf2b705, massKg: 0.3, shape: 'cylinder' },
  // Car
  wheel: { name: 'Wheel', dims: [84, 28, 84], color: 0x1c1f24, massKg: 0.5, shape: 'wheel' },
  engine: { name: 'Engine', dims: [74, 52, 50], color: METAL, massKg: 1.5, shape: 'engine' },
  seat: { name: 'Seat', dims: [46, 46, 50], color: 0x7a4a2b, massKg: 0.4, shape: 'seat' },
  door: {
    name: 'Door',
    dims: [116, 12, 58],
    color: PRIMER,
    massKg: 0.5,
    shape: 'door',
    paintable: true,
  },
  cabin: {
    name: 'Cabin',
    dims: [176, 142, 52],
    color: PRIMER,
    massKg: 0.9,
    shape: 'cabin',
    paintable: true,
    stack: true,
  },
  hood: {
    name: 'Hood',
    dims: [128, 146, 12],
    color: PRIMER,
    massKg: 0.6,
    shape: 'panel',
    paintable: true,
    stack: true,
  },
  trunk: {
    name: 'Trunk lid',
    dims: [116, 146, 12],
    color: PRIMER,
    massKg: 0.6,
    shape: 'panel',
    paintable: true,
    stack: true,
  },
  bumper: {
    name: 'Bumper',
    dims: [18, 148, 26],
    color: 0x2b3038,
    massKg: 0.4,
    shape: 'box',
    gripAcross: 'x',
  },
  // Electronics
  processor: {
    name: 'Processor',
    dims: [46, 46, 14],
    color: 0x24282e,
    massKg: 0.05,
    shape: 'chip',
  },
  memory: { name: 'Memory', dims: [66, 12, 30], color: 0x1f6f54, massKg: 0.05, shape: 'box' },
  capacitor: {
    name: 'Capacitor',
    dims: [22, 22, 36],
    color: 0x3a6fd0,
    massKg: 0.03,
    shape: 'cylinder',
  },
  cooler: { name: 'Cooler', dims: [50, 50, 30], color: 0xc4ccd4, massKg: 0.2, shape: 'engine' },
  connector: {
    name: 'Connector',
    dims: [24, 56, 24],
    color: 0xe8e4d8,
    massKg: 0.05,
    shape: 'box',
    gripAcross: 'x',
  },
  // Welded frame
  post: { name: 'Post', dims: [24, 24, 110], color: METAL, massKg: 0.6, shape: 'box' },
  beam: {
    name: 'Beam',
    dims: [24, 170, 24],
    color: METAL,
    massKg: 0.7,
    shape: 'box',
    gripAcross: 'x',
  },
  plate: {
    name: 'Top plate',
    dims: [190, 170, 12],
    color: 0xb8c2cc,
    massKg: 1.2,
    shape: 'panel',
    stack: true,
  },
  // Battery pack
  module: { name: 'Module', dims: [96, 54, 48], color: 0x3a6fd0, massKg: 1, shape: 'chip' },
  busbar: {
    name: 'Busbar',
    dims: [18, 150, 22],
    color: 0xe08a2e,
    massKg: 0.2,
    shape: 'box',
    gripAcross: 'x',
  },
  cover: {
    name: 'Cover',
    dims: [178, 190, 12],
    color: 0xdfe4e8,
    massKg: 0.8,
    shape: 'panel',
    stack: true,
  },
  // Engine
  piston: { name: 'Piston', dims: [38, 38, 48], color: 0xd3dae0, massKg: 0.3, shape: 'cylinder' },
  head: {
    name: 'Cylinder head',
    dims: [200, 96, 26],
    color: 0x8b949e,
    massKg: 1.2,
    shape: 'engine',
    stack: true,
  },
  camcover: {
    name: 'Cam cover',
    dims: [180, 72, 20],
    color: 0xd0312d,
    massKg: 0.4,
    shape: 'panel',
    stack: true,
  },
  pulley: { name: 'Pulley', dims: [58, 20, 58], color: 0x4a525c, massKg: 0.4, shape: 'wheel' },
} satisfies Record<string, PartType>;

export type PartTypeId = keyof typeof PART_TYPES;

export const partType = (id: string): PartType => {
  const t = (PART_TYPES as Record<string, PartType>)[id];
  if (!t) throw new Error(`Unknown part type ${id}`);
  return t;
};

/** Width the fingers close on. */
export const gripWidth = (t: PartType) => (t.gripAcross === 'x' ? t.dims[0] : t.dims[1]);

export function makePart(
  type: string,
  n: number,
  station: string,
  extra: Partial<WorkObjectDefinition> = {},
): WorkObjectDefinition {
  const t = partType(type);
  return {
    id: `${type}-${n}`,
    name: `${t.name} ${n}`,
    sizeMm: gripWidth(t),
    dims: t.dims,
    massKg: t.massKg,
    color: t.color,
    startStation: station,
    type,
    shape: t.shape,
    paintable: t.paintable,
    gripAcross: t.gripAcross,
    ...extra,
  };
}

// ---------------------------------------------------------------------- products

export interface ProductType {
  /** Ids are `${id}-1`, `${id}-2`, ... */
  id: string;
  name: string;
  dims: [number, number, number];
  color: number;
  shape: PartShape;
  paintable?: boolean;
  points: ProductDefinition['points'];
}

const fit = (accepts: string, x: number, y: number, z: number): ProductPoint => ({
  accepts,
  pos: [x, y, z],
});
const seam = (from: [number, number, number], to: [number, number, number]): ProductPoint => ({
  pos: from,
  to,
});

/**
 * Car, about 1:10: a rolling chassis on a skid. X is the driving direction, +Y the left side.
 * Heights are relative to the chassis centre; its floor is at +30.
 */
export const CAR: ProductType = {
  id: 'car',
  name: 'Car',
  dims: [420, 150, 60],
  color: PRIMER,
  shape: 'chassis',
  points: {
    engine: fit('engine', 140, 0, 55),
    'seat-l': fit('seat', 6, 34, 55),
    'seat-r': fit('seat', 6, -34, 55),
    'door-l': fit('door', 4, 81, 59),
    'door-r': fit('door', 4, -81, 59),
    cabin: fit('cabin', -4, 0, 115),
    hood: fit('hood', 146, 0, 88),
    trunk: fit('trunk', -152, 0, 88),
    'wheel-fl': fit('wheel', 138, 95, 14),
    'wheel-fr': fit('wheel', 138, -95, 14),
    'wheel-rl': fit('wheel', -138, 95, 14),
    'wheel-rr': fit('wheel', -138, -95, 14),
    'bumper-f': fit('bumper', 220, 0, 14),
    'bumper-r': fit('bumper', -220, 0, 14),
    'seam-l': seam([-60, 72, 30], [70, 72, 30]),
    'seam-r': seam([-60, -72, 30], [70, -72, 30]),
    'seam-front': seam([84, -50, 30], [84, 50, 30]),
    'seam-rear': seam([-90, -50, 30], [-90, 50, 30]),
    windscreen: seam([84, -52, 96], [84, 52, 96]),
  },
};

export const BOARD: ProductType = {
  id: 'board',
  name: 'Circuit board',
  dims: [270, 180, 14],
  color: 0x1e7a46,
  shape: 'board',
  points: {
    processor: fit('processor', -30, 0, 14),
    cooler: fit('cooler', -30, 0, 36),
    'memory-1': fit('memory', 65, 30, 22),
    'memory-2': fit('memory', 65, 60, 22),
    'capacitor-1': fit('capacitor', -105, 60, 25),
    'capacitor-2': fit('capacitor', -70, 65, 25),
    'capacitor-3': fit('capacitor', -35, 65, 25),
    connector: fit('connector', 110, -45, 19),
    'solder-1': seam([-115, 40, 7], [-25, 40, 7]),
    'solder-2': seam([30, 15, 7], [100, 15, 7]),
    'solder-3': seam([88, -72, 7], [88, -18, 7]),
  },
};

export const FRAME: ProductType = {
  id: 'frame',
  name: 'Frame',
  dims: [320, 200, 18],
  color: 0x7d8791,
  shape: 'frame',
  points: {
    'post-1': fit('post', 110, -72, 64),
    'post-2': fit('post', -110, -72, 64),
    'post-3': fit('post', 110, 72, 64),
    'post-4': fit('post', -110, 72, 64),
    'beam-1': fit('beam', 110, 0, 131),
    'beam-2': fit('beam', -110, 0, 131),
    plate: fit('plate', 0, 0, 149),
    'foot-1': seam([90, -56, 9], [130, -56, 9]),
    'foot-2': seam([-130, -56, 9], [-90, -56, 9]),
    'foot-3': seam([90, 56, 9], [130, 56, 9]),
    'foot-4': seam([-130, 56, 9], [-90, 56, 9]),
    'joint-1': seam([110, -84, 143], [110, -60, 143]),
    'joint-2': seam([-110, -84, 143], [-110, -60, 143]),
    'joint-3': seam([110, 60, 143], [110, 84, 143]),
    'joint-4': seam([-110, 60, 143], [-110, 84, 143]),
  },
};

export const BATTERY: ProductType = {
  id: 'pack',
  name: 'Battery pack',
  dims: [400, 220, 26],
  color: 0x39424d,
  shape: 'crate',
  points: {
    'module-1': fit('module', 125, -56, 37),
    'module-2': fit('module', 0, -56, 37),
    'module-3': fit('module', -125, -56, 37),
    'module-4': fit('module', 125, 56, 37),
    'module-5': fit('module', 0, 56, 37),
    'module-6': fit('module', -125, 56, 37),
    'busbar-1': fit('busbar', 62, 0, 72),
    'busbar-2': fit('busbar', -62, 0, 72),
    'cover-1': fit('cover', 95, 0, 90),
    'cover-2': fit('cover', -95, 0, 90),
    'glue-1': seam([-180, -102, 13], [180, -102, 13]),
    'glue-2': seam([180, 102, 13], [-180, 102, 13]),
    'screw-1': { pos: [165, -80, 96] },
    'screw-2': { pos: [-165, -80, 96] },
    'screw-3': { pos: [165, 80, 96] },
    'screw-4': { pos: [-165, 80, 96] },
  },
};

export const ENGINE: ProductType = {
  id: 'block',
  name: 'Engine block',
  dims: [230, 120, 80],
  color: 0x6b747e,
  shape: 'engine',
  points: {
    'piston-1': fit('piston', 75, 0, 40),
    'piston-2': fit('piston', 25, 0, 40),
    'piston-3': fit('piston', -25, 0, 40),
    'piston-4': fit('piston', -75, 0, 40),
    head: fit('head', 0, 0, 77),
    camcover: fit('camcover', 0, 0, 100),
    'pulley-1': fit('pulley', 70, -72, 10),
    'pulley-2': fit('pulley', -70, -72, 10),
    gasket: seam([-95, 46, 40], [95, 46, 40]),
    'bolt-1': { pos: [94, -38, 90] },
    'bolt-2': { pos: [-94, -38, 90] },
    'bolt-3': { pos: [94, 38, 90] },
    'bolt-4': { pos: [-94, 38, 90] },
  },
};

/** An open crate with a place for each item, two rows of three. */
export const crateFor = (items: PartTypeId[]): ProductType => ({
  id: 'crate',
  name: 'Crate',
  dims: [320, 210, 24],
  color: 0xb98a55,
  shape: 'crate',
  points: Object.fromEntries(
    items.map((t, i) => {
      const n = items.slice(0, i + 1).filter((k) => k === t).length;
      const x = [100, 0, -100][i % 3];
      const y = i < 3 ? -50 : 50;
      return [`${t}-${n}`, fit(t, x, y, 12 + partType(t).dims[2] / 2)];
    }),
  ),
});

export const makeProduct = (p: ProductType, n: number, station: string): WorkObjectDefinition => ({
  id: `${p.id}-${n}`,
  name: `${p.name} ${n}`,
  sizeMm: p.dims[1],
  dims: p.dims,
  massKg: 5,
  color: p.color,
  startStation: station,
  shape: p.shape,
  product: { points: p.points },
});
