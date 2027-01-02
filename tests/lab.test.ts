import { afterEach, describe, expect, it } from 'vitest';
import { DEPARTMENTS } from '../src/features/explorer/departments';
import { EXPERIMENTS, experiment } from '../src/features/lab/experiments';
import { useLabStore } from '../src/features/lab/labStore';
import type { RobotCommand } from '../src/simulation/motion/types';
import { useRobotStore } from '../src/store/robotStore';
import { degArrayToRad, degToRad } from '../src/utils/units';

const robot = () => useRobotStore.getState();
const lab = () => useLabStore.getState();

/** Let the simulation run until a condition holds; fails when it never does. */
function until(cond: () => boolean, seconds = 60) {
  for (let t = 0; t < seconds; t += 0.05) {
    robot().advance(0.05);
    if (cond()) return;
  }
  throw new Error(`Nothing after ${seconds} s (${robot().state}, step ${lab().step})`);
}
const still = () => robot().state === 'ready';

/** Do something the way the student would, then wait for the arm to stop. */
function command(cmd: RobotCommand) {
  const r = robot().dispatch(cmd);
  until(still);
  return r;
}
function action(label: string) {
  const a = experiment(lab().running)!.actions!.find((x) => x.label === label)!;
  lab().act(a);
  until(still);
}
const begin = (id: string) => {
  expect(lab().start(experiment(id)!)).toBeNull();
  until(still);
  expect(lab().step).toBe(0);
};
const turn = (joint: number, deg: number) =>
  command({ type: 'JOG_JOINT', joint, delta: degToRad(deg) });
const speed = (value: number) => robot().dispatch({ type: 'SET_SPEED', value });
const pose = (x: number, y: number, z: number) =>
  command({ type: 'MOVE_TO_POSE', position: [x, y, z], orientation: [0, Math.PI / 2, 0] });

/** Every step is ticked off, and the right answer finishes the experiment. */
function finish(id: string) {
  const e = experiment(id)!;
  expect(lab().step).toBe(e.steps.length);
  lab().choose(e.question.options.findIndex((o) => !o.right));
  expect(lab().completed).not.toContain(id);
  lab().choose(e.question.options.findIndex((o) => o.right));
  expect(lab().completed).toContain(id);
}

afterEach(() => lab().leave());

