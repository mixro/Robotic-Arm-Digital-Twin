/**
 * Fixed-step simulation clock. The engine always advances in `step`-second increments,
 * independent of the display frame rate, so results do not depend on the monitor.
 */
export function createFixedStepClock(step = 0.001, maxStepsPerAdvance = 100) {
  let accumulator = 0;
  return {
    step,
    /** Feed real elapsed seconds; calls `onStep(step)` zero or more times. */
    advance(realDt: number, onStep: (dt: number) => void): number {
      accumulator += Math.max(0, realDt);
      let n = 0;
      while (accumulator >= step && n < maxStepsPerAdvance) {
        onStep(step);
        accumulator -= step;
        n++;
      }
      if (n === maxStepsPerAdvance) accumulator = 0; // drop time after a long stall (tab hidden)
      return n;
    },
    reset() {
      accumulator = 0;
    },
  };
}
