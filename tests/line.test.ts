import { describe, expect, it } from 'vitest';
import { PROGRAM_LIBRARY } from '../src/data/programs/library';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { CELL_LAYOUTS } from '../src/data/workcells/handover-cell';
import { conveyorLineLayout, sortingLayout } from '../src/data/workcells/line-cells';
import { Cell } from '../src/simulation/cell/cell';
import { RobotController } from '../src/simulation/motion/controller';
import { getPosition } from '../src/utils/math';

const autoCell = (layout = sortingLayout) => {
  const c = new Cell(layout, arm);
  c.broadcast({ type: 'SET_MODE', mode: 'auto' });
  c.broadcast({ type: 'SET_SPEED', value: 1 });
  return c;
};

const run = (c: Cell, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.001) c.tick(0.001);
};

describe('conveyor line', () => {
  it('lists cells by number of arms', () => {
    const counts = CELL_LAYOUTS.map((l) => l.robots.length);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(new Set(CELL_LAYOUTS.map((l) => l.id)).size).toBe(CELL_LAYOUTS.length);
  });

  it('needs Auto or Simulation mode to start', () => {
    const c = new Cell(sortingLayout, arm);
    expect(c.runJob(true).ok).toBe(false);
  });

  it('feeds parts that ride the belt and queue at the end stop', () => {
    const c = new Cell(sortingLayout, arm);
    c.broadcast({ type: 'SET_MODE', mode: 'auto' });
    expect(c.runJob(true).ok).toBe(true);
    run(c, 0.01);
    expect(c.world.objects.length).toBe(1);
    const y0 = getPosition(c.world.objects[0].pose)[1];
    run(c, 1);
    const y1 = getPosition(c.world.objects[0].pose)[1];
    expect(y1 - y0).toBeCloseTo(160, -1);
  });

  it('sorts good parts onto the pallet and rejects into the bin', () => {
    const c = autoCell();
    expect(c.runJob(true).ok).toBe(true);
    run(c, 45);
    const s = c.lineSnapshot()!;
    expect(s.error).toBeNull();
    expect(s.running).toBe(true);
    expect(s.good).toBeGreaterThanOrEqual(4);
    expect(s.rejected).toBeGreaterThanOrEqual(1);
    // Parts on the pallet stand on it (or on the layer below), none on the floor.
    for (const o of c.world.objects) {
      if (o.heldBy) continue;
      expect(getPosition(o.pose)[2]).toBeGreaterThan(50);
    }
    const reds = c.world.objects.filter((o) => o.def.kind === 'reject' && !o.heldBy);
    for (const o of reds) {
      const [x, y] = getPosition(o.pose);
      const onBin = Math.abs(x - 130) < 75 && Math.abs(y + 420) < 75;
      const onBelt = Math.abs(x - 450) < 60;
      expect(onBin || onBelt).toBe(true);
    }
  }, 30000);

  it('stops the belt and the feeder on Stop, and clears parts on reset', () => {
    const c = autoCell();
    c.runJob(true);
    run(c, 3);
    c.broadcast({ type: 'STOP' });
    expect(c.lineSnapshot()!.running).toBe(false);
    const before = c.world.objects.map((o) => getPosition(o.pose)[1]);
    run(c, 1);
    expect(c.world.objects.map((o) => getPosition(o.pose)[1])).toEqual(before);
    expect(c.resetParts().ok).toBe(true);
    expect(c.world.objects.length).toBe(0);
    expect(c.lineSnapshot()!.fed).toBe(0);
  });

  it('runs three robots: sort, inspect at the gate, palletize', () => {
    const c = autoCell(conveyorLineLayout);
    expect(c.runJob(true).ok).toBe(true);
    run(c, 50);
    const s = c.lineSnapshot()!;
    expect(s.error).toBeNull();
    expect(s.inspected).toBeGreaterThanOrEqual(2);
    expect(s.good).toBeGreaterThanOrEqual(1);
    // Nothing reaches Robot B without passing the gate.
    for (const o of c.world.objects) {
      const [x, y] = getPosition(o.pose);
      if (!o.heldBy && Math.abs(y - 250) < 60 && x > 380 + 570 + 1) expect(o.inspected).toBe(true);
    }
  }, 60000);

  it('stops the line on an E-stop', () => {
    const c = autoCell();
    c.runJob(true);
    run(c, 2);
    c.broadcast({ type: 'ESTOP' });
    const s = c.lineSnapshot()!;
    expect(s.running).toBe(false);
    expect(s.error).toMatch(/E-stop/);
  });
});

describe('program library', () => {
  it.each(PROGRAM_LIBRARY.map((p) => [p.id]))('%s: every point is reachable', (id) => {
    const ctl = new RobotController(arm);
    expect(ctl.dispatch({ type: 'PROGRAM_LOAD', programId: id }).ok).toBe(true);
    const lib = PROGRAM_LIBRARY.find((p) => p.id === id)!;
    const s = ctl.snapshot();
    expect(s.waypoints.length).toBe(lib.points.length);
    expect(s.program.instructions.length).toBe(lib.program.length);
    expect(s.program.name).toBe(lib.name);
  });

  it('runs the weld seam program to the end', () => {
    const ctl = new RobotController(arm);
    ctl.dispatch({ type: 'PROGRAM_LOAD', programId: 'weld-seam' });
    ctl.dispatch({ type: 'SET_MODE', mode: 'auto' });
    ctl.dispatch({ type: 'SET_SPEED', value: 1 });
    expect(ctl.dispatch({ type: 'RUN_PROGRAM' }).ok).toBe(true);
    for (let t = 0; t < 40 && (t < 0.01 || ctl.snapshot().program.running); t += 0.001)
      ctl.tick(0.001);
    const s = ctl.snapshot();
    expect(s.program.running).toBe(false);
    expect(s.program.lastCycle).not.toBeNull();
    expect(s.faults).toEqual([]);
  });
});
