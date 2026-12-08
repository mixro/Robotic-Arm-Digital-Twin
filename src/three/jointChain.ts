import type { Object3D } from 'three';
import type { RobotDefinition } from '../types/robot';

/**
 * Build the nested joint hierarchy: each joint is a child of the previous one, placed at its
 * parent offset and rotated about its own axis. Used by the renderer and by tests, so the
 * hierarchy cannot drift from forward kinematics.
 */
export function buildJointChain(
  def: RobotDefinition,
  root: Object3D,
  create: () => Object3D,
): { joints: Object3D[]; tcp: Object3D } {
  const joints: Object3D[] = [];
  let parent = root;
  for (const joint of def.joints) {
    const node = create();
    node.position.set(...joint.parentOffset);
    parent.add(node);
    joints.push(node);
    parent = node;
  }
  const tcp = create();
  tcp.position.set(...def.gripper.tcpOffset);
  parent.add(tcp);
  return { joints, tcp };
}

/** Write joint angles (radians) onto the joint nodes. */
export function applyJointAngles(
  def: RobotDefinition,
  joints: Object3D[],
  q: readonly number[],
): void {
  def.joints.forEach((joint, i) => {
    const node = joints[i];
    node.rotation.set(0, 0, 0);
    node.rotation[joint.axis] = q[i];
  });
}
