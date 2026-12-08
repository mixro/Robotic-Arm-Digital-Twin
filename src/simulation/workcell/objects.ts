import type {
  StationDefinition,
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
}

/** Snapshot of a part for the UI and renderer. */
export interface WorkObjectSnapshot {
  id: string;
  name: string;
  sizeMm: number;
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
  size: number;
}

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
    const top = p.c[2] + p.size / 2;
    if (Math.abs(x - p.c[0]) < p.size / 2 && Math.abs(y - p.c[1]) < p.size / 2 && top > best.z)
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
  const z = supportUnder(cell, x, y, parts).z + obj.sizeMm / 2;
  return multiply(translation(x, y, z), rotation('z', yaw));
}

/** Pose of a part on its start station. */
export function startPose(cell: WorkcellDefinition, obj: WorkObjectDefinition): Mat4 {
  const s = cell.stations.find((st) => st.id === obj.startStation);
  if (!s) throw new Error(`Unknown station ${obj.startStation}`);
  return restingPose(cell, obj, s.center[0], s.center[1]);
}

export function createObjects(cell: WorkcellDefinition): WorkObjectState[] {
  return cell.objects.map((def) => ({
    def,
    pose: startPose(cell, def),
    grasp: null,
    heldBy: null,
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
  if (o.grasp) return null;
  const [x, y, z] = getPosition(o.pose);
  const support = supportUnder(cell, x, y);
  return Math.abs(z - o.def.sizeMm / 2 - support.z) < 0.5 ? support.station : null;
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
