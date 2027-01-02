import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector3, type Group } from 'three';
import type { Vec3 } from '../types/robot';
import { sharedFinish } from './model/materials';

/** One end of a hose: a point and the direction it leaves in, on a moving link. */
export interface HoseEnd {
  /** Joint the link belongs to (0 for J1). */
  joint: number;
  at: Vec3;
  /** Direction of travel from the first end to the second; its length sets the slack. */
  dir: Vec3;
}

const RINGS = 18;
const SIDES = 8;

/** Triangles of a tube with fixed ring and side counts. */
function tubeIndex(): number[] {
  const out: number[] = [];
  for (let i = 0; i < RINGS; i++)
    for (let k = 0; k < SIDES; k++) {
      const a = i * SIDES + k;
      const b = i * SIDES + ((k + 1) % SIDES);
      out.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  return out;
}

const inverse = new Matrix4();
const local = new Matrix4();
const p0 = new Vector3();
const p1 = new Vector3();
const d0 = new Vector3();
const d1 = new Vector3();
const point = new Vector3();
const tangent = new Vector3();
const side = new Vector3();
const up = new Vector3();

/**
 * Cable that bends with the arm: a curve between two links, recalculated when they move.
 * Drawn in the robot's base frame.
 */
export function FlexHose({
  root,
  joints,
  from,
  to,
  radius,
}: {
  root: RefObject<Group | null>;
  joints: RefObject<Group[]>;
  from: HoseEnd;
  to: HoseEnd;
  radius: number;
}) {
  const mesh = useMemo(() => {
    const g = new BufferGeometry();
    const size = (RINGS + 1) * SIDES * 3;
    g.setAttribute('position', new BufferAttribute(new Float32Array(size), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(size), 3));
    g.setIndex(tubeIndex());
    const m = new Mesh(g, sharedFinish('rubber'));
    m.frustumCulled = false;
    m.castShadow = true;
    return m;
  }, []);
  const last = useMemo(() => new Float64Array(6).fill(NaN), []);
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);

  useFrame(() => {
    const a = joints.current[from.joint];
    const b = joints.current[to.joint];
    if (!root.current || !a || !b) return;
    b.updateWorldMatrix(true, false);
    a.updateWorldMatrix(true, false);
    inverse.copy(root.current.matrixWorld).invert();
    local.multiplyMatrices(inverse, a.matrixWorld);
    p0.set(...from.at).applyMatrix4(local);
    d0.set(...from.at)
      .add(point.set(...from.dir))
      .applyMatrix4(local)
      .sub(p0);
    local.multiplyMatrices(inverse, b.matrixWorld);
    p1.set(...to.at).applyMatrix4(local);
    d1.set(...to.at)
      .add(point.set(...to.dir))
      .applyMatrix4(local)
      .sub(p1);
    const now = [p1.x - p0.x, p1.y - p0.y, p1.z - p0.z, p0.x, p0.y, p0.z];
    if (now.every((v, i) => Math.abs(v - last[i]) < 0.02)) return;
    last.set(now);

    const pos = mesh.geometry.getAttribute('position') as BufferAttribute;
    const nor = mesh.geometry.getAttribute('normal') as BufferAttribute;
    // Carry the side direction along the curve so the tube does not twist.
    side.set(0, 1, 0);
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS;
      const t2 = t * t;
      const t3 = t2 * t;
      point
        .set(0, 0, 0)
        .addScaledVector(p0, 2 * t3 - 3 * t2 + 1)
        .addScaledVector(d0, t3 - 2 * t2 + t)
        .addScaledVector(p1, -2 * t3 + 3 * t2)
        .addScaledVector(d1, t3 - t2);
      tangent
        .set(0, 0, 0)
        .addScaledVector(p0, 6 * t2 - 6 * t)
        .addScaledVector(d0, 3 * t2 - 4 * t + 1)
        .addScaledVector(p1, -6 * t2 + 6 * t)
        .addScaledVector(d1, 3 * t2 - 2 * t)
        .normalize();
      side.addScaledVector(tangent, -side.dot(tangent)).normalize();
      up.crossVectors(tangent, side);
      for (let k = 0; k < SIDES; k++) {
        const c = Math.cos((k * 2 * Math.PI) / SIDES);
        const s = Math.sin((k * 2 * Math.PI) / SIDES);
        const nx = side.x * c + up.x * s;
        const ny = side.y * c + up.y * s;
        const nz = side.z * c + up.z * s;
        const j = i * SIDES + k;
        pos.setXYZ(j, point.x + nx * radius, point.y + ny * radius, point.z + nz * radius);
        nor.setXYZ(j, nx, ny, nz);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  });

  return <primitive object={mesh} />;
}
