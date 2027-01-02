import type { RobotDefinition } from '../../types/robot';

/**
 * The arm seen from the side with J1, J4, J5 and J6 at rest: two links turning in one plane.
 * This is the textbook case where forward and inverse kinematics fit on one line each, used on
 * the Learn page. x is forward and z is up, in mm from the robot base; angles in radians.
 */
export interface PlanarArm {
  shoulder: [number, number];
  upper: number;
  fore: number;
  /** Angle between the forearm's drawn direction and the straight line elbow to wrist. */
  foreOffset: number;
}

export function planarArm(def: RobotDefinition): PlanarArm {
  const o = def.joints.map((j) => j.parentOffset);
  return {
    shoulder: [o[1][0], o[1][2]],
    upper: o[2][2],
    fore: Math.hypot(o[4][0], o[3][2]),
    foreOffset: Math.atan2(o[3][2], o[4][0]),
  };
}

/** Joint angles to elbow and wrist position. */
export function planarForward(arm: PlanarArm, q2: number, q3: number) {
  const elbow: [number, number] = [
    arm.shoulder[0] + arm.upper * Math.sin(q2),
    arm.shoulder[1] + arm.upper * Math.cos(q2),
  ];
  const a = q2 + q3 - arm.foreOffset;
  const wrist: [number, number] = [
    elbow[0] + arm.fore * Math.cos(a),
    elbow[1] - arm.fore * Math.sin(a),
  ];
  return { elbow, wrist };
}

/**
 * Wrist position to joint angles with the law of cosines, elbow up. Null when the point is out
 * of reach.
 */
export function planarInverse(arm: PlanarArm, x: number, z: number): [number, number] | null {
  const dx = x - arm.shoulder[0];
  const dz = z - arm.shoulder[1];
  const d = Math.hypot(dx, dz);
  if (d > arm.upper + arm.fore || d < Math.abs(arm.upper - arm.fore) || d === 0) return null;
  const clampCos = (c: number) => Math.acos(Math.max(-1, Math.min(1, c)));
  // Inside angles of the triangle shoulder, elbow, wrist.
  const atShoulder = clampCos((arm.upper ** 2 + d ** 2 - arm.fore ** 2) / (2 * arm.upper * d));
  const atElbow = clampCos((arm.upper ** 2 + arm.fore ** 2 - d ** 2) / (2 * arm.upper * arm.fore));
  const q2 = Math.atan2(dx, dz) - atShoulder;
  const q3 = Math.PI / 2 - atElbow + arm.foreOffset;
  return [q2, q3];
}
