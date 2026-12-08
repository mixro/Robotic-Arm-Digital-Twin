import type { JointAxis, Vec3 } from '../types/robot';

/** 4x4 homogeneous transform, row-major: m[row * 4 + col]. Translation in m[3], m[7], m[11]. */
export type Mat4 = number[];

export const identity = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const r = new Array<number>(16);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[i * 4 + k] * b[k * 4 + j];
      r[i * 4 + j] = s;
    }
  }
  return r;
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
