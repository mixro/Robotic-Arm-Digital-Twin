import type {
  CellLayout,
  RobotPlacement,
  StationDefinition,
  ToolKind,
  WorkObjectDefinition,
} from '../../types/workcell';
import { makePart, makeProduct, partType, type ProductType } from './parts';

/**
 * Builders for the activity cells. Each one places the robots, racks and stations, and writes
 * the activity as instructions in the same language the user writes (see simulation/script).
 *
 *  - lineCell:  products move through stops with a robot on each side
 *  - relayCell: parts are passed from table to table down a zigzag of robots
 *  - bayCell:   pairs of robots share a pallet or a machine
 */

/** Tucked home pose: the tool stays clear of the line while products move. */
export const TUCKED_HOME = [0, -30, 40, 0, 80, 0];
const ROBOT_OFFSET = 560;
const STOP_PITCH = 900;
const TRACK_HEIGHT = 90;
const RACK_OFFSET = 420;
const RACK_SIZE: [number, number, number] = [220, 340, 90];

export const ROBOT_IDS = 'ABCDEFGHIJ'.split('');

export interface Job {
  /** Shown in the panels, e.g. "Fits the wheels". */
  role: string;
  tool?: ToolKind;
  /**
   * Work on every product, separated by semicolons:
   * "fit wheel wheel-fl; weld seam-l; paint *; inspect; wait x; signal x".
   */
  work: string;
}

export interface LineSpec {
  id: string;
  name: string;
  description: string;
  product: ProductType;
  /** Products built per cycle. */
  count: number;
  /** One entry per stop: the robot on the right side, then the one on the left. */
  stops: [Job, Job?][];
  /** Parts already on every product when it enters the line (point names). */
  prefitted?: string[];
  /** Body colour of the product and its painted parts (default: grey primer). */
  bodyColor?: number;
  /** Coats for "paint *", one per product. */
  colors?: string[];
}

const right = (x: number): RobotPlacement => ({
  id: '',
  name: '',
  position: [x, -ROBOT_OFFSET],
  yawDeg: 90,
});
const left = (x: number): RobotPlacement => ({
  id: '',
  name: '',
  position: [x, ROBOT_OFFSET],
  yawDeg: 270,
});

const named = (p: RobotPlacement, i: number, job?: Partial<Job>): RobotPlacement => ({
  ...p,
  id: ROBOT_IDS[i],
  name: `Robot ${ROBOT_IDS[i]}`,
  home: TUCKED_HOME,
  tool: job?.tool ?? 'gripper',
  role: job?.role,
});

/** Parts rack beside a robot, on its right-hand side. */
function rackFor(r: RobotPlacement): StationDefinition {
  const side = r.yawDeg === 90 ? 1 : -1;
  return {
    id: `rack-${r.id.toLowerCase()}`,
    name: `Rack ${r.id}`,
    kind: 'rack',
    center: [r.position[0] + side * RACK_OFFSET, r.position[1]],
    size: RACK_SIZE,
  };
}

/** Numbers parts per type across the whole cell: wheel-1, wheel-2, ... */
class Stock {
  readonly parts: WorkObjectDefinition[] = [];
  private counts = new Map<string, number>();

  add(type: string, station: string, extra: Partial<WorkObjectDefinition> = {}) {
    const n = (this.counts.get(type) ?? 0) + 1;
    this.counts.set(type, n);
    const p = makePart(type, n, station, extra);
    this.parts.push(p);
    return p;
  }

  /** Lay parts out on a rack in rows; flat parts of one type share a stack. */
  fillRack(rack: StationDefinition, types: string[]) {
    const gap = 14;
    const [w, d] = rack.size;
    let x = 0;
    let y = 0;
    let row = 0;
    const slots: { type: string; x: number; y: number; layer: number }[] = [];
    const stacks = new Map<string, { x: number; y: number; layers: number }>();
    for (const type of types) {
      const t = partType(type);
      const stack = stacks.get(type);
      if (t.stack && stack) {
        slots.push({ type, x: stack.x, y: stack.y, layer: stack.layers++ });
        continue;
      }
      const [pw, pd] = t.dims;
      if (x > 0 && x + pw > w) {
        x = 0;
        y += row + gap;
        row = 0;
      }
      const at = { x: x + pw / 2, y: y + pd / 2 };
      slots.push({ type, ...at, layer: 0 });
      if (t.stack) stacks.set(type, { ...at, layers: 1 });
      x += pw + gap;
      row = Math.max(row, pd);
    }
    const used = y + row;
    if (used > d) throw new Error(`${rack.id} is too small for ${types.join(', ')}`);
    for (const s of slots)
      this.add(s.type, rack.id, {
        startOffset: [s.x - w / 2, s.y - used / 2],
        ...(s.layer ? { startLayer: s.layer } : {}),
      });
  }
}

