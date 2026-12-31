import type { JointAxis, Vec3 } from '../types/robot';

/** 4x4 homogeneous transform, row-major: m[row * 4 + col]. Translation in m[3], m[7], m[11]. */
export type Mat4 = number[];

export const identity = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Product of two rigid transforms (last row 0 0 0 1). Unrolled: it runs in every 1 ms step. */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  return [
    a[0] * b[0] + a[1] * b[4] + a[2] * b[8],
    a[0] * b[1] + a[1] * b[5] + a[2] * b[9],
    a[0] * b[2] + a[1] * b[6] + a[2] * b[10],
    a[0] * b[3] + a[1] * b[7] + a[2] * b[11] + a[3],
    a[4] * b[0] + a[5] * b[4] + a[6] * b[8],
    a[4] * b[1] + a[5] * b[5] + a[6] * b[9],
    a[4] * b[2] + a[5] * b[6] + a[6] * b[10],
    a[4] * b[3] + a[5] * b[7] + a[6] * b[11] + a[7],
    a[8] * b[0] + a[9] * b[4] + a[10] * b[8],
    a[8] * b[1] + a[9] * b[5] + a[10] * b[9],
    a[8] * b[2] + a[9] * b[6] + a[10] * b[10],
    a[8] * b[3] + a[9] * b[7] + a[10] * b[11] + a[11],
    0,
    0,
    0,
    1,
  ];
}

export const translation = (x: number, y: number, z: number): Mat4 => [
  1,
  0,
  0,
  x,
  0,
  1,
  0,
  y,
  0,
  0,
  1,
  z,
  0,
  0,
  0,
  1,
];

/** Right-handed rotation about a principal axis, angle in radians. */
export function rotation(axis: JointAxis, angle: number): Mat4 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  switch (axis) {
    case 'x':
      return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1];
    case 'y':
      return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1];
    case 'z':
      return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  }
}

export const getPosition = (m: Mat4): Vec3 => [m[3], m[7], m[11]];

/** Column c of the rotation part (c = 0: tool x axis, 1: y, 2: z) expressed in the parent frame. */
export const getAxis = (m: Mat4, c: 0 | 1 | 2): Vec3 => [m[c], m[4 + c], m[8 + c]];

/**
 * ZYX Euler angles (A about Z, then B about Y, then C about X), radians.
 * This is the A/B/C convention common on industrial teach pendants.
 */
export function toZyxEuler(m: Mat4): Vec3 {
  const a = Math.atan2(m[4], m[0]);
  const b = Math.atan2(-m[8], Math.hypot(m[0], m[4]));
  const c = Math.atan2(m[9], m[10]);
  return [a, b, c];
}

/** Pose from position (mm) and ZYX Euler A, B, C (radians): R = Rz(A) * Ry(B) * Rx(C). */
export function poseFromXyzAbc(position: Vec3, abc: Vec3): Mat4 {
  const r = multiply(rotation('z', abc[0]), multiply(rotation('y', abc[1]), rotation('x', abc[2])));
  r[3] = position[0];
  r[7] = position[1];
  r[11] = position[2];
  return r;
}

/** Copy of `m` with the translation removed. */
export const rotationPart = (m: Mat4): Mat4 => {
  const r = [...m];
  r[3] = r[7] = r[11] = 0;
  return r;
};

export const withPosition = (m: Mat4, p: Vec3): Mat4 => {
  const r = [...m];
  r[3] = p[0];
  r[7] = p[1];
  r[11] = p[2];
  return r;
};

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const norm = (a: readonly number[]): number => Math.hypot(...a);

/** Solve A x = b by Gaussian elimination with partial pivoting. Returns null if singular. */
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Determinant by LU elimination (small matrices). */
export function determinant(A: number[][]): number {
  const n = A.length;
  const M = A.map((r) => [...r]);
  let det = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-18) return 0;
    if (p !== c) {
      [M[c], M[p]] = [M[p], M[c]];
      det = -det;
    }
    det *= M[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k < n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return det;
}

/** Inverse of a rigid transform (rotation + translation). */
export function invertRigid(m: Mat4): Mat4 {
  const r = [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]];
  const t = [m[3], m[7], m[11]];
  const out: Mat4 = [];
  for (let i = 0; i < 3; i++) {
    const row = r.slice(i * 3, i * 3 + 3);
    out.push(...row, -(row[0] * t[0] + row[1] * t[1] + row[2] * t[2]));
  }
  out.push(0, 0, 0, 1);
  return out;
}
