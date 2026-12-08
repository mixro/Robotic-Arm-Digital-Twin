import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import {
  checkJointLimits,
  clampJoint,
  describeViolation,
  isWithinLimits,
  limitUsage,
} from '../src/simulation/kinematics/limits';
import { degArrayToRad, degToRad, radToDeg } from '../src/utils/units';

describe('joint limits', () => {
  it('accepts the named poses', () => {
    for (const pose of Object.values(arm.poses))
      expect(isWithinLimits(arm, degArrayToRad(pose))).toBe(true);
  });

  it('accepts values exactly on a limit', () => {
    expect(isWithinLimits(arm, degArrayToRad([170, 140, -120, 185, -120, 350]))).toBe(true);
  });

  it('reports the joint, side and limit that is exceeded', () => {
    const v = checkJointLimits(arm, degArrayToRad([0, 0, 0, 0, 121, 0]));
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ joint: 4, jointId: 'J5', side: 'max', limitDeg: 120 });
    expect(describeViolation(v[0])).toBe('J5 limit +120°');
  });

  it('clamps to the range', () => {
    expect(radToDeg(clampJoint(arm, 1, degToRad(-150)))).toBeCloseTo(-100);
    expect(radToDeg(clampJoint(arm, 1, degToRad(50)))).toBeCloseTo(50);
  });

  it('limit usage is 0 at zero and 1 at either limit', () => {
    expect(limitUsage(arm, 1, 0)).toBe(0);
    expect(limitUsage(arm, 1, degToRad(140))).toBeCloseTo(1);
    expect(limitUsage(arm, 1, degToRad(-100))).toBeCloseTo(1);
    expect(limitUsage(arm, 1, degToRad(-50))).toBeCloseTo(0.5);
  });
});