const words = (work: string) =>
  work
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.split(/\s+/));

/** Types of the parts a job takes from its rack for one product. */
const partsOf = (job: Job) =>
  words(job.work)
    .filter((w) => w[0] === 'fit')
    .map((w) => w[1]);

/** Instruction lines for one product. */
function linesFor(job: Job, stop: string, color?: string): string[] {
  return words(job.work).flatMap(([verb, a, b]) => {
    switch (verb) {
      case 'fit':
        return [`PICK ${a}`, `PLACE ${stop}.${b}`];
      case 'paint':
        return [`PAINT ${stop} ${a === '*' ? (color ?? 'red') : a}`];
      case 'inspect':
        return [`INSPECT ${a ? `${stop}.${a}` : stop}`];
      case 'wait':
      case 'signal':
        return [`${verb.toUpperCase()} ${a}`];
      default:
        return [`${verb.toUpperCase()} ${stop}.${a}`];
    }
  });
}

export function lineCell(spec: LineSpec): CellLayout {
  const { product, count, stops } = spec;
  const stopIds = stops.map((_, i) => `stop-${i + 1}`);
  const xs = stops.map((_, i) => i * STOP_PITCH);
  const lastX = xs[xs.length - 1];
  const half = product.dims[0] / 2;
  const entryX = -(half + 420);
  const exitX = lastX + half + 420;

  const robots: RobotPlacement[] = [];
  const jobs: { robot: RobotPlacement; job: Job; stop: number }[] = [];
  stops.forEach((pair, s) => {
    pair.forEach((job, side) => {
      if (!job) return;
      const robot = named((side ? left : right)(xs[s]), robots.length, job);
      robots.push(robot);
      jobs.push({ robot, job, stop: s });
    });
  });

  const stock = new Stock();
  const racks: StationDefinition[] = [];
  for (const { robot, job } of jobs) {
    const perProduct = partsOf(job);
    if (!perProduct.length) continue;
    const rack = rackFor(robot);
    racks.push(rack);
    // Sorted by type so equal parts stand together.
    const all = Array.from({ length: count }, () => perProduct).flat();
    stock.fillRack(
      rack,
      all.sort((a, b) => perProduct.indexOf(a) - perProduct.indexOf(b)),
    );
  }
  const products = Array.from({ length: count }, (_, i) => makeProduct(product, i + 1, stopIds[0]));
  for (const p of products)
    for (const point of spec.prefitted ?? [])
      stock.add(product.points[point].accepts!, stopIds[0], {
        startFitted: { product: p.id, point },
      });

  if (spec.bodyColor !== undefined)
    for (const o of [...products, ...stock.parts])
      if (o.product || o.paintable) o.color = spec.bodyColor;

  // Wide enough to cover everything on the product: a stop's zone is its footprint.
  const trackWidth = Math.max(190, product.dims[1] + 30);
  const trackLength = exitX - entryX + product.dims[0] + 40;
  const stations: StationDefinition[] = [
    ...stopIds.map((id, i): StationDefinition => ({
      id,
      name: `Stop ${i + 1}`,
      kind: 'stop',
      center: [xs[i], 0],
      size: [product.dims[0] + 40, trackWidth, TRACK_HEIGHT],
    })),
    {
      id: 'track',
      name: 'Line',
      kind: 'conveyor',
      center: [(entryX + exitX) / 2, 0],
      size: [trackLength, trackWidth, TRACK_HEIGHT],
    },
    ...racks,
  ];

  // ---- the activity as instructions
  const text: string[] = [
    `# ${spec.name}: ${spec.description}`,
    `# ${count} ${count === 1 ? 'product moves' : 'products move'} through ${stops.length} ${
      stops.length === 1 ? 'stop' : 'stops'
    }.`,
    '',
    'LINE',
  ];
  for (let beat = 0; beat < count + stops.length - 1; beat++) {
    const busy = stopIds.map((_, s) => s).filter((s) => beat - s >= 0 && beat - s < count);
    const working = jobs.filter((j) => busy.includes(j.stop));
    text.push('  INDEX');
    text.push(`  SIGNAL ${busy.map((s) => `go-${s + 1}`).join(', ')}`);
    text.push(`  WAIT ${working.map((j) => `${j.robot.id.toLowerCase()}-done`).join(', ')}`);
  }
  text.push('  INDEX');
  for (const { robot, job, stop } of jobs) {
    const id = stopIds[stop];
    const done = `SIGNAL ${robot.id.toLowerCase()}-done`;
    const round = (color?: string) => {
      const lines = linesFor(job, id, color);
      // Fetch the first part while the next product is still on its way.
      const early = lines[0].startsWith('PICK') ? [lines.shift()!] : [];
      return [...early, `WAIT go-${stop + 1}`, ...lines, done];
    };
    text.push('', `ROBOT ${robot.id}  # ${job.role}`, '  HOME');
    if (/paint \*/.test(job.work) && count > 1)
      for (let i = 0; i < count; i++)
        text.push(...round(spec.colors?.[i % spec.colors.length]).map((l) => `  ${l}`));
    else if (count > 1) text.push(`  REPEAT ${count}`, ...round().map((l) => `    ${l}`), '  END');
    else text.push(...round(spec.colors?.[0]).map((l) => `  ${l}`));
    text.push('  HOME');
  }

  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    workcell: {
      id: spec.id,
      name: spec.name,
      stations,
      objects: [...products, ...stock.parts],
      approachHeightMm: 100,
      graspToleranceMm: 15,
    },
    robots,
    sharedStations: stopIds,
    job: 'script',
    track: { stops: stopIds, entryX, exitX, y: 0, speedMmS: 450 },
    script: `${text.join('\n')}\n`,
  };
}

