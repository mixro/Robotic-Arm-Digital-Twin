import type {
  PartShape,
  StationDefinition,
  ToolKind,
  WorkcellDefinition,
  WorkObjectDefinition,
} from '../../types/workcell';
import {
  getPosition,
  multiply,
  norm,
  rotation,
  sub,
  translation,
  type Mat4,
} from '../../utils/math';

/** Live state of one part: resting in the cell, or held by the gripper. */
export interface WorkObjectState {
  def: WorkObjectDefinition;
  /** World pose of the part centre while it rests (ignored while held). */
  pose: Mat4;
  /** Pose of the part relative to the TCP while it is held, otherwise null. */
  grasp: Mat4 | null;
  /** Id of the robot holding the part, or null. */
  heldBy: string | null;
  /** Passed inspection on the line. */
  inspected?: boolean;
  /** Fitted to a product: it travels with the product at this relative pose. */
  fitted?: { product: string; point: string; rel: Mat4 } | null;
  /** Not in the cell yet (or already shipped). */
  hidden?: boolean;
  /** Colour after painting. */
  paint?: number;
  /** Welds, glue beads and screws left on the part, relative to its centre. */
  marks?: ProcessMark[];
}

export interface ProcessMark {
  kind: 'weld' | 'glue' | 'screw';
  from: [number, number, number];
  to?: [number, number, number];
}

/** Size along x, y, z. */
export const dimsOf = (d: WorkObjectDefinition): [number, number, number] =>
  d.dims ?? [d.sizeMm, d.sizeMm, d.sizeMm];

/** Fingers reach at most this far down over a part. */
const FINGER_DEPTH_MM = 20;

/**
 * Height of the TCP above the part's centre when it is gripped: a suction cup sits on the top
 * face; fingers reach 20 mm down (the centre of a 40 mm cube).
 */
export function graspHeight(d: WorkObjectDefinition, tool: ToolKind = 'gripper'): number {
  const half = dimsOf(d)[2] / 2;
  return tool === 'vacuum' ? half : half - Math.min(half, FINGER_DEPTH_MM);
}

/** Fitting of a part that is on a product from the start. */
function startFit(cell: WorkcellDefinition, d: WorkObjectDefinition): WorkObjectState['fitted'] {
  if (!d.startFitted) return null;
  const product = cell.objects.find((o) => o.id === d.startFitted!.product);
  const point = product?.product?.points[d.startFitted.point];
  if (!point) throw new Error(`${d.id} starts on an unknown place`);
  return { ...d.startFitted, rel: translation(...point.pos) };
}

/** Put a part back to how the cell started. */
export function resetObject(cell: WorkcellDefinition, o: WorkObjectState): void {
  o.pose = startPose(cell, o.def);
  o.grasp = null;
  o.heldBy = null;
  o.fitted = startFit(cell, o.def);
  o.paint = undefined;
  o.marks = undefined;
  o.inspected = false;
}

/** Move a product together with everything fitted to it. */
export function moveProduct(objects: WorkObjectState[], product: WorkObjectState, pose: Mat4) {
  product.pose = pose;
  for (const o of objects)
    if (o.fitted?.product === product.def.id) o.pose = multiply(pose, o.fitted.rel);
}

/** Snapshot of a part for the UI and renderer. */
export interface WorkObjectSnapshot {
  id: string;
  name: string;
  sizeMm: number;
  dims: [number, number, number];
  shape: PartShape;
  marks: ProcessMark[];
  isProduct: boolean;
  massKg: number;
  color: number;
  pose: Mat4;
  held: boolean;
  /** Id of the robot holding it. */
  heldBy: string | null;
  /** Station the part rests on, or null (held, or on the floor). */
  stationId: string | null;
  inspected: boolean;
}

const onFootprint = (s: StationDefinition, x: number, y: number) =>
  Math.abs(x - s.center[0]) <= s.size[0] / 2 && Math.abs(y - s.center[1]) <= s.size[1] / 2;

/** A resting part's centre and edge length, as a possible support for another part. */
export interface PartFootprint {
  c: [number, number, number];
  dims: [number, number, number];
}

