import type { RobotDefinition, Vec3 } from '../../types/robot';
import {
  getPosition,
  identity,
  multiply,
  rotation,
  toZyxEuler,
  translation,
  type Mat4,
} from '../../utils/math';

export interface ForwardKinematicsResult {
  /** World (robot base) transform of each joint frame, after its rotation. */
  jointFrames: Mat4[];
  /** Flange (J6) frame. */
  flange: Mat4;
  /** Tool centre point frame. */
  tcp: Mat4;
  /** TCP position in mm. */
  position: Vec3;
  /** TCP orientation as ZYX Euler A, B, C in radians. */
  orientation: Vec3;
}

/**
 * Forward kinematics: product of per-joint transforms.
 *
 *   T_tcp = prod_i ( Trans(offset_i) * Rot(axis_i, q_i) ) * Trans(tcpOffset)
 *
 * The renderer builds its scene graph the same way (translate, then rotate), so the
 * TCP computed here equals the rendered TCP. tests/fk-renderer.test.ts checks this.
 *
 * @param q joint angles in radians
 */
export function forwardKinematics(
  def: RobotDefinition,
  q: readonly number[],
): ForwardKinematicsResult {
  if (q.length !== def.joints.length) {
    throw new Error(`Expected ${def.joints.length} joint values, got ${q.length}`);
  }
  let t = identity();
  const jointFrames: Mat4[] = [];
  def.joints.forEach((joint, i) => {
    const [x, y, z] = joint.parentOffset;
    t = multiply(t, multiply(translation(x, y, z), rotation(joint.axis, q[i])));
    jointFrames.push(t);
  });
  const [tx, ty, tz] = def.gripper.tcpOffset;
  const tcp = multiply(t, translation(tx, ty, tz));
  return {
    jointFrames,
    flange: t,
    tcp,
    position: getPosition(tcp),
    orientation: toZyxEuler(tcp),
  };
}