// ---------------------------------------------------------------------- relay

export interface RelaySpec {
  id: string;
  name: string;
  description: string;
  arms: number;
  part: string;
  count: number;
  /** Extra instruction a robot does on the part at its outgoing table, by robot number (1..). */
  extra?: Record<number, { role: string; line: string }>;
}

const RELAY_PITCH = 450;
const RELAY_OFFSET = 470;

/** Parts go hand to hand: table 0, robot A, table 1, robot B, ... with robots on both sides. */
export function relayCell(spec: RelaySpec): CellLayout {
  const { arms, count } = spec;
  const last = arms;
  const tableId = (k: number) => (k === 0 ? 'start' : k === last ? 'finish' : `table-${k}`);
  const stock = new Stock();
  const dims = partType(spec.part).dims;
  const pitch = Math.max(dims[0], dims[1]) + 14;
  const slots = { cols: 2, rows: Math.ceil(count / 2), pitchMm: pitch, layers: 1 };
  const area: [number, number, number] = [
    slots.cols * pitch + 14,
    slots.rows * pitch + 14,
    TRACK_HEIGHT,
  ];
  const stations = Array.from({ length: arms + 1 }, (_, k): StationDefinition => {
    const end = k === 0 || k === last;
    return {
      id: tableId(k),
      name: k === 0 ? 'Start rack' : k === last ? 'Finish pallet' : `Table ${k}`,
      kind: k === 0 ? 'rack' : k === last ? 'pallet' : 'table',
      center: [k * RELAY_PITCH, 0],
      size: end ? area : [130, 130, TRACK_HEIGHT],
      ...(end ? { slots } : {}),
    };
  });
  for (let i = 0; i < count; i++)
    stock.add(spec.part, 'start', {
      startOffset: [((i % 2) - 0.5) * pitch, (Math.floor(i / 2) - (slots.rows - 1) / 2) * pitch],
    });
  const robots = Array.from({ length: arms }, (_, i) => {
    const x = (i + 0.5) * RELAY_PITCH;
    const p = i % 2 ? left(x) : right(x);
    p.position = [x, i % 2 ? RELAY_OFFSET : -RELAY_OFFSET];
    return named(p, i, {
      role:
        spec.extra?.[i + 1]?.role ??
        (i === 0 ? 'Feeds the relay' : i === arms - 1 ? 'Stacks the pallet' : 'Passes parts on'),
    });
  });
  const text = [`# ${spec.name}: ${spec.description}`, ''];
  robots.forEach((r, i) => {
    const into = i > 0;
    const out = i < arms - 1;
    const extra = spec.extra?.[i + 1];
    text.push(`ROBOT ${r.id}  # ${r.role}`, '  HOME');
    if (into) text.push(`  SIGNAL free-${i}`);
    text.push(`  REPEAT ${count}`);
    if (into) text.push(`    WAIT full-${i}`);
    text.push(`    PICK ${tableId(i)}`);
    if (into) text.push(`    SIGNAL free-${i}`);
    if (out) text.push(`    WAIT free-${i + 1}`);
    text.push(`    PLACE ${tableId(i + 1)}`);
    if (extra) text.push(`    ${extra.line.replace('@', tableId(i + 1))}`);
    if (out) text.push(`    SIGNAL full-${i + 1}`);
    text.push('  END', '  HOME', '');
  });
  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    workcell: {
      id: spec.id,
      name: spec.name,
      stations,
      objects: stock.parts,
      approachHeightMm: 100,
      graspToleranceMm: 15,
    },
    robots,
    sharedStations: stations.map((s) => s.id),
    job: 'script',
    script: `${text.join('\n').trimEnd()}\n`,
  };
}

