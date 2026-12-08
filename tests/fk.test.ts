import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { getAxis } from '../src/utils/math';
import { degArrayToRad, radToDeg } from '../src/utils/units';

const fkDeg = (deg: number[]) => forwardKinematics(arm, degArrayToRad(deg));
const expectVec = (a: number[], b: number[], digits = 6) =>
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));

describe('forward kinematics', () => {
  it('zero pose: TCP straight ahead at forearm height', () => {
    // x = 25 + 365 + 80 + 130, z = 400 + 335 + 25
    expectVec(fkDeg([0, 0, 0, 0, 0, 0]).position, [600, 0, 760]);
  });

  it('J1 = 90° turns the zero-pose TCP onto +Y', () => {
    expectVec(fkDeg([90, 0, 0, 0, 0, 0]).position, [0, 600, 760]);
  });

  it('home pose: hand-calculated TCP, tool pointing straight down', () => {
    const r = fkDeg(arm.poses.home);
    const s10 = Math.sin((10 * Math.PI) / 180);
    const c10 = Math.cos((10 * Math.PI) / 180);
    const s30 = Math.sin((30 * Math.PI) / 180);
    const c30 = Math.cos((30 * Math.PI) / 180);
    const x = 25 + 335 * s10 + 25 * s30 + 365 * c30;
    const z = 400 + 335 * c10 + 25 * c30 - 365 * s30 - 210;
    expectVec(r.position, [x, 0, z]);
    expectVec(getAxis(r.tcp, 0), [0, 0, -1]);
    expect(radToDeg(r.orientation[1])).toBeCloseTo(90, 6);
  });

  it('J4 and J6 roll do not move the TCP when the wrist is straight', () => {
    expectVec(fkDeg([0, 0, 0, 45, 0, -30]).position, [600, 0, 760]);
  });

  it('J6 roll changes only the C angle in the zero pose', () => {
    const r = fkDeg([0, 0, 0, 0, 0, 30]);
    expect(radToDeg(r.orientation[0])).toBeCloseTo(0, 6);
    expect(radToDeg(r.orientation[1])).toBeCloseTo(0, 6);
    expect(radToDeg(r.orientation[2])).toBeCloseTo(30, 6);
  });

  it('stretched arm: wrist centre reach matches the reference (about 725 mm)', () => {
    // J3 = -90° points the forearm straight up, in line with the upper arm.
    const r = fkDeg([0, 90, -90, 0, 0, 0]);
    const wrist = r.jointFrames[4];
    const horizontal = Math.hypot(wrist[3], wrist[7]);
    expect(horizontal).toBeCloseTo(25 + 335 + 365, 6);
  });

  it('rejects a wrong number of joints', () => {
    expect(() => forwardKinematics(arm, [0, 0, 0])).toThrow();
  });
});