describe('Lab experiments', () => {
  it('have one right answer and links that lead somewhere', () => {
    expect(new Set(EXPERIMENTS.map((e) => e.id)).size).toBe(EXPERIMENTS.length);
    for (const e of EXPERIMENTS) {
      expect(e.question.options.filter((o) => o.right).length, e.id).toBe(1);
      expect(DEPARTMENTS.map((d) => d.id)).toContain(e.department);
      expect(robot().layouts.map((l) => l.id)).toContain(e.layout);
    }
  });

  it('joints: each step needs its own joint', () => {
    begin('joints');
    turn(1, 12);
    expect(lab().step).toBe(0);
    turn(0, 30);
    expect(lab().step).toBe(2);
    turn(2, 12);
    turn(4, 15);
    const tip = robot().tcp.position;
    turn(5, 45);
    robot().tcp.position.forEach((v, i) => expect(v).toBeCloseTo(tip[i], 3));
    finish('joints');
  });

  it('forward: predictions are checked, and they match the arm', () => {
    begin('forward');
    expect(robot().tcp.position[0]).toBeCloseTo(600, 3);
    expect(robot().tcp.position[2]).toBeCloseTo(760, 3);
    expect(lab().predict(500)).toBe(false);
    for (const v of [600, 760, 600]) expect(lab().predict(v)).toBe(true);
    turn(0, 90);
    finish('forward');
  });

  it('inverse: reaches two points and is refused the third', () => {
    begin('inverse');
    expect(pose(400, 0, 300).ok).toBe(true);
    expect(pose(300, 300, 500).ok).toBe(true);
    expect(robot().q[0]).toBeCloseTo(degToRad(45), 2);
    expect(pose(1000, 0, 400).ok).toBe(false);
    finish('inverse');
  });

  it('singularity: the sideways slide is refused only with a straight wrist', () => {
    begin('singularity');
    action('Slide 50 mm sideways');
    action('J5 to 10°');
    action('Slide 50 mm sideways');
    action('J5 to 0°');
    action('Slide 50 mm sideways');
    expect(lab().rows.map((r) => r[2])).toEqual(['Moved', 'Moved', 'Refused']);
    expect(lab().rows[0][1]).toBe('100%');
    turn(4, 25);
    finish('singularity');
  });

  it('paths: PTP is longer and faster than LIN', () => {
    begin('paths');
    action('PTP to the left');
    action('LIN to the right');
    const [ptp, lin] = lab().rows;
    expect(Number(ptp[1])).toBeGreaterThan(Number(lin[1]));
    expect(Number(ptp[2])).toBeGreaterThan(50);
    expect(Number(ptp[3])).toBeLessThan(Number(lin[3]));
    finish('paths');
  });

  it('profiles: the S-curve is slower', () => {
    begin('profiles');
    action('Swing J1 by 120°');
    robot().dispatch({ type: 'SET_PROFILE', profile: 'trapezoid' });
    action('Swing J1 by 120°');
    speed(1);
    action('Swing J1 by 120°');
    const rows = lab().rows;
    expect(Number(rows[0][3])).toBeGreaterThan(Number(rows[1][3]));
    expect(Number(rows[1][3])).toBeGreaterThan(Number(rows[2][3]));
    finish('profiles');
  });

  it('cycle: twice the speed is less than twice as fast', () => {
    begin('cycle');
    for (const v of [0.25, 0.5, 1]) {
      speed(v);
      const n = lab().rows.length;
      expect(robot().dispatch({ type: 'SCENARIO_RUN' }).ok).toBe(true);
      until(() => lab().rows.length > n && still());
    }
    const t = lab().rows.map((r) => Number(r[2]));
    expect(t[2]).toBeLessThan(t[1]);
    expect(t[2]).toBeGreaterThan(t[1] / 2);
    finish('cycle');
  });

  it('safety: stop, refusal, reset, fault, recovery', () => {
    begin('safety');
    const run = () => robot().dispatch({ type: 'SCENARIO_RUN' });
    run();
    until(() => lab().step === 0 && robot().scenario.index === 3);
    robot().dispatch({ type: 'ESTOP' });
    expect(lab().step).toBe(1);
    expect(run().ok).toBe(false);
    expect(lab().step).toBe(2);
    robot().dispatch({ type: 'RESET' });
    expect(run().ok).toBe(true);
    expect(lab().step).toBe(3);
    until(() => robot().scenario.index === 5);
    robot().dispatch({ type: 'INJECT_FAULT', kind: 'encoder', joint: 1 });
    expect(robot().state).toBe('fault');
    robot().dispatch({ type: 'RESET' });
    expect(lab().step).toBe(5);
    expect(run().ok).toBe(true);
    until(() => lab().step === 6);
    finish('safety');
  });

  it('handover: one robot waits for the table', () => {
    begin('handover');
    for (const v of [0.5, 1]) {
      speed(v);
      const n = lab().rows.length;
      expect(robot().runJob(false).ok).toBe(true);
      until(() => lab().rows.length > n && robot().robots.every((r) => r.state === 'ready'));
    }
    for (const r of lab().rows) expect(Number(r[1])).toBeGreaterThan(0.3);
    finish('handover');
  });

  it('conveyor: the robot is the bottleneck', () => {
    begin('conveyor');
    robot().setTimeScale(4);
    for (const v of [0.3, 1]) {
      speed(v);
      const n = lab().rows.length;
      expect(robot().runJob(true).ok).toBe(true);
      until(() => lab().rows.length > n, 70);
      robot().dispatch({ type: 'STOP' });
      until(still);
      expect(robot().dispatch({ type: 'WORKCELL_RESET' }).ok).toBe(true);
    }
    const [slow, fast] = lab().rows;
    expect(Number(fast[2])).toBeGreaterThan(Number(slow[2]));
    expect(Number(fast[2])).toBeLessThan(12);
    expect(Number(fast[1])).toBeGreaterThan(2);
    finish('conveyor');
    lab().leave();
    expect(robot().timeScale).toBe(1);
  });

  it('ends when another cell is chosen', () => {
    begin('joints');
    robot().loadLayout('handover');
    expect(lab().running).toBeNull();
    robot().dispatch({ type: 'MOVE_J', target: degArrayToRad([0, 0, 0, 0, 0, 0]) });
    expect(lab().step).toBe(0);
  });
});
