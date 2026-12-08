/**
 * Rolling record of joint motion for the graphs: positions, velocities and accelerations over
 * the last HISTORY_SECONDS of simulated time. Kept outside React state: the graphs redraw from it
 * on their own timer, so recording never re-renders the panels.
 */
export const HISTORY_SECONDS = 10;

export interface MotionSample {
  /** Simulation time, s. */
  t: number;
  /** rad */
  q: number[];
  /** rad/s */
  qd: number[];
  /** rad/s² */
  qdd: number[];
}

const samples: MotionSample[] = [];

export function recordSample(t: number, q: number[], qd: number[]): void {
  const last = samples[samples.length - 1];
  if (last && t <= last.t) return;
  const dt = last ? t - last.t : 0;
  const qdd = last && dt > 0 ? qd.map((v, i) => (v - last.qd[i]) / dt) : qd.map(() => 0);
  samples.push({ t, q: [...q], qd: [...qd], qdd });
  while (samples.length && samples[0].t < t - HISTORY_SECONDS - 0.5) samples.shift();
}

export const motionHistory = (): readonly MotionSample[] => samples;

/** Forget the record, e.g. when another robot is selected. */
export function clearHistory(): void {
  samples.length = 0;
}
