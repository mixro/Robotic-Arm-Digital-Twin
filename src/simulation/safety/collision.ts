import type { CollisionShape, RobotDefinition, Vec3 } from '../../types/robot';
import type { WorkcellDefinition } from '../../types/workcell';
import { identity, multiply, type Mat4 } from '../../utils/math';
import { forwardKinematics } from '../kinematics/fk';

/**
 * Collision checking with sphere-covered shapes.
 *
 * Every link's collision capsules and boxes are covered by a handful of spheres in the link
 * frame. A check places the spheres with forward kinematics and tests them against the floor,
 * the workcell stations (axis-aligned boxes), the held part, and the robot's own links that are
 * at least three joints apart (closer links touch by design at their joints). Sphere tests are
 * cheap enough to run on every 1 ms step and when planning a move.
 */

export interface Sphere {
  c: Vec3;
  r: number;
}

interface LinkSpheres {
  name: string;
  /** Joint frame index, -1 for the base. */
  frame: number;
  spheres: Sphere[];
  /** One sphere around all of them, for a quick reject. */
  bound: Sphere;
}

export interface CollisionHit {
  /** What collided, e.g. "Forearm · J4". */
  a: string;
  /** What it hit, e.g. "Stand A", "the floor". */
  b: string;
  depthMm: number;
}

export interface HeldPart {
  name: string;
  /** Size along x, y, z. */
  dims: Vec3;
  /** Part pose relative to the TCP. */
  grasp: Mat4;
}

/** Penetration below this is treated as touching, not colliding (e.g. a part set on a stand). */
export const CONTACT_TOLERANCE_MM = 0.5;

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

/** Spheres covering one collision shape, in the shape's link frame. */
export function coverShape(shape: CollisionShape): Sphere[] {
  const p = shape.position ?? [0, 0, 0];
  if (shape.shape === 'capsule') {
    const r = shape.size[0];
    const len = shape.size[2];
    const ax = AXIS_INDEX[shape.axis ?? 'z'];
    const n = Math.max(1, Math.ceil(len / r) + 1);
    return Array.from({ length: n }, (_, i) => {
      const c: Vec3 = [...p];
      c[ax] += n === 1 ? 0 : -len / 2 + (len * i) / (n - 1);
      return { c, r };
    });
  }
  // Box: spheres of radius half the smallest edge, on a grid across the two larger edges.
  const dims = [0, 1, 2].sort((a, b) => shape.size[a] - shape.size[b]);
  const r = shape.size[dims[0]] / 2;
  const steps = (d: number) => {
    const span = shape.size[d] - 2 * r;
    const n = Math.max(1, Math.ceil(span / r) + 1);
    return Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -span / 2 + (span * i) / (n - 1)));
  };
  const out: Sphere[] = [];
  for (const u of steps(dims[1])) {
    for (const v of steps(dims[2])) {
      const c: Vec3 = [...p];
      c[dims[1]] += u;
      c[dims[2]] += v;
      out.push({ c, r });
    }
  }
  return out;
}

/** Coarser cover for a held part: at most 5 x 5 spheres, enough against stands and tables. */
export function coverPart(dims: Vec3): { spheres: Sphere[]; bound: Sphere } {
  const key = dims.join();
  let v = partCache.get(key);
  if (!v) {
    const spheres = coverPartSpheres(dims);
    partCache.set(key, (v = { spheres, bound: boundOf(spheres) }));
  }
  return v;
}

const partCache = new Map<string, { spheres: Sphere[]; bound: Sphere }>();

function coverPartSpheres(dims: Vec3): Sphere[] {
  const all = coverShape({ shape: 'box', size: dims });
  if (all.length <= 25) return all;
  const o = [0, 1, 2].sort((a, b) => dims[a] - dims[b]);
  const r = dims[o[0]] / 2;
  const at = (d: number) => [-2, -1, 0, 1, 2].map((k) => (k / 2) * (dims[d] / 2 - r));
  return at(o[1]).flatMap((u) =>
    at(o[2]).map((v) => {
      const c: Vec3 = [0, 0, 0];
      c[o[1]] = u;
      c[o[2]] = v;
      return { c, r };
    }),
  );
}

