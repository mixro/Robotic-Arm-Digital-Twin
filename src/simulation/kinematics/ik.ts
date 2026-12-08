import type { RobotDefinition, Vec3 } from '../../types/robot';
import { cross, getAxis, getPosition, norm, solveLinear, sub, type Mat4 } from '../../utils/math';
import { degToRad, radToDeg } from '../../utils/units';
import { forwardKinematics } from './fk';
import { geometricJacobian, manipulability } from './jacobian';
import { clampJoint } from './limits';

export type IkFailure = 'unreachable' | 'joint-limits' | 'no-convergence';

export interface IkResult {
  ok: boolean;
  q: number[];
  reason?: IkFailure;
  message: string;
  iterations: number;
  positionErrorMm: number;
  orientationErrorDeg: number;
  manipulability: number;
  nearSingular: boolean;
}

export interface IkOptions {
  maxIterations?: number;
  positionToleranceMm?: number;
  orientationToleranceDeg?: number;
  /** Largest change of any joint per iteration, radians. */
  maxStep?: number;
  /** Extra seeds tried when the first one fails. */
  extraSeeds?: number[][];
}

/** Manipulability below this is reported as "near a singularity". */
export const SINGULARITY_THRESHOLD = 0.004;
const BASE_DAMPING = 0.01;

/** 6-vector pose error target - current: position in metres, orientation in radians. */
export function poseError(current: Mat4, target: Mat4): number[] {
  const p = sub(getPosition(target), getPosition(current)).map((v) => v / 1000);
  let o: Vec3 = [0, 0, 0];
  for (const c of [0, 1, 2] as const) {
    const x = cross(getAxis(current, c), getAxis(target, c));
    o = [o[0] + x[0] / 2, o[1] + x[1] / 2, o[2] + x[2] / 2];
  }
  return [...p, ...o];
}

/**
 * Wrist-centre reachability: the wrist centre must be within the stretched length of the
 * upper arm and forearm from the J2 axis. Cheap check used to explain failures.
 */
export function isWristReachable(def: RobotDefinition, target: Mat4): boolean {
  const [j1, j2, j3, j4, j5, j6] = def.joints;
  const toolLen = j6.parentOffset[0] + def.gripper.tcpOffset[0];
  const p = getPosition(target);
  const a = getAxis(target, 0);
  const w: Vec3 = [p[0] - a[0] * toolLen, p[1] - a[1] * toolLen, p[2] - a[2] * toolLen];
  const shoulderX = j1.parentOffset[0] + j2.parentOffset[0];
  const shoulderZ = j1.parentOffset[2] + j2.parentOffset[2];
  const r = Math.hypot(w[0], w[1]) - shoulderX;
  const h = w[2] - shoulderZ;
  const upper = Math.hypot(...j3.parentOffset);
  const fore = Math.hypot(j5.parentOffset[0], j4.parentOffset[2]);
  const d = Math.hypot(r, h);
  return d <= upper + fore + 1e-6 && d >= Math.abs(upper - fore) - 1e-6;
}

function solveFromSeed(
  def: RobotDefinition,
  target: Mat4,
  seed: readonly number[],
  o: Required<IkOptions>,
) {
  let q = [...seed];
  const posTol = o.positionToleranceMm / 1000;
  const oriTol = degToRad(o.orientationToleranceDeg);
  let e = poseError(forwardKinematics(def, q).tcp, target);
  let it = 0;
  for (; it < o.maxIterations; it++) {
    if (norm(e.slice(0, 3)) < posTol && norm(e.slice(3)) < oriTol) break;
    const J = geometricJacobian(def, q);
    const w = manipulability(J);
    // Damping grows near singularities to keep steps bounded.
    const lambda =
      BASE_DAMPING + (w < SINGULARITY_THRESHOLD ? 0.05 * (1 - w / SINGULARITY_THRESHOLD) : 0);
    // dq = J^T (J J^T + lambda^2 I)^-1 e
    const A = J.map((ri, i) =>
      J.map((rj, j) => ri.reduce((s, v, k) => s + v * rj[k], 0) + (i === j ? lambda * lambda : 0)),
    );
    const y = solveLinear(A, e) ?? e.map(() => 0);
    let dq = q.map((_, c) => J.reduce((s, row, r) => s + row[c] * y[r], 0));
    const biggest = Math.max(...dq.map(Math.abs));
    if (biggest > o.maxStep) dq = dq.map((v) => (v * o.maxStep) / biggest);
    q = q.map((v, i) => clampJoint(def, i, v + dq[i]));
    e = poseError(forwardKinematics(def, q).tcp, target);
  }
  return { q, e, iterations: it };
}

/**
 * Numerical inverse kinematics (damped least squares on the geometric Jacobian), seeded from
 * the current configuration so the arm stays on its current branch (elbow up, wrist flip).
 * Every iterate is clamped to the joint limits, so a returned solution is always valid.
 * A failure says why: outside the workspace, blocked by joint limits, or no convergence.
 */
export function solveIK(
  def: RobotDefinition,
  target: Mat4,
  seed: readonly number[],
  options: IkOptions = {},
): IkResult {
  const o: Required<IkOptions> = {
    maxIterations: 150,
    positionToleranceMm: 0.1,
    orientationToleranceDeg: 0.05,
    maxStep: degToRad(8),
    extraSeeds: [],
    ...options,
  };
  const reachable = isWristReachable(def, target);
  let best: ReturnType<typeof solveFromSeed> | null = null;
  let bestErr = Infinity;
  for (const s of [seed, ...o.extraSeeds]) {
    const r = solveFromSeed(def, target, s, o);
    const err = norm(r.e.slice(0, 3)) * 1000 + radToDeg(norm(r.e.slice(3)));
    if (err < bestErr) {
      best = r;
      bestErr = err;
    }
    if (
      norm(r.e.slice(0, 3)) * 1000 < o.positionToleranceMm &&
      radToDeg(norm(r.e.slice(3))) < o.orientationToleranceDeg
    )
      break;
  }
  const r = best!;
  const positionErrorMm = norm(r.e.slice(0, 3)) * 1000;
  const orientationErrorDeg = radToDeg(norm(r.e.slice(3)));
  const w = manipulability(geometricJacobian(def, r.q));
  const ok =
    positionErrorMm < o.positionToleranceMm && orientationErrorDeg < o.orientationToleranceDeg;
  const atLimit = def.joints.some(
    (j, i) =>
      Math.abs(radToDeg(r.q[i]) - j.minDeg) < 1e-6 || Math.abs(radToDeg(r.q[i]) - j.maxDeg) < 1e-6,
  );
  let reason: IkFailure | undefined;
  let message = `Solved in ${r.iterations} iterations.`;
  if (!ok) {
    reason = !reachable ? 'unreachable' : atLimit ? 'joint-limits' : 'no-convergence';
    message =
      reason === 'unreachable'
        ? 'Target is outside the reachable workspace.'
        : reason === 'joint-limits'
          ? 'Target needs a joint beyond its limit.'
          : 'No solution found near the current pose (possible singularity).';
  }
  return {
    ok,
    q: ok ? r.q : [...seed],
    reason,
    message,
    iterations: r.iterations,
    positionErrorMm,
    orientationErrorDeg,
    manipulability: w,
    nearSingular: w < SINGULARITY_THRESHOLD,
  };
}
