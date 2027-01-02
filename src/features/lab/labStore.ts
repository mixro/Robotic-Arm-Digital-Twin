import { create } from 'zustand';
import { useRobotStore } from '../../store/robotStore';
import { degArrayToRad } from '../../utils/units';
import { experiment, type Experiment, type LabAction, type Row } from './experiments';
import { LabTracker } from './tracker';

const KEY = 'rdt.lab';

function readCompleted(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface LabStore {
  /** Experiment set up in the live cell, or null. */
  running: string | null;
  /** Counts the starts, so the controls begin afresh each time. */
  run: number;
  /** First step that is not done yet. */
  step: number;
  rows: Row[];
  /** Chosen option of the question. */
  answer: number | null;
  /** Experiments finished on this device. */
  completed: string[];
  /** Load the cell, move to the start pose and begin watching. */
  start: (e: Experiment) => string | null;
  act: (a: LabAction) => string | null;
  /** Check a number the student wrote down for the current step. */
  predict: (value: number) => boolean;
  choose: (option: number) => void;
  /** Stop watching, e.g. when the student leaves the lab. */
  leave: () => void;
}

let tracker = new LabTracker();
let recorded: Row[] = [];
let unsubscribe: (() => void) | null = null;

export const useLabStore = create<LabStore>()((set, get) => {
  /** Tick off every step that is done; steps count in order. */
  const check = () => {
    const e = experiment(get().running);
    if (!e || !tracker.ready) return;
    const s = useRobotStore.getState();
    const old = get();
    let rows = old.rows;
    const fresh = e.table?.from ? e.table.from(tracker) : recorded;
    if (fresh.length !== rows.length) rows = [...fresh];
    let step = old.step;
    for (; step < e.steps.length; step++) {
      const st = e.steps[step];
      if ('predict' in st || !st.done({ s, seen: tracker, rows })) break;
    }
    if (rows !== old.rows || step !== old.step) set({ rows, step });
    finish();
  };

  const finish = () => {
    const { running, step, answer, completed } = get();
    const e = experiment(running);
    if (!e || step < e.steps.length || answer === null || !e.question.options[answer].right) return;
    if (completed.includes(e.id)) return;
    const next = [...completed, e.id];
    set({ completed: next });
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Not remembered without storage.
    }
  };

  return {
    running: null,
    run: 0,
    step: 0,
    rows: [],
    answer: null,
    completed: readCompleted(),

    start: (e) => {
      get().leave();
      const robot = useRobotStore.getState();
      const loaded = robot.freshLayout(e.layout);
      if (!loaded.ok) return loaded.reason;
      robot.dispatch({ type: 'SET_MODE', mode: e.mode });
      robot.dispatch({ type: 'SET_PROFILE', profile: 'scurve' });
      if (e.start) {
        robot.dispatch({ type: 'SET_SPEED', value: 0.6 });
        const r = robot.dispatch({
          type: 'MOVE_J',
          target: degArrayToRad(e.start),
          label: 'start pose',
        });
        if (!r.ok) return r.reason;
      }
      robot.dispatch({ type: 'SET_SPEED', value: e.speed });
      tracker = new LabTracker();
      recorded = [];
      set({ running: e.id, run: get().run + 1, step: 0, rows: [], answer: null });
      unsubscribe = useRobotStore.subscribe((s, prev) => {
        // Another cell was chosen: this experiment no longer fits.
        if (s.layout.id !== e.layout) return get().leave();
        tracker.update(s, prev);
        check();
      });
      return null;
    },

    act: (a) => {
      const before = useRobotStore.getState();
      const r = a.run(before);
      if (a.record) {
        recorded = [...recorded, a.record(before, r)];
        check();
      }
      return r.ok ? null : r.reason;
    },

    predict: (value) => {
      const st = experiment(get().running)?.steps[get().step];
      if (!st || !('predict' in st)) return false;
      if (Math.abs(value - st.predict.answer) > st.predict.tolerance) return false;
      set({ step: get().step + 1 });
      check();
      return true;
    },

    choose: (answer) => {
      set({ answer });
      finish();
    },

    leave: () => {
      unsubscribe?.();
      unsubscribe = null;
      useRobotStore.getState().setTimeScale(1);
      if (get().running) set({ running: null });
    },
  };
});
