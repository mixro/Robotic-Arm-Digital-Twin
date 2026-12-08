import type { RobotDefinition, Vec3 } from '../../types/robot';
import { getPosition, norm, sub, withPosition, type Mat4 } from '../../utils/math';
import {
  matrixFromQuat,
  quatAngle,
  quatFromMatrix,
  slerp,
  type Quat,
} from '../../utils/quaternion';
import { degToRad } from '../../utils/units';
import { forwardKinematics } from '../kinematics/fk';
import { solveIK } from '../kinematics/ik';
import {
  DEFAULT_ACCEL_FRACTION,
  minimumDuration,
  peakVelocity,
  profile,
  type ProfileKind,
} from './profiles';

/** Cartesian limits for linear moves at 100% override (demonstration values). */
export const LINEAR_LIMITS = {
  speedMmS: 250,
  accelMmS2: 1000,
  angularSpeedDegS: 90,
  angularAccelDegS2: 360,
};
/** Number of points checked along a path before it is accepted. */
export const PATH_CHECK_SAMPLES = 60;

/**
 * Straight-line TCP move: position interpolated linearly, orientation by slerp, both driven by
 * the same normalised profile. Executed by solving IK at every simulation step.
 */
export interface LinearMotionPlan {
  startPose: Mat4;
  endPose: Mat4;
  startQuat: Quat;
  endQuat: Quat;
  startPos: Vec3;
  endPos: Vec3;
  lengthMm: number;
  angleRad: number;
  duration: number;
  accelFraction: number;
  profile: ProfileKind;
  /** Joint solution at each check point; used as IK seeds while executing. */
  checkpoints: number[][];
}

export type LinearPlanResult = { ok: true; plan: LinearMotionPlan } | { ok: false; reason: string };

export function linearPoseAt(plan: LinearMotionPlan, s: number): Mat4 {
  const p = plan.startPos.map((v, i) => v + (plan.endPos[i] - v) * s) as Vec3;
  return withPosition(matrixFromQuat(slerp(plan.startQuat, plan.endQuat, s)), p);
}

export function sampleLinearMove(
  plan: LinearMotionPlan,
  t: number,
): { pose: Mat4; s: number; done: boolean } {
  if (plan.duration === 0 || t >= plan.duration) return { pose: plan.endPose, s: 1, done: true };
  const { s } = profile(plan.profile, t / plan.duration, plan.accelFraction);
  return { pose: linearPoseAt(plan, s), s, done: false };
}

/**
 * Plan a linear move from the current joint state to `target`. The path is checked at
 * PATH_CHECK_SAMPLES points: every point must have an IK solution, and the duration is
 * stretched so no joint exceeds its velocity limit (which happens near singularities).
 */
export function planLinearMove(
  def: RobotDefinition,
  startQ: readonly number[],
  target: Mat4,
  speedOverride: number,
  kind: ProfileKind = 'trapezoid',
  accelFraction = DEFAULT_ACCEL_FRACTION,
): LinearPlanResult {
  const ovr = Math.max(0.01, Math.min(1, speedOverride));
  const startPose = forwardKinematics(def, startQ).tcp;
  const startQuat = quatFromMatrix(startPose);
  const endQuat = quatFromMatrix(target);
  const startPos = getPosition(startPose);
  const endPos = getPosition(target);
  const lengthMm = norm(sub(endPos, startPos));
  const angleRad = quatAngle(startQuat, endQuat);

  let duration = Math.max(
    minimumDuration(
      lengthMm,
      LINEAR_LIMITS.speedMmS * ovr,
      LINEAR_LIMITS.accelMmS2 * ovr,
      kind,
      accelFraction,
    ),
    minimumDuration(
      angleRad,
      degToRad(LINEAR_LIMITS.angularSpeedDegS) * ovr,
      degToRad(LINEAR_LIMITS.angularAccelDegS2) * ovr,
      kind,
      accelFraction,
    ),
  );

  const plan: LinearMotionPlan = {
    startPose,
    endPose: target,
    startQuat,
    endQuat,
    startPos,
    endPos,
    lengthMm,
    angleRad,
    duration,
    accelFraction,
    profile: kind,
    checkpoints: [[...startQ]],
  };
  if (duration === 0) return { ok: true, plan };

  // Walk the path; s is spaced evenly, so the joint change per sample bounds joint speed.
  let q = [...startQ];
  const n = PATH_CHECK_SAMPLES;
  const vp = peakVelocity(accelFraction);
  for (let k = 1; k <= n; k++) {
    const pose = linearPoseAt(plan, k / n);
    const ik = solveIK(def, pose, q, { maxIterations: 60 });
    if (!ik.ok) {
      return {
        ok: false,
        reason: `Straight path is blocked at ${Math.round((k / n) * 100)}%: ${ik.message}`,
      };
    }
    def.joints.forEach((j, i) => {
      const dqPerS = Math.abs(ik.q[i] - q[i]) * n; // rad per unit of s
      duration = Math.max(duration, (dqPerS * vp) / (degToRad(j.maxVelDegS) * ovr));
    });
    q = ik.q;
    plan.checkpoints.push(q);
  }
  plan.duration = duration;
  return { ok: true, plan };
}
