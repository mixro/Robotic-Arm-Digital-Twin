import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { JointAxis, Vec3 } from '../../types/robot';
import type { Finish } from './materials';

export type Point = [number, number];

const CREASE = 0.55;

/** Turn a shape drawn along +Y so that it runs along +axis. */
const alongAxis = (g: BufferGeometry, axis: JointAxis): BufferGeometry =>
  axis === 'x' ? g.rotateZ(-Math.PI / 2) : axis === 'z' ? g.rotateX(Math.PI / 2) : g;

/** Outline around two circles, like a connecting rod. Angles run counter-clockwise. */
export function rodOutline(a: Point, ra: number, b: Point, rb: number, seg = 20): Point[] {
  const dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)));
  const arc = (c: Point, r: number, from: number, to: number) =>
    Array.from({ length: seg + 1 }, (_, i): Point => {
      const k = from + ((to - from) * i) / seg;
      return [c[0] + r * Math.cos(k), c[1] + r * Math.sin(k)];
    });
  return [...arc(a, ra, dir + t, dir + 2 * Math.PI - t), ...arc(b, rb, dir - t, dir + t)];
}

/**
 * Builds one part from simple shapes, in millimetres. Shapes with the same finish are merged
 * into one mesh, so a detailed part costs only a few draw calls.
 */
export class Solid {
  private shapes = new Map<Finish, BufferGeometry[]>();

