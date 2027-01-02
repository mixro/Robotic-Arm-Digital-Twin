import { describe, expect, it } from 'vitest';
import { illustrativeArm as def } from '../src/data/robots/illustrative-6axis';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { planarArm, planarForward, planarInverse } from '../src/simulation/kinematics/planar';
import { degToRad } from '../src/utils/units';

const arm = planarArm(def);

describe('side-view arm of the Learn page', () => {
  it('puts the wrist where the full six-axis kinematics puts it', () => {
    for (const [a, b] of [
      [0, 0],
      [-20, 60],
      [45, 30],
    ]) {
      const q = [0, degToRad(a), degToRad(b), 0, 0, 0];
      const { wrist } = planarForward(arm, q[1], q[2]);
      // With J5 = 0 the tool points along the forearm: step back from the TCP to the wrist.
      const tcp = forwardKinematics(def, q).position;
      const back = def.joints[5].parentOffset[0] + def.gripper.tcpOffset[0];
      const t = q[1] + q[2];
      expect(wrist[0]).toBeCloseTo(tcp[0] - back * Math.cos(t), 6);
      expect(wrist[1]).toBeCloseTo(tcp[2] + back * Math.sin(t), 6);
    }
  });

  it('solves the angles back from the wrist position, and refuses points out of reach', () => {
    const { wrist } = planarForward(arm, degToRad(25), degToRad(50));
    const q = planarInverse(arm, wrist[0], wrist[1])!;
    expect(q[0]).toBeCloseTo(degToRad(25), 9);
    expect(q[1]).toBeCloseTo(degToRad(50), 9);
    expect(planarInverse(arm, 900, 400)).toBeNull();
  });
});