export const footprintOf = (o: WorkObjectState, pose: Mat4): PartFootprint => {
  const [x, y, z] = dimsOf(o.def);
  // A quarter turn swaps length and width.
  const turned = Math.abs(pose[4]) > 0.7;
  return { c: getPosition(pose), dims: turned ? [y, x, z] : [x, y, z] };
};

/**
 * Highest support surface under (x, y): a station top, the top of a resting part (so parts can
 * be stacked on a pallet), or the floor (z = 0). `station` is the station that carries it.
 */
export function supportUnder(
  cell: WorkcellDefinition,
  x: number,
  y: number,
  parts: PartFootprint[] = [],
): { z: number; station: StationDefinition | null; onPart: boolean } {
  let best: { z: number; station: StationDefinition | null; onPart: boolean } = {
    z: 0,
    station: null,
    onPart: false,
  };
  for (const s of cell.stations) {
    if (onFootprint(s, x, y) && s.size[2] > best.z)
      best = { z: s.size[2], station: s, onPart: false };
  }
  for (const p of parts) {
    const top = p.c[2] + p.dims[2] / 2;
    if (
      Math.abs(x - p.c[0]) < p.dims[0] / 2 &&
      Math.abs(y - p.c[1]) < p.dims[1] / 2 &&
      top > best.z
    )
      best = { ...best, z: top, onPart: true };
  }
  return best;
}

/** Upright pose of a part resting on whatever is under (x, y), keeping its yaw. */
export function restingPose(
  cell: WorkcellDefinition,
  obj: WorkObjectDefinition,
  x: number,
  y: number,
  yaw = 0,
  parts: PartFootprint[] = [],
): Mat4 {
  const z = supportUnder(cell, x, y, parts).z + dimsOf(obj)[2] / 2;
  return multiply(translation(x, y, z), rotation('z', yaw));
}

/** Pose of a part on its start station. */
export function startPose(cell: WorkcellDefinition, obj: WorkObjectDefinition): Mat4 {
  const s = cell.stations.find((st) => st.id === obj.startStation);
  if (!s) throw new Error(`Unknown station ${obj.startStation}`);
  const [dx, dy] = obj.startOffset ?? [0, 0];
  const pose = restingPose(cell, obj, s.center[0] + dx, s.center[1] + dy);
  pose[11] += (obj.startLayer ?? 0) * dimsOf(obj)[2];
  return pose;
}

export function createObjects(cell: WorkcellDefinition): WorkObjectState[] {
  return cell.objects.map((def) => ({
    def,
    pose: startPose(cell, def),
    grasp: null,
    heldBy: null,
    fitted: startFit(cell, def),
  }));
}

/** World pose of a part, given the current TCP pose. */
export function objectPose(o: WorkObjectState, tcp: Mat4): Mat4 {
  return o.grasp ? multiply(tcp, o.grasp) : o.pose;
}

/** Yaw (rotation about world Z) of a pose, from its x axis projected on the floor. */
export const yawOf = (m: Mat4): number => Math.atan2(m[4], m[0]);

/** Station whose top the part rests on, if any. */
export function stationOf(cell: WorkcellDefinition, o: WorkObjectState): StationDefinition | null {
  if (o.grasp || o.fitted || o.hidden) return null;
  const [x, y, z] = getPosition(o.pose);
  const support = supportUnder(cell, x, y);
  return Math.abs(z - dimsOf(o.def)[2] / 2 - support.z) < 0.5 ? support.station : null;
}

/** The free part closest to the TCP, if it is inside the grasp tolerance. */
export function graspCandidate(
  cell: WorkcellDefinition,
  objects: WorkObjectState[],
  tcpPosition: [number, number, number],
): WorkObjectState | null {
  let best: WorkObjectState | null = null;
  let bestDist = cell.graspToleranceMm;
  for (const o of objects) {
    if (o.grasp) continue;
    const d = norm(sub(getPosition(o.pose), tcpPosition));
    if (d <= bestDist) {
      best = o;
      bestDist = d;
    }
  }
  return best;
}
