import { Group, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { applyJointAngles, buildJointChain } from '../src/three/jointChain';
import { degToRad } from '../src/utils/units';

/**
 * The renderer and the kinematics engine must agree. This builds the same Three.js scene
 * graph that RobotModel uses and compares the TCP world position with forward kinematics.
 */
describe('renderer hierarchy matches forward kinematics', () => {
  const root = new Group();
  const { joints, tcp } = buildJointChain(arm, root, () => new Object3D());

  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  for (let n = 0; n < 25; n++) {
    const q = arm.joints.map((j) => degToRad(j.minDeg + rand() * (j.maxDeg - j.minDeg)));
    it(`random pose ${n + 1}`, () => {
      applyJointAngles(arm, joints, q);
      root.updateMatrixWorld(true);
      const rendered = tcp.getWorldPosition(new Vector3());
      const [x, y, z] = forwardKinematics(arm, q).position;
      expect(rendered.x).toBeCloseTo(x, 6);
      expect(rendered.y).toBeCloseTo(y, 6);
      expect(rendered.z).toBeCloseTo(z, 6);
    });
  }
});
