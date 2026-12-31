import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { handoverLayout, singleRobotLayout } from '../src/data/workcells/handover-cell';
import { sortingLayout } from '../src/data/workcells/line-cells';
import { Cell } from '../src/simulation/cell/cell';
import { compileScript } from '../src/simulation/script/language';
import type { CellLayout } from '../src/types/workcell';
import { getPosition } from '../src/utils/math';

const errors = (text: string, layout: CellLayout = handoverLayout) =>
  compileScript(text, layout)
    .messages.filter((m) => m.level === 'error')
    .map((m) => `${m.line}: ${m.message}`);

const cellWith = (text: string, layout: CellLayout = singleRobotLayout) => {
  const c = new Cell(layout, arm);
  c.broadcast({ type: 'SET_MODE', mode: 'auto' });
  c.broadcast({ type: 'SET_SPEED', value: 1 });
  expect(c.loadScript(text, 'Test', true).messages).toEqual([]);
  return c;
};

const runToEnd = (c: Cell, limit = 60) => {
  for (let t = 0; t < limit && c.script.isRunning; t += 0.001) c.tick(0.001);
  return c.scriptSnapshot();
};

const at = (c: Cell, id: string) =>
  getPosition(c.world.objects.find((o) => o.def.id === id)!.pose).map((v) => Math.round(v));

describe('instruction language', () => {
  it('groups instructions by robot and keeps line numbers', () => {
    const r = compileScript(
      '# comment\nrobot a\n  pick cube  # grab it\n  PLACE "Handover table"\n  SIGNAL ready\n\nRobot B:\n  WAIT ready\n  HOME',
      handoverLayout,
    );
    expect(r.messages).toEqual([]);
    expect(r.programs.map((p) => [p.id, p.instructions.map((i) => i.line)])).toEqual([
      ['A', [3, 4, 5]],
      ['B', [8, 9]],
    ]);
    expect(r.programs[0].instructions[1]).toMatchObject({
      op: 'place',
      target: { kind: 'station', id: 'handover' },
    });
  });

  it('gives instructions without a ROBOT line to the first robot', () => {
    expect(compileScript('HOME', handoverLayout).programs[0].id).toBe('A');
  });

  it('explains mistakes with the line number', () => {
    expect(errors('ROBOT A\nPIK cube')).toEqual([
      '2: Unknown instruction "PIK". Did you mean PICK?',
    ]);
    expect(errors('PICK cub')[0]).toMatch(/1: There is no part.*Did you mean cube\?/);
    expect(errors('ROBOT Z\nHOME')[0]).toMatch(/no robot "Z".*A, B/);
    expect(errors('MOVE 1 2')[0]).toMatch(/X Y Z/);
    expect(errors('REPEAT 3\nHOME')[0]).toMatch(/no END/);
    expect(errors('HOME\nEND')[0]).toMatch(/END without/);
    expect(errors('PAINT cube pink')[0]).toMatch(/colour/);
    expect(errors('INDEX')[0]).toMatch(/LINE section/);
    expect(errors('')).toHaveLength(1);
  });

  it('warns about a signal that nobody gives', () => {
    const r = compileScript('WAIT redy\nROBOT B\nSIGNAL ready', handoverLayout);
    expect(r.ok).toBe(true);
    expect(r.messages[0]).toMatchObject({ line: 1, level: 'warning' });
  });
});