  add(finish: Finish, g: BufferGeometry, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0]): this {
    g.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...turn)),
        new Vector3(1, 1, 1),
      ),
    );
    const flat = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(flat.attributes))
      if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name);
    const list = this.shapes.get(finish);
    if (list) list.push(flat);
    else this.shapes.set(finish, [flat]);
    return this;
  }

  /** Box with rounded edges (radius 0 for sharp ones). */
  box(finish: Finish, size: Vec3, at?: Vec3, radius = 2, turn?: Vec3): this {
    const r = Math.min(radius, Math.min(...size) / 2 - 0.05);
    return this.add(
      finish,
      r > 0.2 ? new RoundedBoxGeometry(...size, r > 6 ? 4 : 2, r) : new BoxGeometry(...size),
      at,
      turn,
    );
  }

  /** Cylinder centred on `at`, with a small edge chamfer. r2 is the radius at the + end. */
  cyl(
    finish: Finish,
    r: number,
    length: number,
    axis: JointAxis,
    at?: Vec3,
    { r2 = r, seg = 36, chamfer = Math.min(1.5, r * 0.12, length * 0.2) } = {},
  ): this {
    if (r < 5 || seg < 12)
      return this.add(finish, alongAxis(new CylinderGeometry(r2, r, length, seg), axis), at);
    const h = length / 2;
    const c = chamfer;
    return this.lathe(
      finish,
      [
        [0, -h],
        [r - c, -h],
        [r, -h + c],
        [r2, h - c],
        [r2 - c, h],
        [0, h],
      ],
      axis,
      at,
      seg,
    );
  }

  /** Turned part: [radius, position along the axis] from the - end to the + end. */
  lathe(finish: Finish, profile: Point[], axis: JointAxis, at?: Vec3, seg = 44): this {
    const g = new LatheGeometry(
      profile.map(([r, h]) => new Vector2(Math.max(r, 0.001), h)),
      seg,
    );
    return this.add(finish, alongAxis(toCreasedNormals(g, CREASE), axis), at);
  }

  /** Ring or pipe: a hollow cylinder. */
  ring(
    finish: Finish,
    outer: number,
    inner: number,
    length: number,
    axis: JointAxis,
    at?: Vec3,
  ): this {
    const h = length / 2;
    return this.lathe(
      finish,
      [
        [inner, -h],
        [outer, -h],
        [outer, h],
        [inner, h],
        [inner, -h],
      ],
      axis,
      at,
    );
  }

  /**
   * Plate cut from an outline. The outline is drawn in the plane across `axis`:
   * axis y uses (x, z), axis z uses (x, y) and axis x uses (y, z).
   */
  plate(
    finish: Finish,
    outline: Point[],
    thickness: number,
    axis: JointAxis,
    at?: Vec3,
    { bevel = 2, holes = [] as Point[][] } = {},
  ): this {
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    shape.holes = holes.map((h) => new Path(h.map(([x, y]) => new Vector2(x, y))));
    const raw = new ExtrudeGeometry(shape, {
      depth: thickness - 2 * bevel,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelThickness: bevel,
      bevelSegments: bevel > 3 ? 3 : 1,
      steps: 1,
    });
    raw.translate(0, 0, -(thickness - 2 * bevel) / 2);
    const g = toCreasedNormals(raw, CREASE);
    if (axis === 'y') g.rotateX(Math.PI / 2);
    if (axis === 'x') g.rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
    return this.add(finish, g, at);
  }

  /** Ring of socket-head screws whose heads point along +axis (or - with a negative height). */
  bolts(
    count: number,
    ring: number,
    size: number,
    axis: JointAxis,
    at: Vec3,
    { finish = 'dark' as Finish, phase = 0, height = size * 0.9 } = {},
  ): this {
    for (let i = 0; i < count; i++) {
      const a = phase + (i * 2 * Math.PI) / count;
      const u = ring * Math.cos(a);
      const v = ring * Math.sin(a);
      const h = height / 2;
      const p: Vec3 = axis === 'x' ? [h, u, v] : axis === 'y' ? [u, h, v] : [u, v, h];
      this.cyl(finish, size, Math.abs(height), axis, [at[0] + p[0], at[1] + p[1], at[2] + p[2]], {
        seg: 10,
      });
    }
    return this;
  }

  /** Cable or hose through the given points. */
  tube(finish: Finish, points: Vec3[], radius: number): this {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
    return this.add(finish, new TubeGeometry(curve, points.length * 8, radius, 10));
  }

  torus(finish: Finish, ring: number, r: number, axis: JointAxis, at?: Vec3): this {
    const g = new TorusGeometry(ring, r, 10, 40);
    if (axis === 'x') g.rotateY(Math.PI / 2);
    if (axis === 'y') g.rotateX(Math.PI / 2);
    return this.add(finish, g, at);
  }

  ball(finish: Finish, r: number, at?: Vec3): this {
    return this.add(finish, new SphereGeometry(r, 24, 16), at);
  }

  /** Servo motor body: finned housing from `from` towards +axis (negative length: towards -). */
  motor(r: number, length: number, axis: JointAxis, at: Vec3): this {
    const s = Math.sign(length);
    const L = Math.abs(length);
    const fins: Point[] = [[0, 0]];
    const n = Math.max(3, Math.round((L * 0.55) / 7));
    const pitch = (L * 0.55) / n;
    fins.push([r, 0]);
    for (let i = 0; i < n; i++) {
      const z = L * 0.08 + i * pitch;
      fins.push([r, z], [r, z + pitch * 0.55], [r * 0.88, z + pitch * 0.55], [r * 0.88, z + pitch]);
    }
    fins.push([r * 0.94, L * 0.66], [r * 0.94, L * 0.94], [r * 0.84, L], [0, L]);
    const profile = s > 0 ? fins : fins.map(([a, h]): Point => [a, -h]).reverse();
    this.lathe('black', profile, axis, at, 32);
    return this;
  }

  /** Add another part as a whole at a position. */
  place(part: Solid, at: Vec3): this {
    for (const [finish, list] of part.shapes) for (const g of list) this.add(finish, g, at);
    return this;
  }

  /** Merged meshes, one per finish. */
  build(): { finish: Finish; geometry: BufferGeometry }[] {
    return [...this.shapes].map(([finish, list]) => ({
      finish,
      geometry: list.length === 1 ? list[0] : mergeGeometries(list)!,
    }));
  }
}

/** A part model; build() is called once and its result shared by every copy. */
export type PartModel = ReturnType<Solid['build']>;

const cache = new Map<string, PartModel>();

/** Build a part once per key, whatever the number of copies in the scene. */
export function cached(key: string, make: () => Solid): PartModel {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make().build()));
  return m;
}