const cache = new WeakMap<RobotDefinition, LinkSpheres[]>();

export function linkSpheres(def: RobotDefinition): LinkSpheres[] {
  let v = cache.get(def);
  if (!v) {
    v = def.links.map((l) => {
      const spheres = l.collision.flatMap(coverShape);
      return { name: l.name, frame: l.attachedTo, spheres, bound: boundOf(spheres) };
    });
    cache.set(def, v);
  }
  return v;
}

/** Sphere around a set of spheres. */
function boundOf(spheres: Sphere[]): Sphere {
  const n = Math.max(1, spheres.length);
  const c: Vec3 = [0, 0, 0];
  for (const s of spheres) for (let k = 0; k < 3; k++) c[k] += s.c[k] / n;
  let r = 0;
  for (const s of spheres)
    r = Math.max(r, Math.hypot(s.c[0] - c[0], s.c[1] - c[1], s.c[2] - c[2]) + s.r);
  return { c, r };
}

const moved = (m: Mat4, spheres: Sphere[]): Sphere[] =>
  spheres.map((s) => ({ c: place(m, s.c), r: s.r }));

const place = (m: Mat4, c: Vec3): Vec3 => [
  m[0] * c[0] + m[1] * c[1] + m[2] * c[2] + m[3],
  m[4] * c[0] + m[5] * c[1] + m[6] * c[2] + m[7],
  m[8] * c[0] + m[9] * c[1] + m[10] * c[2] + m[11],
];

function sphereBoxDepth(s: Sphere, min: Vec3, max: Vec3): number {
  let d2 = 0;
  for (let k = 0; k < 3; k++) {
    const c = s.c[k];
    const d = c < min[k] ? min[k] - c : c > max[k] ? c - max[k] : 0;
    d2 += d * d;
  }
  return d2 >= s.r * s.r ? -1 : s.r - Math.sqrt(d2);
}

const sphereSphereDepth = (a: Sphere, b: Sphere) => {
  const x = a.c[0] - b.c[0];
  const y = a.c[1] - b.c[1];
  const z = a.c[2] - b.c[2];
  const r = a.r + b.r;
  const d2 = x * x + y * y + z * z;
  // Far apart (nearly always): the exact depth does not matter, only that it is negative.
  return d2 >= r * r ? -1 : r - Math.sqrt(d2);
};

export interface Body {
  name: string;
  /** Joint frame index (-1 base); bodies fewer than three joints apart are not compared. */
  frame: number;
  spheres: Sphere[];
  bound: Sphere;
  /** The base stands on the floor. */
  grounded: boolean;
}

/** The robot's links (and held part) as sphere bodies in the robot base frame. */
export function robotBodies(
  def: RobotDefinition,
  q: number[],
  held: HeldPart | null = null,
): Body[] {
  const fk = forwardKinematics(def, q);
  const frameOf = (i: number) => (i < 0 ? identity() : fk.jointFrames[i]);
  const bodies: Body[] = linkSpheres(def).map((l) => {
    const m = frameOf(l.frame);
    return {
      name: l.name,
      frame: l.frame,
      spheres: moved(m, l.spheres),
      bound: { c: place(m, l.bound.c), r: l.bound.r },
      grounded: l.frame < 0,
    };
  });
  if (held) {
    const m = multiply(fk.tcp, held.grasp);
    const cover = coverPart(held.dims);
    bodies.push({
      name: held.name,
      // Rigid with the tool: compare with links as if it were part of J6.
      frame: def.joints.length - 1,
      spheres: moved(m, cover.spheres),
      bound: { c: place(m, cover.bound.c), r: cover.bound.r },
      grounded: false,
    });
  }
  return bodies;
}

