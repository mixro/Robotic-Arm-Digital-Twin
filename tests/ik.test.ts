import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { isWristReachable, poseError, solveIK } from '../src/simulation/kinematics/ik';
import { geometricJacobian, manipulability } from '../src/simulation/kinematics/jacobian';
import { isWithinLimits } from '../src/simulation/kinematics/limits';
import {
  getAxis,
  multiply,
  norm,
  poseFromXyzAbc,
  rotation,
  toZyxEuler,
  translation,
} from '../src/utils/math';
import { degArrayToRad, degToRad } from '../src/utils/units';

const home = degArrayToRad(arm.poses.home);
let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Random pose away from limits and from the J5 = 0 wrist singularity. */
const randomQ = () =>
  arm.joints.map((j, i) => {
    const span = (j.maxDeg - j.minDeg) * 0.6;
    let v = (j.minDeg + j.maxDeg) / 2 + (rand() - 0.5) * span;
    if (i === 4 && Math.abs(v) < 20) v = 20 * Math.sign(v || 1);
    return degToRad(v);
  });

describe('Jacobian', () => {
  it('matches finite differences of forward kinematics', () => {
    for (let n = 0; n < 10; n++) {
      const q = randomQ();
      const J = geometricJacobian(arm, q);
      const T0 = forwardKinematics(arm, q).tcp;
      const h = 1e-6;
      for (let c = 0; c < 6; c++) {
        const q2 = [...q];
        q2[c] += h;
        const e = poseError(T0, forwardKinematics(arm, q2).tcp).map((v) => v / h);
        e.forEach((v, r) => expect(J[r][c]).toBeCloseTo(v, 4));
      }
    }
  });

  it('manipulability drops to zero when the wrist is straight (J5 = 0)', () => {
    expect(manipulability(geometricJacobian(arm, home))).toBeGreaterThan(0.02);
    expect(
      manipulability(geometricJacobian(arm, degArrayToRad([0, 10, 20, 0, 0, 0]))),
    ).toBeLessThan(1e-9);
  });
});

describe('inverse kinematics', () => {
  it('round-trips random non-singular poses from a nearby seed', () => {
    for (let n = 0; n < 40; n++) {
      let q = randomQ();
      // Skip poses near shoulder/elbow/wrist singularities; those are tested separately.
      while (manipulability(geometricJacobian(arm, q)) < 0.004) q = randomQ();
      const target = forwardKinematics(arm, q).tcp;
      const start = q.map((v) => v + degToRad((rand() - 0.5) * 20));
      const r = solveIK(arm, target, start);
      expect(r.ok, r.message).toBe(true);
      expect(r.positionErrorMm).toBeLessThan(0.1);
      expect(r.orientationErrorDeg).toBeLessThan(0.05);
      expect(isWithinLimits(arm, r.q)).toBe(true);
      expect(norm(poseError(forwardKinematics(arm, r.q).tcp, target))).toBeLessThan(1e-3);
    }
  });

  it('reaches tool-down targets on a table from home', () => {
    for (const [x, y, z] of [
      [400, -260, 140],
      [400, 260, 290],
      [550, 0, 100],
      [300, 300, 400],
    ]) {
      const phi = Math.atan2(y, x);
      const target = multiply(
        translation(x, y, z),
        multiply(rotation('z', phi), rotation('y', Math.PI / 2)),
      );
      const r = solveIK(arm, target, home);
      expect(r.ok, `${x},${y},${z}: ${r.message}`).toBe(true);
      const a = getAxis(forwardKinematics(arm, r.q).tcp, 0);
      expect(a[2]).toBeCloseTo(-1, 4);
    }
  });

  it('reports targets outside the workspace as unreachable and leaves the seed untouched', () => {
    const target = poseFromXyzAbc([1100, 0, 400], [0, Math.PI / 2, 0]);
    expect(isWristReachable(arm, target)).toBe(false);
    const r = solveIK(arm, target, home);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('unreachable');
    expect(r.q).toEqual(home);
  });

  it('reports a reachable target that needs a joint past its limit', () => {
    // Behind the robot with J1 limited to +/-170 deg: reachable in space, blocked by J1.
    const target = poseFromXyzAbc([-450, 0, 300], [Math.PI, Math.PI / 2, 0]);
    expect(isWristReachable(arm, target)).toBe(true);
    const r = solveIK(arm, target, home);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('joint-limits');
  });

  it('flags poses near the wrist singularity', () => {
    const q = degArrayToRad([0, 10, 20, 0, 2, 0]);
    const r = solveIK(arm, forwardKinematics(arm, q).tcp, q);
    expect(r.ok).toBe(true);
    expect(r.nearSingular).toBe(true);
  });

  it('poseFromXyzAbc is the inverse of the A/B/C readout', () => {
    const abc: [number, number, number] = [0.4, -0.3, 1.1];
    const T = poseFromXyzAbc([100, 200, 300], abc);
    toZyxEuler(T).forEach((v, i) => expect(v).toBeCloseTo(abc[i], 9));
  });
});