describe('script runner', () => {
  it('picks and places, and loops', () => {
    const c = cellWith('REPEAT 2\nPICK cube\nPLACE stand-b\nPICK cube\nPLACE stand-a\nEND\nHOME');
    expect(c.runScript(false).ok).toBe(true);
    const s = runToEnd(c);
    expect(s.error).toBeNull();
    expect(s.cycles).toBe(1);
    expect(s.programs[0]).toMatchObject({ status: 'done', done: 9 });
    expect(at(c, 'cube')).toEqual([400, -260, 140]);
  });

  it('runs robots side by side with signals through a shared station', () => {
    const c = cellWith(
      'ROBOT A\nPICK cube\nPLACE handover\nSIGNAL there\nROBOT B\nWAIT there\nPICK cube\nPLACE stand-b\nHOME',
      handoverLayout,
    );
    c.runScript(false);
    const s = runToEnd(c);
    expect(s.error).toBeNull();
    expect(at(c, 'cube')).toEqual([700, 260, 140]);
    expect(c.world.zones.snapshot()).toEqual({});
  });

  it('moves to coordinates, offsets and joint angles', () => {
    const c = cellWith('MOVE 400 100 400\nSHIFT 0 50 -50\nWAIT 0.5\nJOINT 1 45');
    c.runScript(false);
    const s = runToEnd(c);
    expect(s.error).toBeNull();
    const q = c.robots[0].controller.joints;
    expect((q[0] * 180) / Math.PI).toBeCloseTo(45, 5);
  });

  it('stops with the line and the reason when an instruction cannot be done', () => {
    const c = cellWith('HOME\nMOVE 2000 0 300');
    c.runScript(false);
    const s = runToEnd(c);
    expect(s.error).toMatchObject({ line: 2 });
    expect(s.error!.message).toMatch(/reach|workspace/i);
    const d = cellWith('PLACE stand-b');
    d.runScript(false);
    expect(runToEnd(d).error!.message).toMatch(/not holding/);
  });

  it('reports a deadlock instead of waiting forever', () => {
    const c = new Cell(handoverLayout, arm);
    c.broadcast({ type: 'SET_MODE', mode: 'auto' });
    c.loadScript('ROBOT A\nWAIT x\nSIGNAL y\nROBOT B\nWAIT y\nSIGNAL x', 'T', true);
    c.runScript(false);
    expect(runToEnd(c).error!.message).toMatch(/waits for x/);
  });

  it('continues after Stop, pauses, and steps one instruction at a time', () => {
    const c = cellWith('PICK cube\nPLACE stand-b\nHOME');
    c.runScript(false);
    for (let i = 0; i < 1500; i++) c.tick(0.001);
    c.broadcast({ type: 'STOP' });
    expect(c.scriptSnapshot().interrupted).toBe(true);
    for (let i = 0; i < 100; i++) c.tick(0.001);
    expect(c.runScript(false).ok).toBe(true);
    for (let i = 0; i < 300; i++) c.tick(0.001);
    expect(c.broadcast({ type: 'PAUSE' }).ok).toBe(true);
    const before = c.robots[0].controller.joints;
    for (let i = 0; i < 300; i++) c.tick(0.001);
    expect(c.robots[0].controller.joints).toEqual(before);
    c.broadcast({ type: 'RESUME' });
    expect(runToEnd(c).error).toBeNull();
    expect(at(c, 'cube')).toEqual([400, 260, 140]);

    expect(c.resetParts().ok).toBe(true);
    c.runScript(false, true);
    for (let i = 0; i < 6000; i++) c.tick(0.001);
    expect(c.scriptSnapshot().programs[0]).toMatchObject({ status: 'held', done: 1 });
    c.runScript(false, true);
    for (let i = 0; i < 6000; i++) c.tick(0.001);
    expect(c.scriptSnapshot().programs[0]).toMatchObject({ status: 'held', done: 2 });
  });

  it('needs Auto mode, and does not mix with another job', () => {
    const c = new Cell(sortingLayout, arm);
    c.loadScript('HOME', 'T', true);
    expect(c.runScript(false).ok).toBe(false);
    c.broadcast({ type: 'SET_MODE', mode: 'auto' });
    c.runJob(true);
    expect(c.runScript(false).ok).toBe(false);
  });

  it('halts on E-stop', () => {
    const c = cellWith('PICK cube');
    c.runScript(false);
    for (let i = 0; i < 200; i++) c.tick(0.001);
    c.broadcast({ type: 'ESTOP' });
    expect(c.scriptSnapshot().running).toBe(false);
    expect(c.robots[0].controller.status().state).toBe('estop');
  });
});
