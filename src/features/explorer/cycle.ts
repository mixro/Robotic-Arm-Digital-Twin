import { illustrativeArm } from '../../data/robots/illustrative-6axis';
import { planarArm, planarInverse } from '../../simulation/kinematics/planar';
import type { Vec3 } from '../../types/robot';

/** A small pick-and-place loop for the "Whole system" scene, as a function of time. */
const arm = planarArm(illustrativeArm);
/** From the wrist down to the fingertips, with the tool pointing at the floor. */
const WRIST_TO_TIP =
  illustrativeArm.joints[5].parentOffset[0] + illustrativeArm.gripper.tcpOffset[0];

export const PERIOD = 9;
export const BELT = { x: 480, top: 100, from: -430, stop: 0 };
export const PALLET = { r: 430, turn: Math.PI / 2, top: 90 };
const CUBE = 40;

/** [time, distance from the base, height of the fingertips, J1 angle] */
const KEYS: [number, number, number, number][] = [
  [0, BELT.x, 260, 0],
  [1.6, BELT.x, 260, 0],
  [2.4, BELT.x, BELT.top + CUBE / 2, 0],
  [2.9, BELT.x, BELT.top + CUBE / 2, 0],
  [3.7, BELT.x, 270, 0],
  [5.2, PALLET.r, 270, PALLET.turn],
  [6, PALLET.r, PALLET.top + CUBE / 2, PALLET.turn],
  [6.5, PALLET.r, PALLET.top + CUBE / 2, PALLET.turn],
  [7.2, PALLET.r, 270, PALLET.turn],
  [8.6, BELT.x, 260, 0],
  [PERIOD, BELT.x, 260, 0],
];
const GRIPPED = 2.7;
const RELEASED = 6.3;

const smooth = (k: number) => k * k * (3 - 2 * k);

function tipAt(t: number): [number, number, number] {
  const i = Math.max(
    1,
    KEYS.findIndex((k) => k[0] >= t),
  );
  const a = KEYS[i - 1];
  const b = KEYS[i];
  const k = smooth((t - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * k) as [number, number, number];
}

/** Joint angles and gripper opening at time t. */
export function armPose(time: number): { q: number[]; opening: number } {
  const t = time % PERIOD;
  const [r, z, turn] = tipAt(t);
  const [q2, q3] = planarInverse(arm, r, z + WRIST_TO_TIP) ?? [0, 0];
  const ramp = (from: number) => smooth(Math.max(0, Math.min(1, (t - from) / 0.25)));
  return {
    q: [turn, q2, q3, 0, Math.PI / 2 - q2 - q3, 0],
    opening: 60 - (60 - CUBE) * (ramp(GRIPPED - 0.25) - ramp(RELEASED)),
  };
}

/** Where the part is: riding the belt, in the gripper, or on the pallet. */
export function cubePosition(time: number): Vec3 {
  const t = time % PERIOD;
  if (t < GRIPPED) {
    const k = Math.min(1, t / 1.5);
    return [BELT.x, BELT.from + (BELT.stop - BELT.from) * k, BELT.top + CUBE / 2];
  }
  const [r, z, turn] = tipAt(Math.min(t, RELEASED));
  return [r * Math.cos(turn), r * Math.sin(turn), z];
}
