import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { pickPlaceCell as cell } from '../src/data/workcells/pick-place-cell';
import { reachUsage, workspaceEnvelope } from '../src/simulation/kinematics/workspace';
import { solveIK } from '../src/simulation/kinematics/ik';
import { RobotController } from '../src/simulation/motion/controller';
import { checkCollision, coverShape } from '../src/simulation/safety/collision';
import { poseFromXyzAbc } from '../src/utils/math';
import { degArrayToRad } from '../src/utils/units';

const down: [number, number, number] = [0, Math.PI / 2, 0];
const run = (c: RobotController, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.001) c.tick(0.001);
};
/** Controller with the tool pointing down at (x, y, z), placed directly. */
const at = (x: number, y: number, z: number) => {
  const c = new RobotController(arm);
  const ik = solveIK(arm, poseFromXyzAbc([x, y, z], down), degArrayToRad(arm.poses.home));
  expect(ik.ok).toBe(true);
  ik.q.forEach((v, j) =>
    expect(c.dispatch({ type: 'SET_JOINT', joint: j, value: v }).ok).toBe(true),
  );
  return c;
};

describe('collision shapes', () => {
  it('covers a capsule with overlapping spheres along its axis', () => {
    const s = coverShape({
      shape: 'capsule',
      size: [45, 45, 320],
      position: [200, 0, 0],
      axis: 'x',
    });
    expect(s[0].c[0]).toBeCloseTo(40);
    expect(s[s.length - 1].c[0]).toBeCloseTo(360);
    for (let i = 1; i < s.length; i++) expect(s[i].c[0] - s[i - 1].c[0]).toBeLessThanOrEqual(45);
  });

  it('covers a box out to its faces', () => {
    const s = coverShape({ shape: 'box', size: [130, 96, 54] });
    const maxX = Math.max(...s.map((p) => p.c[0] + p.r));
    const maxY = Math.max(...s.map((p) => p.c[1] + p.r));
    expect(maxX).toBeCloseTo(65);
    expect(maxY).toBeCloseTo(48);
  });

  it('finds no collision at the named poses', () => {
    for (const p of ['home', 'ready', 'zero'] as const)
      expect(checkCollision(arm, cell, degArrayToRad(arm.poses[p]))).toBeNull();
  });
});

