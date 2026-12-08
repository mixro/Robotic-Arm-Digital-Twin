import type { RobotDefinition } from '../../types/robot';
import { clamp, degToRad, radToDeg } from '../../utils/units';

export interface LimitViolation {
  joint: number;
  jointId: string;
  valueDeg: number;
  limitDeg: number;
  side: 'min' | 'max';
}

const EPS = 1e-9;

/** Returns every joint outside its range. `q` in radians. */
export function checkJointLimits(def: RobotDefinition, q: readonly number[]): LimitViolation[] {
  const out: LimitViolation[] = [];
  def.joints.forEach((j, i) => {
    const deg = radToDeg(q[i]);
    if (deg < j.minDeg - EPS)
      out.push({ joint: i, jointId: j.id, valueDeg: deg, limitDeg: j.minDeg, side: 'min' });
    else if (deg > j.maxDeg + EPS)
      out.push({ joint: i, jointId: j.id, valueDeg: deg, limitDeg: j.maxDeg, side: 'max' });
  });
  return out;
}

export const isWithinLimits = (def: RobotDefinition, q: readonly number[]): boolean =>
  checkJointLimits(def, q).length === 0;

export function clampJoint(def: RobotDefinition, joint: number, value: number): number {
  const j = def.joints[joint];
  return clamp(value, degToRad(j.minDeg), degToRad(j.maxDeg));
}

/** 0 at zero, 1 at the limit on the side the joint is on. */
export function limitUsage(def: RobotDefinition, joint: number, value: number): number {
  const j = def.joints[joint];
  const deg = radToDeg(value);
  if (deg >= 0) return j.maxDeg > 0 ? deg / j.maxDeg : 0;
  return j.minDeg < 0 ? deg / j.minDeg : 0;
}

export function describeViolation(v: LimitViolation): string {
  const limit = v.side === 'max' ? `+${v.limitDeg}` : `${v.limitDeg}`;
  return `${v.jointId} limit ${limit}°`;
}
