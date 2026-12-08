import type { RobotDefinition, Vec3 } from '../../types/robot';
import { cross, determinant, getAxis, getPosition, sub, type Mat4 } from '../../utils/math';
import { forwardKinematics } from './fk';

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

/**
 * Geometric Jacobian (6 x n) at the TCP, in the base frame.
 * Rows 0-2: linear velocity in metres per radian. Rows 3-5: angular velocity (rad/rad).
 * For revolute joint i with world axis z_i through point p_i:
 *   J_v = z_i x (p_tcp - p_i),   J_w = z_i
 */
export function geometricJacobian(
  def: RobotDefinition,
  q: readonly number[],
  tcp?: Mat4,
): number[][] {
  const fk = forwardKinematics(def, q);
  const pTcp = getPosition(tcp ?? fk.tcp);
  const J: number[][] = [[], [], [], [], [], []];
  def.joints.forEach((joint, i) => {
    const frame = fk.jointFrames[i];
    const z = getAxis(frame, AXIS_INDEX[joint.axis]);
    const r = sub(pTcp, getPosition(frame)).map((v) => v / 1000) as Vec3;
    const v = cross(z, r);
    J[0][i] = v[0];
    J[1][i] = v[1];
    J[2][i] = v[2];
    J[3][i] = z[0];
    J[4][i] = z[1];
    J[5][i] = z[2];
  });
  return J;
}

/** Yoshikawa manipulability sqrt(det(J J^T)); approaches 0 at a singularity. */
export function manipulability(J: number[][]): number {
  const n = J.length;
  const A = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => J[i].reduce((s, v, k) => s + v * J[j][k], 0)),
  );
  return Math.sqrt(Math.max(0, determinant(A)));
}