/** Move bodies from a robot's base frame into the world. */
export const bodiesInWorld = (bodies: Body[], base: Mat4): Body[] =>
  bodies.map((b) => ({
    ...b,
    spheres: moved(base, b.spheres),
    bound: { c: place(base, b.bound.c), r: b.bound.r },
  }));

/**
 * Deepest overlap between two robots' bodies (both in the world frame), or null. Names are
 * prefixed with each robot's name.
 */
export function checkBetween(
  a: { name: string; bodies: Body[] },
  b: { name: string; bodies: Body[] },
): CollisionHit | null {
  let worst: CollisionHit | null = null;
  for (const ba of a.bodies) {
    b.bodies.forEach((bo) => {
      if (sphereSphereDepth(ba.bound, bo.bound) <= CONTACT_TOLERANCE_MM) return;
      for (const sa of ba.spheres) {
        for (const sb of bo.spheres) {
          const d = sphereSphereDepth(sa, sb);
          if (d > CONTACT_TOLERANCE_MM && (!worst || d > worst.depthMm))
            worst = { a: `${a.name} ${ba.name}`, b: `${b.name} ${bo.name}`, depthMm: d };
        }
      }
    });
  }
  return worst;
}

interface StationBox {
  name: string;
  min: Vec3;
  max: Vec3;
}

/** No point of the arm gets further from its base axis than this, tool and part included. */
const ARM_RADIUS_MM = 1100;
const boxCache = new WeakMap<WorkcellDefinition, StationBox[]>();

/** The stations this robot can touch, as boxes. Stops only mark a place on the line's box. */
function stationBoxes(cell: WorkcellDefinition): StationBox[] {
  let v = boxCache.get(cell);
  if (!v) {
    v = cell.stations
      .filter((s) => s.kind !== 'stop')
      .map((s): StationBox => {
        const [x, y] = s.center;
        const [w, d, h] = s.size;
        return {
          name: s.name,
          min: [x - w / 2, y - d / 2, 0],
          max: [x + w / 2, y + d / 2, h],
        };
      })
      .filter(({ min, max }) => {
        const dx = Math.max(min[0], -max[0], 0);
        const dy = Math.max(min[1], -max[1], 0);
        return Math.hypot(dx, dy) < ARM_RADIUS_MM;
      });
    boxCache.set(cell, v);
  }
  return v;
}

/**
 * Check a joint configuration. Returns the deepest collision, or null if the robot is clear.
 * `held` adds the part in the gripper, which then also must not hit the cell or the robot base.
 * The cell must be expressed in the robot's base frame.
 */
export function checkCollision(
  def: RobotDefinition,
  cell: WorkcellDefinition,
  q: number[],
  held: HeldPart | null = null,
): CollisionHit | null {
  const bodies = robotBodies(def, q, held);

  let worst: CollisionHit | null = null;
  const consider = (a: string, b: string, depth: number) => {
    if (depth > CONTACT_TOLERANCE_MM && (!worst || depth > worst.depthMm))
      worst = { a, b, depthMm: depth };
  };

  const boxes = stationBoxes(cell);
  for (const body of bodies) {
    if (body.grounded) continue;
    if (body.bound.c[2] < body.bound.r)
      for (const s of body.spheres) consider(body.name, 'the floor', s.r - s.c[2]);
    for (const box of boxes) {
      if (sphereBoxDepth(body.bound, box.min, box.max) <= CONTACT_TOLERANCE_MM) continue;
      for (const s of body.spheres)
        consider(body.name, box.name, sphereBoxDepth(s, box.min, box.max));
    }
  }
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (Math.abs(a.frame - b.frame) < 3) continue;
      if (sphereSphereDepth(a.bound, b.bound) <= CONTACT_TOLERANCE_MM) continue;
      for (const sa of a.spheres)
        for (const sb of b.spheres) consider(a.name, b.name, sphereSphereDepth(sa, sb));
    }
  }
  return worst;
}

export const describeHit = (h: CollisionHit) =>
  `${h.a} would hit ${h.b} (${h.depthMm.toFixed(1)} mm overlap)`;