describe('collision checking in the controller', () => {
  it('refuses a straight move into a stand, naming the parts', () => {
    const c = at(400, -260, 260);
    const r = c.dispatch({
      type: 'MOVE_TO_POSE',
      position: [400, -260, 60],
      orientation: down,
      motion: 'LIN',
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/Path blocked at \d+%: .*gripper would hit Stand A/i);
  });

  it('stops a jog at the stand with a collision fault, then lets the robot back out', () => {
    const c = at(400, -260, 200);
    expect(c.dispatch({ type: 'CART_JOG_START', axis: 'z', direction: -1, frame: 'base' }).ok).toBe(
      true,
    );
    run(c, 3);
    const s = c.snapshot();
    expect(s.state).toBe('fault');
    expect(s.faults[0]).toMatchObject({ code: 'E-101', kind: 'collision' });
    expect(s.faults[0].detail).toMatch(/Stand A/);
    expect(checkCollision(arm, cell, s.q)).toBeNull(); // stopped while still clear
    expect(c.dispatch({ type: 'HOME' }).ok).toBe(false);
    expect(c.dispatch({ type: 'STOP' }).ok).toBe(true);
    expect(c.snapshot().state).toBe('fault'); // Stop does not clear a fault
    expect(c.dispatch({ type: 'RESET' }).ok).toBe(true);
    expect(c.snapshot().state).toBe('ready');
    expect(c.dispatch({ type: 'JOG_CARTESIAN', axis: 'z', delta: 50, frame: 'base' }).ok).toBe(
      true,
    );
    run(c, 2);
    expect(c.snapshot().state).toBe('ready');
  });

  it('can be switched off', () => {
    const c = at(400, -260, 260);
    c.dispatch({ type: 'SET_COLLISION_CHECK', enabled: false });
    expect(
      c.dispatch({
        type: 'MOVE_TO_POSE',
        position: [400, -260, 60],
        orientation: down,
        motion: 'LIN',
      }).ok,
    ).toBe(true);
    run(c, 4);
    expect(c.snapshot().state).toBe('ready');
  });

  it('refuses slider moves into the floor', () => {
    const c = new RobotController(arm);
    let refused = false;
    for (let a = 10; a <= 140 && !refused; a += 5)
      refused = !c.dispatch({ type: 'SET_JOINT', joint: 1, value: degArrayToRad([a])[0] }).ok;
    expect(refused).toBe(true);
    expect(c.snapshot().events.some((e) => /floor|Base/.test(e.message))).toBe(true);
  });
});

describe('fault injection', () => {
  it('encoder fault stops the robot at once and latches until Reset', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'READY' });
    run(c, 0.3);
    c.dispatch({ type: 'INJECT_FAULT', kind: 'encoder', joint: 2 });
    const q = c.snapshot().q;
    run(c, 0.5);
    const s = c.snapshot();
    expect(s.state).toBe('fault');
    expect(s.q).toEqual(q);
    expect(s.faults[0]).toMatchObject({ code: 'E-210', joint: 2 });
    const r = c.dispatch({ type: 'HOME' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/E-210/);
    expect(c.dispatch({ type: 'RESET' }).ok).toBe(true);
    expect(c.snapshot().faults).toEqual([]);
    expect(c.dispatch({ type: 'HOME' }).ok).toBe(true);
  });

  it('needs a joint for per-joint faults', () => {
    const c = new RobotController(arm);
    expect(c.dispatch({ type: 'INJECT_FAULT', kind: 'encoder' }).ok).toBe(false);
  });

  it('following error waits until its joint moves', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'INJECT_FAULT', kind: 'following-error', joint: 0 });
    expect(c.snapshot().armedFaults).toHaveLength(1);
    c.dispatch({ type: 'JOG_JOINT', joint: 4, delta: 0.1 }); // J5 moves: no trigger
    run(c, 1);
    expect(c.snapshot().state).toBe('ready');
    c.dispatch({ type: 'JOG_JOINT', joint: 0, delta: 0.2 });
    run(c, 1);
    const s = c.snapshot();
    expect(s.state).toBe('fault');
    expect(s.faults[0].code).toBe('E-220');
    expect(s.activeMotion).toBeNull();
    expect(s.armedFaults).toHaveLength(0);
  });

  it('armed faults can be disarmed', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'INJECT_FAULT', kind: 'following-error', joint: 0 });
    c.dispatch({ type: 'DISARM_FAULT', id: c.snapshot().armedFaults[0].id });
    c.dispatch({ type: 'JOG_JOINT', joint: 0, delta: 0.2 });
    run(c, 1);
    expect(c.snapshot().state).toBe('ready');
  });

  it('over-temperature is a warning that derates speed until Reset', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    const duration = () => {
      c.dispatch({ type: 'READY' });
      const d = c.snapshot().activeMotion!.plan.duration;
      c.dispatch({ type: 'STOP' });
      return d;
    };
    const normal = duration();
    c.dispatch({ type: 'INJECT_FAULT', kind: 'overtemp', joint: 1 });
    const s = c.snapshot();
    expect(s.state).toBe('ready');
    expect(s.derated).toBe(true);
    expect(s.faults[0]).toMatchObject({ code: 'W-310', severity: 'warning' });
    expect(duration()).toBeGreaterThan(normal * 1.9); // accel-limited: T ~ 1/sqrt(override)
    c.dispatch({ type: 'RESET' });
    expect(c.snapshot().derated).toBe(false);
    expect(duration()).toBeCloseTo(normal, 6);
  });

  it('part slip drops the cube and stops the pick-and-place sequence', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    c.dispatch({ type: 'INJECT_FAULT', kind: 'part-slip' });
    c.dispatch({ type: 'SCENARIO_RUN' });
    for (let t = 0; t < 30 && c.snapshot().scenario.running; t += 0.001) c.tick(0.001);
    const s = c.snapshot();
    expect(s.state).toBe('fault');
    expect(s.faults[0].code).toBe('E-410');
    expect(s.payload).toBeNull();
    expect(s.objects[0].stationId).toBe('stand-a');
    expect(s.scenario.error).toMatch(/E-410/);
    expect(s.scenario.status[4]).toBe('error');
  });
});

describe('workspace envelope', () => {
  it('reaches about 725 mm with the wrist centre and is a closed outline', () => {
    const env = workspaceEnvelope(arm);
    expect(env.maxRadius).toBeGreaterThan(700);
    expect(env.maxRadius).toBeLessThan(760);
    expect(env.section.length).toBeGreaterThan(50);
  });

  it('reports how much of the reach is used', () => {
    const home = reachUsage(arm, degArrayToRad(arm.poses.home))!;
    expect(home).toBeGreaterThan(0.2);
    expect(home).toBeLessThan(0.9);
    // Arm stretched out horizontally: at the outer boundary.
    expect(reachUsage(arm, degArrayToRad([0, 90, -90, 0, 0, 0]))!).toBeGreaterThan(0.97);
  });
});
