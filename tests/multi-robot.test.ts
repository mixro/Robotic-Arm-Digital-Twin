import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { handoverLayout, singleRobotLayout } from '../src/data/workcells/handover-cell';
import { Cell } from '../src/simulation/cell/cell';
import { cellInFrame, placementMatrix, ZoneManager } from '../src/simulation/cell/world';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { getPosition, multiply } from '../src/utils/math';
import { degArrayToRad, degToRad } from '../src/utils/units';

const B = handoverLayout.robots[1];

const autoCell = () => {
  const c = new Cell(handoverLayout, arm);
  c.broadcast({ type: 'SET_MODE', mode: 'auto' });
  c.broadcast({ type: 'SET_SPEED', value: 1 });
  return c;
};

/** Tick until the job stops, recording which robots were inside the handover zone. */
const runJob = (c: Cell, limit = 60) => {
  const overlaps: number[] = [];
  let t = 0;
  do {
    c.tick(0.001);
    t += 0.001;
    const inZone = c.robots.filter((r) => {
      const sc = r.controller.scenarioSnapshot();
      const step = sc.steps[sc.index];
      return sc.running && step?.zone && sc.status[sc.index] === 'active';
    });
    if (inZone.length > 1) overlaps.push(t);
  } while (c.jobSnapshot().running && t < limit);
  return { t, overlaps };
};

describe('cell geometry', () => {
  it("expresses the stations in Robot B's base frame", () => {
    const local = cellInFrame(handoverLayout.workcell, B);
    const stand = local.stations.find((s) => s.id === 'stand-b')!;
    // Robot B's stand sits where Stand A sits for Robot A: 400 mm ahead, 260 mm to the right.
    expect(stand.center).toEqual([400, -260]);
    expect(local.stations.find((s) => s.id === 'handover')!.center).toEqual([550, 0]);
  });

  it('places Robot B facing Robot A', () => {
    const tcpB = multiply(
      placementMatrix(B),
      forwardKinematics(arm, degArrayToRad(arm.poses.home)).tcp,
    );
    const [x, y] = getPosition(tcpB);
    expect(x).toBeCloseTo(1100 - 411.8, 0);
    expect(y).toBeCloseTo(0, 6);
  });

  it('the zone manager lets one robot in at a time', () => {
    const z = new ZoneManager();
    expect(z.acquire('t', 'A')).toBe(true);
    expect(z.acquire('t', 'A')).toBe(true);
    expect(z.acquire('t', 'B')).toBe(false);
    z.releaseAll('A');
    expect(z.acquire('t', 'B')).toBe(true);
    expect(z.owner('t')).toBe('B');
  });
});

describe('two-robot handover job', () => {
  it('needs Auto or Simulation mode', () => {
    const c = new Cell(handoverLayout, arm);
    const r = c.runJob(false);
    expect(r.ok).toBe(false);
  });

  it('passes the cube from Stand A to Stand B through the table, one robot in the zone at a time', () => {
    const c = autoCell();
    expect(c.runJob(false)).toEqual({ ok: true });
    const { overlaps } = runJob(c);
    const job = c.jobSnapshot();
    expect(job.error).toBeNull();
    expect(job.cycles).toBe(1);
    expect(overlaps).toEqual([]);
    expect(c.objectSnapshots()[0].stationId).toBe('stand-b');
    for (const r of c.robots) {
      const s = r.controller.snapshot();
      expect(s.state).toBe('ready');
      expect(s.faults).toEqual([]);
      s.q.forEach((v, i) => expect(v).toBeCloseTo(degArrayToRad(arm.poses.home)[i], 6));
    }
    // Robot B had to wait for Robot A to leave the table.
    expect(
      c.events().some((e) => /Robot B: Step 2: waiting for Handover table/.test(e.message)),
    ).toBe(true);
    expect(job.lastCycleSeconds!).toBeGreaterThan(8);
  });

  it('the next cycle brings the cube back to Stand A', () => {
    const c = autoCell();
    c.runJob(false);
    runJob(c);
    expect(c.runJob(false)).toEqual({ ok: true });
    expect(c.jobSnapshot().route).toBe('Stand B → Handover table → Stand A');
    runJob(c);
    expect(c.jobSnapshot().cycles).toBe(2);
    expect(c.objectSnapshots()[0].stationId).toBe('stand-a');
  });

  it('runs continuously until stopped', () => {
    const c = autoCell();
    c.runJob(true);
    for (let t = 0; t < 40; t += 0.001) c.tick(0.001);
    expect(c.jobSnapshot().cycles).toBeGreaterThanOrEqual(2);
    expect(c.jobSnapshot().running).toBe(true);
    c.broadcast({ type: 'STOP' });
    expect(c.jobSnapshot().running).toBe(false);
  });

  it('E-stop halts both robots; the job continues after Reset', () => {
    const c = autoCell();
    c.runJob(false);
    for (let t = 0; t < 3; t += 0.001) c.tick(0.001);
    c.broadcast({ type: 'ESTOP' });
    for (const r of c.robots) expect(r.controller.status().state).toBe('estop');
    expect(c.runJob(false).ok).toBe(false);
    c.broadcast({ type: 'RESET' });
    expect(c.runJob(false)).toEqual({ ok: true });
    runJob(c);
    expect(c.jobSnapshot().error).toBeNull();
    expect(c.objectSnapshots()[0].stationId).toBe('stand-b');
  });

  it('a fault on one robot stops the job with its reason', () => {
    const c = autoCell();
    c.runJob(false);
    for (let t = 0; t < 2; t += 0.001) c.tick(0.001);
    c.robot('A').controller.dispatch({ type: 'INJECT_FAULT', kind: 'encoder', joint: 1 });
    c.tick(0.001);
    const job = c.jobSnapshot();
    expect(job.running).toBe(false);
    expect(job.error).toMatch(/Robot A/);
  });

  it('resetting the cell puts the cube back on Stand A', () => {
    const c = autoCell();
    c.runJob(false);
    runJob(c);
    expect(c.resetParts()).toEqual({ ok: true });
    expect(c.objectSnapshots()[0].stationId).toBe('stand-a');
  });
});

describe('robot-to-robot collision', () => {
  it('stops both robots when one reaches into the other', () => {
    const c = new Cell(handoverLayout, arm);
    // Robot B stretches towards Robot A; Robot A then swings its arm forward into it.
    const b = c.robot('B').controller;
    expect(b.dispatch({ type: 'SET_JOINT', joint: 1, value: degToRad(60) }).ok).toBe(true);
    expect(b.dispatch({ type: 'SET_JOINT', joint: 2, value: degToRad(-40) }).ok).toBe(true);
    const a = c.robot('A').controller;
    a.dispatch({ type: 'JOG_START', joint: 1, direction: 1 });
    for (let t = 0; t < 6 && a.status().state !== 'fault'; t += 0.001) c.tick(0.001);
    const sa = a.snapshot();
    expect(sa.state).toBe('fault');
    expect(sa.faults[0].code).toBe('E-101');
    expect(sa.faults[0].detail).toMatch(/Robot A .* hit Robot B/);
    expect(b.status().state).toBe('fault');
  });

  it('the single-robot cell has one robot and no handover job', () => {
    const c = new Cell(singleRobotLayout, arm);
    expect(c.robots).toHaveLength(1);
    expect(c.runJob(false).ok).toBe(false);
  });
});
