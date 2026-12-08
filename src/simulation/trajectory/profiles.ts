import type { RobotDefinition } from '../../types/robot';
import { degToRad } from '../../utils/units';

/**
 * Normalised velocity profiles s(u), u = t / T in [0, 1], s in [0, 1].
 *
 * - trapezoid: constant acceleration, cruise, constant deceleration (jerk is unbounded at the
 *   corners).
 * - scurve: sinusoidal acceleration ramps, so acceleration is continuous and jerk is bounded.
 *   It needs twice the peak acceleration of the trapezoid for the same duration, which the
 *   planners account for.
 */
export type ProfileKind = 'trapezoid' | 'scurve';

export interface ProfileSample {
  s: number;
  /** ds/du */
  ds: number;
  /** d2s/du2 */
  dds: number;
}

export const DEFAULT_ACCEL_FRACTION = 0.25;
const MIN_DURATION = 0.05;

/** Peak ds/du of the profile. */
export const peakVelocity = (ta: number): number => 1 / (1 - ta);

/** Peak d2s/du2 of the profile. */
export const peakAcceleration = (kind: ProfileKind, ta: number): number =>
  (kind === 'scurve' ? 2 : 1) * (peakVelocity(ta) / ta);

function rampUp(kind: ProfileKind, u: number, ta: number, vp: number): ProfileSample {
  if (kind === 'trapezoid') return { s: (vp * u * u) / (2 * ta), ds: (vp * u) / ta, dds: vp / ta };
  const w = (2 * Math.PI) / ta;
  return {
    s: vp * ((u * u) / (2 * ta) + (Math.cos(w * u) - 1) / (ta * w * w)),
    ds: vp * (u / ta - Math.sin(w * u) / (ta * w)),
    dds: (vp / ta) * (1 - Math.cos(w * u)),
  };
}

export function profile(kind: ProfileKind, u: number, ta = DEFAULT_ACCEL_FRACTION): ProfileSample {
  if (u <= 0) return { s: 0, ds: 0, dds: 0 };
  if (u >= 1) return { s: 1, ds: 0, dds: 0 };
  const vp = peakVelocity(ta);
  if (u < ta) return rampUp(kind, u, ta, vp);
  if (u <= 1 - ta) return { s: (vp * ta) / 2 + vp * (u - ta), ds: vp, dds: 0 };
  const m = rampUp(kind, 1 - u, ta, vp);
  return { s: 1 - m.s, ds: m.ds, dds: -m.dds };
}

/** Backwards-compatible trapezoid helper. */
export const trapezoid = (u: number, ta: number) => {
  const p = profile('trapezoid', u, ta);
  return { s: p.s, ds: p.ds };
};

/**
 * Shortest duration that moves `distance` within a velocity and an acceleration limit using
 * the given normalised profile.
 */
export function minimumDuration(
  distance: number,
  vMax: number,
  aMax: number,
  kind: ProfileKind,
  ta = DEFAULT_ACCEL_FRACTION,
): number {
  if (distance === 0) return 0;
  const tVel = (distance * peakVelocity(ta)) / vMax;
  const tAcc = Math.sqrt((distance * peakAcceleration(kind, ta)) / aMax);
  return Math.max(MIN_DURATION, tVel, tAcc);
}

/**
 * Synchronised joint-space move: every joint follows the same s(u), so all joints start and
 * finish together. T is the smallest value that keeps each joint within its velocity and
 * acceleration limits (both scaled by the speed override).
 */
export interface JointMotionPlan {
  from: number[];
  to: number[];
  duration: number;
  accelFraction: number;
  profile: ProfileKind;
}

export interface MotionSample {
  q: number[];
  qd: number[];
  done: boolean;
}

export function planJointMove(
  def: RobotDefinition,
  from: readonly number[],
  to: readonly number[],
  speedOverride: number,
  kind: ProfileKind = 'trapezoid',
  accelFraction = DEFAULT_ACCEL_FRACTION,
): JointMotionPlan {
  const ovr = Math.max(0.01, Math.min(1, speedOverride));
  let duration = 0;
  def.joints.forEach((j, i) => {
    const d = Math.abs(to[i] - from[i]);
    duration = Math.max(
      duration,
      minimumDuration(
        d,
        degToRad(j.maxVelDegS) * ovr,
        degToRad(j.maxAccDegS2) * ovr,
        kind,
        accelFraction,
      ),
    );
  });
  return { from: [...from], to: [...to], duration, accelFraction, profile: kind };
}

export function sampleJointMove(plan: JointMotionPlan, t: number): MotionSample {
  if (plan.duration === 0 || t >= plan.duration) {
    return { q: [...plan.to], qd: plan.to.map(() => 0), done: true };
  }
  const { s, ds } = profile(plan.profile, t / plan.duration, plan.accelFraction);
  const q = plan.from.map((f, i) => f + (plan.to[i] - f) * s);
  const qd = plan.from.map((f, i) => ((plan.to[i] - f) * ds) / plan.duration);
  return { q, qd, done: false };
}
