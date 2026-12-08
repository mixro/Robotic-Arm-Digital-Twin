import type { RobotDefinition } from '../../types/robot';
import { getPosition } from '../../utils/math';
import { degToRad } from '../../utils/units';
import { forwardKinematics } from './fk';

/**
 * Reachable workspace of the wrist centre (the J5 axis point), the usual way an industrial arm's
 * working envelope is drawn. J2 and J3 are swept through their limits in the arm's vertical
 * plane; the boundary is traced in polar bins around the J2 axis, then revolved by J1's range.
 */
export interface WorkspaceEnvelope {
  /** Closed outline in the arm plane: [x, z] mm, x along the arm's horizontal direction. */
  section: [number, number][];
  /** Inner boundary when every direction is reachable (the section is then a ring). */
  hole: [number, number][] | null;
  /** J2 axis position [x, z] in the arm plane, the centre of the polar bins. */
  pivot: [number, number];
  /** Outer and inner reach from the pivot per angle bin (NaN where nothing is reachable). */
  outer: number[];
  inner: number[];
  binDeg: number;
  /** Furthest horizontal reach of the wrist centre, mm. */
  maxRadius: number;
  /** J1 range, radians. */
  j1Min: number;
  j1Max: number;
}

const cache = new WeakMap<RobotDefinition, WorkspaceEnvelope>();

export function workspaceEnvelope(
  def: RobotDefinition,
  stepDeg = 1,
  binDeg = 2,
): WorkspaceEnvelope {
  const cached = cache.get(def);
  if (cached) return cached;
  const [j1, j2, j3] = def.joints;
  const pivot: [number, number] = [j2.parentOffset[0], j1.parentOffset[2] + j2.parentOffset[2]];
  const bins = Math.round(360 / binDeg);
  const outer = new Array<number>(bins).fill(NaN);
  const inner = new Array<number>(bins).fill(NaN);
  const q = def.joints.map(() => 0);
  let maxRadius = 0;
  for (let a = j2.minDeg; a <= j2.maxDeg; a += stepDeg) {
    for (let b = j3.minDeg; b <= j3.maxDeg; b += stepDeg) {
      q[1] = degToRad(a);
      q[2] = degToRad(b);
      const [x, , z] = getPosition(forwardKinematics(def, q).jointFrames[4]);
      maxRadius = Math.max(maxRadius, Math.abs(x));
      const dx = x - pivot[0];
      const dz = z - pivot[1];
      const d = Math.hypot(dx, dz);
      const bin = binOf(Math.atan2(dz, dx), bins);
      if (!(d <= outer[bin])) outer[bin] = d;
      if (!(d >= inner[bin])) inner[bin] = d;
    }
  }
  // Start the outline just after the largest run of empty bins so it does not wrap through it.
  let start = 0;
  let gapLen = 0;
  for (let i = 0; i < bins; i++) {
    if (!Number.isNaN(outer[i])) continue;
    let n = 0;
    while (n < bins && Number.isNaN(outer[(i + n) % bins])) n++;
    if (n > gapLen) {
      gapLen = n;
      start = (i + n) % bins;
    }
  }
  const order = Array.from({ length: bins }, (_, k) => (start + k) % bins).filter(
    (i) => !Number.isNaN(outer[i]),
  );
  const point = (i: number, d: number): [number, number] => {
    const ang = degToRad((i + 0.5) * binDeg - 180);
    return [pivot[0] + d * Math.cos(ang), pivot[1] + d * Math.sin(ang)];
  };
  const ring = gapLen === 0;
  const section = ring
    ? order.map((i) => point(i, outer[i]))
    : [
        ...order.map((i) => point(i, outer[i])),
        ...[...order].reverse().map((i) => point(i, inner[i])),
      ];
  const env: WorkspaceEnvelope = {
    section,
    hole: ring ? order.map((i) => point(i, inner[i])) : null,
    pivot,
    outer,
    inner,
    binDeg,
    maxRadius,
    j1Min: degToRad(j1.minDeg),
    j1Max: degToRad(j1.maxDeg),
  };
  cache.set(def, env);
  return env;
}

function binOf(angle: number, bins: number): number {
  const u = (angle + Math.PI) / (2 * Math.PI);
  return Math.min(bins - 1, Math.max(0, Math.floor(u * bins)));
}

/**
 * How much of the reach the wrist centre uses at joint angles q: 0 at the inner boundary, 1 at
 * the outer boundary, for the polar bin it is in. Null if the bin is empty.
 */
export function reachUsage(def: RobotDefinition, q: number[]): number | null {
  const env = workspaceEnvelope(def);
  const p = getPosition(forwardKinematics(def, q).jointFrames[4]);
  // Horizontal distance in the arm's own plane (negative when reaching over the back).
  const x = p[0] * Math.cos(q[0]) + p[1] * Math.sin(q[0]);
  const dx = x - env.pivot[0];
  const dz = p[2] - env.pivot[1];
  const bin = binOf(Math.atan2(dz, dx), env.outer.length);
  const lo = env.inner[bin];
  const hi = env.outer[bin];
  if (Number.isNaN(hi)) return null;
  return hi - lo < 1 ? 1 : Math.min(1, Math.max(0, (Math.hypot(dx, dz) - lo) / (hi - lo)));
}
