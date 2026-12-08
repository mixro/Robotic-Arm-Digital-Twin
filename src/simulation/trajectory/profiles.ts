import type { RobotDefinition } from '../../types/robot';
import { degToRad } from '../../utils/units';

/**
 * Synchronised trapezoidal joint-space move.
 *
 * Every joint follows the same normalised trapezoid s(u), u = t / T, so all joints start and
 * finish together. The duration T is the smallest value that keeps every joint within its
 * velocity and acceleration limits (both scaled by the speed override).
 */
export interface JointMotionPlan {
  from: number[];
  to: number[];
  /** Seconds. */
  duration: number;
  /** Fraction of the duration spent accelerating (and again decelerating). */
  accelFraction: number;
}

export interface MotionSample {
  q: number[];
  qd: number[];
  done: boolean;
}

export const DEFAULT_ACCEL_FRACTION = 0.25;
const MIN_DURATION = 0.05;

export function planJointMove(
  def: RobotDefinition,
  from: readonly number[],
  to: readonly number[],
  speedOverride: number,
  accelFraction = DEFAULT_ACCEL_FRACTION,
): JointMotionPlan {
  const ovr = Math.max(0.01, Math.min(1, speedOverride));
  const peak = 1 / (1 - accelFraction); // peak of ds/du
  let duration = 0;
  def.joints.forEach((j, i) => {
    const d = Math.abs(to[i] - from[i]);
    if (d === 0) return;
    const vMax = degToRad(j.maxVelDegS) * ovr;
    const aMax = degToRad(j.maxAccDegS2) * ovr;
    const tVel = (d * peak) / vMax;
    const tAcc = Math.sqrt((d * peak) / (accelFraction * aMax));
    duration = Math.max(duration, tVel, tAcc);
  });
  return {
    from: [...from],
    to: [...to],
    duration: duration === 0 ? 0 : Math.max(MIN_DURATION, duration),
    accelFraction,
  };
}

/** Normalised trapezoid: returns s in [0, 1] and ds/du. */
export function trapezoid(u: number, ta: number): { s: number; ds: number } {
  const peak = 1 / (1 - ta);
  if (u <= 0) return { s: 0, ds: 0 };
  if (u >= 1) return { s: 1, ds: 0 };
  if (u < ta) return { s: (peak * u * u) / (2 * ta), ds: (peak * u) / ta };
  if (u <= 1 - ta) return { s: peak * (u - ta / 2), ds: peak };
  const w = 1 - u;
  return { s: 1 - (peak * w * w) / (2 * ta), ds: (peak * w) / ta };
}

export function sampleJointMove(plan: JointMotionPlan, t: number): MotionSample {
  if (plan.duration === 0 || t >= plan.duration) {
    return { q: [...plan.to], qd: plan.to.map(() => 0), done: true };
  }
  const { s, ds } = trapezoid(t / plan.duration, plan.accelFraction);
  const q = plan.from.map((f, i) => f + (plan.to[i] - f) * s);
  const qd = plan.from.map((f, i) => ((plan.to[i] - f) * ds) / plan.duration);
  return { q, qd, done: false };
}