// ---------------------------------------------------------------------- bays

export interface BaySpec {
  id: string;
  name: string;
  description: string;
  bays: number;
  /** Pairs stack boxes on one pallet, or one loads and the other unloads a machine. */
  kind: 'pallet' | 'machine';
  /** Part type per bay. */
  parts: string[];
  /** Parts per robot (pallet) or per bay (machine). */
  count: number;
}

export function bayCell(spec: BaySpec): CellLayout {
  const stock = new Stock();
  const stations: StationDefinition[] = [];
  const robots: RobotPlacement[] = [];
  const text = [`# ${spec.name}: ${spec.description}`, ''];
  const machine = spec.kind === 'machine';
  for (let b = 0; b < spec.bays; b++) {
    const x = b * STOP_PITCH * 1.15;
    const type = spec.parts[b % spec.parts.length];
    const centre = machine ? `cnc-${b + 1}` : `pallet-${b + 1}`;
    stations.push({
      id: centre,
      name: machine ? `CNC ${b + 1}` : `Pallet ${b + 1}`,
      kind: machine ? 'machine' : 'pallet',
      center: [x, 0],
      size: machine ? [170, 170, 100] : [210, 150, 90],
      ...(machine ? {} : { slots: { cols: 3, rows: 2, pitchMm: 62, layers: 2 } }),
    });
    const a = named(right(x), robots.length, { role: machine ? 'Loads' : 'Stacks' });
    robots.push(a);
    const c = named(left(x), robots.length, { role: machine ? 'Unloads' : 'Stacks' });
    robots.push(c);
    const rackA = rackFor(a);
    const rackC = rackFor(c);
    stock.fillRack(rackA, Array<string>(spec.count).fill(type));
    stations.push(rackA);
    if (machine) {
      const k = b + 1;
      const out: StationDefinition = {
        ...rackC,
        id: `finished-${k}`,
        name: `Finished ${k}`,
        kind: 'pallet',
        size: [150, 210, 90],
        slots: { cols: 2, rows: 3, pitchMm: 62, layers: 1 },
      };
      stations.push(out);
      text.push(
        `ROBOT ${a.id}  # Loads CNC ${k}`,
        '  HOME',
        `  REPEAT ${spec.count}`,
        `    PICK ${type}`,
        `    WAIT empty-${k}`,
        `    PLACE ${centre}`,
        `    SIGNAL loaded-${k}`,
        '  END',
        '  HOME',
        '',
        `ROBOT ${c.id}  # Starts CNC ${k} and unloads it`,
        '  HOME',
        `  SIGNAL empty-${k}`,
        `  REPEAT ${spec.count}`,
        `    WAIT loaded-${k}`,
        `    START ${centre} FOR 3`,
        `    WAIT ${centre}`,
        `    PICK ${centre}`,
        `    SIGNAL empty-${k}`,
        `    PLACE ${out.id}`,
        '  END',
        '  HOME',
        '',
      );
    } else {
      stock.fillRack(rackC, Array<string>(spec.count).fill(type));
      stations.push(rackC);
      for (const [r, rack] of [
        [a, rackA],
        [c, rackC],
      ] as const)
        text.push(
          `ROBOT ${r.id}  # Stacks pallet ${b + 1}`,
          '  HOME',
          `  REPEAT ${spec.count}`,
          `    PICK ${rack.id}`,
          `    PLACE ${centre}`,
          '  END',
          '  HOME',
          '',
        );
    }
  }
  return {
    id: spec.id,
    name: spec.name,
    description: spec.description,
    workcell: {
      id: spec.id,
      name: spec.name,
      stations,
      objects: stock.parts,
      approachHeightMm: 100,
      graspToleranceMm: 15,
    },
    robots,
    sharedStations: stations.filter((s) => /^(pallet|cnc)-/.test(s.id)).map((s) => s.id),
    job: 'script',
    script: `${text.join('\n').trimEnd()}\n`,
  };
}
