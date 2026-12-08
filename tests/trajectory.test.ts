import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { planJointMove, sampleJointMove, trapezoid } from '../src/simulation/trajectory/profiles';
import { degArrayToRad, degToRad } from '../src/utils/units';

const from = degArrayToRad(arm.poses.home);
const to = degArrayToRad([90, -20, 60, 45, 30, 180]);

describe('trapezoidal profile', () => {
  it('starts and ends at rest and is continuous', () => {
    expect(trapezoid(0, 0.25)).toEqual({ s: 0, ds: 0 });
    expect(trapezoid(1, 0.25)).toEqual({ s: 1, ds: 0 });
    const a = trapezoid(0.25 - 1e-9, 0.25);
    const b = trapezoid(0.25 + 1e-9, 0.25);
    expect(a.s).toBeCloseTo(b.s, 6);
    expect(a.ds).toBeCloseTo(b.ds, 6);
  });

  it('is monotonic', () => {
    let last = -1;
    for (let u = 0; u <= 1; u += 0.01) {
      const { s } = trapezoid(u, 0.25);
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });
});

describe('synchronised joint move', () => {
  it('reaches the target and all joints finish together', () => {
    const plan = planJointMove(arm, from, to, 1);
    const end = sampleJointMove(plan, plan.duration);
    expect(end.done).toBe(true);
    end.q.forEach((v, i) => expect(v).toBeCloseTo(to[i], 9));
    const mid = sampleJointMove(plan, plan.duration * 0.999);
    expect(mid.done).toBe(false);
  });

  it('never exceeds any joint velocity limit (scaled by override)', () => {
    for (const ovr of [1, 0.5, 0.1]) {
      const plan = planJointMove(arm, from, to, ovr);
      for (let t = 0; t <= plan.duration; t += plan.duration / 200) {
        const { qd } = sampleJointMove(plan, t);
        qd.forEach((v, i) =>
          expect(Math.abs(v)).toBeLessThanOrEqual(degToRad(arm.joints[i].maxVelDegS) * ovr + 1e-9),
        );
      }
    }
  });

  it('never exceeds any joint acceleration limit', () => {
    const plan = planJointMove(arm, from, to, 1);
    const dt = 1e-4;
    for (let t = dt; t < plan.duration - dt; t += plan.duration / 300) {
      const a = sampleJointMove(plan, t - dt).qd;
      const b = sampleJointMove(plan, t + dt).qd;
      b.forEach((v, i) => {
        const acc = Math.abs(v - a[i]) / (2 * dt);
        expect(acc).toBeLessThanOrEqual(degToRad(arm.joints[i].maxAccDegS2) * 1.001);
      });
    }
  });

  it('lower speed override makes the move longer', () => {
    expect(planJointMove(arm, from, to, 0.25).duration).toBeGreaterThan(
      planJointMove(arm, from, to, 1).duration,
    );
  });

  it('a zero-length move completes immediately', () => {
    const plan = planJointMove(arm, from, from, 1);
    expect(plan.duration).toBe(0);
    expect(sampleJointMove(plan, 0).done).toBe(true);
  });
});
