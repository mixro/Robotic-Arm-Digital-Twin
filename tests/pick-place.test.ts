import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { pickPlaceCell as cell } from '../src/data/workcells/pick-place-cell';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { solveIK } from '../src/simulation/kinematics/ik';
import { RobotController } from '../src/simulation/motion/controller';
import { restingPose, supportUnder } from '../src/simulation/workcell/objects';
import { getPosition, invertRigid, multiply, norm, poseFromXyzAbc, sub } from '../src/utils/math';
import { degArrayToRad } from '../src/utils/units';

const run = (c: RobotController, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.001) {
    c.tick(0.001);
    each?.();
  }
};
/** Run until the sequence stops (completes, fails or reaches the end of a step). */
const runSequence = (c: RobotController, limit = 60) => {
  let t = 0;
  do {
    c.tick(0.001);
    t += 0.001;
  } while (c.snapshot().scenario.running && t < limit);
  return t;
};
const cube = (c: RobotController) => c.snapshot().objects[0];
const cubeAt = (c: RobotController) => getPosition(cube(c).pose);

describe('workcell geometry', () => {
  it('finds the stand top under a stand and the floor elsewhere', () => {
    expect(supportUnder(cell, 400, -260)).toMatchObject({ z: 120 });
    expect(supportUnder(cell, 400, -260).station?.id).toBe('stand-a');
    expect(supportUnder(cell, 0, 600)).toEqual({ z: 0, station: null, onPart: false });
  });

  it('inverts rigid transforms', () => {
    const m = poseFromXyzAbc([10, -20, 30], [0.3, -0.7, 1.1]);
    const i = multiply(m, invertRigid(m));
    i.forEach((v, k) =>
      expect(v).toBeCloseTo([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1][k], 9),
    );
  });

  it('starts with the cube resting on stand A', () => {
    const c = new RobotController(arm);
    expect(cube(c).stationId).toBe('stand-a');
    expect(cubeAt(c)).toEqual([400, -260, 140]);
    expect(c.snapshot().payload).toBeNull();
  });
});

describe('gripping and releasing', () => {
  /** Put the TCP on the cube centre, tool down, by direct joint setting. */
  const atCube = () => {
    const c = new RobotController(arm);
    const ik = solveIK(
      arm,
      poseFromXyzAbc([400, -260, 140], [0, Math.PI / 2, 0]),
      degArrayToRad(arm.poses.home),
    );
    expect(ik.ok).toBe(true);
    ik.q.forEach((v, j) => c.dispatch({ type: 'SET_JOINT', joint: j, value: v }));
    return c;
  };

  it('closes onto the cube, stops at its width and attaches it', () => {
    const c = atCube();
    c.dispatch({ type: 'GRIPPER', action: 'close' });
    run(c, 0.5);
    const s = c.snapshot();
    expect(s.gripper.opening).toBe(40);
    expect(s.payload).toEqual({ name: 'Cube', massKg: 0.2 });
    expect(s.objects[0].held).toBe(true);
  });

  it('carries the held cube with the TCP', () => {
    const c = atCube();
    c.dispatch({ type: 'GRIPPER', action: 'close' });
    run(c, 0.5);
    c.dispatch({ type: 'JOG_CARTESIAN', axis: 'z', delta: 80, frame: 'base' });
    run(c, 3);
    const tcp = forwardKinematics(arm, c.snapshot().q).position;
    expect(norm(sub(cubeAt(c), tcp))).toBeLessThan(0.2); // grasp offset is the IK residual
    expect(cubeAt(c)[2]).toBeCloseTo(220, 1);
  });

  it('drops a released cube onto the surface below', () => {
    const c = atCube();
    c.dispatch({ type: 'GRIPPER', action: 'close' });
    run(c, 0.5);
    c.dispatch({ type: 'JOG_CARTESIAN', axis: 'z', delta: 80, frame: 'base' });
    run(c, 3);
    c.dispatch({ type: 'GRIPPER', action: 'open' });
    expect(cubeAt(c)[2]).toBeCloseTo(140, 6);
    expect(cube(c).stationId).toBe('stand-a');
    expect(c.snapshot().events.some((e) => /dropped 80 mm onto Stand A/.test(e.message))).toBe(
      true,
    );
  });

  it('closes fully when there is nothing between the fingers', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'GRIPPER', action: 'close' });
    run(c, 0.6);
    expect(c.snapshot().gripper.opening).toBe(0);
    expect(c.snapshot().payload).toBeNull();
  });
});

describe('pick-and-place sequence', () => {
  it('plans ten steps from stand A to stand B', () => {
    const s = new RobotController(arm).snapshot().scenario;
    expect(s.route).toBe('Stand A → Stand B');
    expect(s.steps.map((x) => x.id)).toEqual([
      'init',
      'above-pick',
      'approach',
      'grip',
      'lift',
      'transfer',
      'lower',
      'release',
      'retract',
      'home',
    ]);
  });

  it('needs Auto or Simulation mode to run', () => {
    const c = new RobotController(arm);
    expect(c.dispatch({ type: 'SCENARIO_RUN' }).ok).toBe(false);
  });

  it('moves the cube to stand B in one automatic cycle and returns home', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    expect(c.dispatch({ type: 'SCENARIO_RUN' })).toEqual({ ok: true });
    let heldMax = 0;
    let t = 0;
    while (c.snapshot().scenario.running && t < 60) {
      c.tick(0.001);
      t += 0.001;
      if (c.snapshot().payload) heldMax = Math.max(heldMax, 1);
    }
    const s = c.snapshot();
    expect(s.scenario.error).toBeNull();
    expect(s.scenario.cycles).toBe(1);
    expect(heldMax).toBe(1);
    expect(s.payload).toBeNull();
    expect(s.objects[0].stationId).toBe('stand-b');
    expect(norm(sub(getPosition(s.objects[0].pose), [400, 260, 140]))).toBeLessThan(0.5);
    s.q.forEach((v, i) => expect(v).toBeCloseTo(degArrayToRad(arm.poses.home)[i], 6));
    expect(s.scenario.lastCycle!.seconds).toBeGreaterThan(2);
    expect(s.scenario.lastCycle!.pathLengthMm).toBeGreaterThan(900);
    expect(s.scenario.status.every((x) => x === 'done')).toBe(true);
    // The next cycle goes back the other way.
    c.dispatch({ type: 'SCENARIO_RUN' });
    expect(c.snapshot().scenario.route).toBe('Stand B → Stand A');
  });

  it('runs a second cycle back to stand A', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'simulation' });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    c.dispatch({ type: 'SCENARIO_RUN' });
    runSequence(c);
    c.dispatch({ type: 'SCENARIO_RUN' });
    runSequence(c);
    expect(c.snapshot().scenario.cycles).toBe(2);
    expect(cube(c).stationId).toBe('stand-a');
  });

  it('steps one step at a time in Teach mode', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'teach' });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    for (let i = 0; i < 4; i++) {
      expect(c.dispatch({ type: 'SCENARIO_STEP' })).toEqual({ ok: true });
      runSequence(c);
      expect(c.snapshot().scenario.index).toBe(i + 1);
    }
    const s = c.snapshot().scenario;
    expect(s.status.slice(0, 5)).toEqual(['done', 'done', 'done', 'done', 'pending']);
    expect(c.snapshot().payload?.name).toBe('Cube');
  });

  it('fails the grip step if the part is missing, with a reason', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'teach' });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    for (let i = 0; i < 3; i++) {
      c.dispatch({ type: 'SCENARIO_STEP' });
      runSequence(c);
    }
    // Someone takes the cube away: simulate by moving the TCP off the part before gripping.
    c.dispatch({ type: 'JOG_CARTESIAN', axis: 'y', delta: 60, frame: 'base' });
    run(c, 2);
    c.dispatch({ type: 'SCENARIO_STEP' });
    runSequence(c);
    const s = c.snapshot().scenario;
    expect(s.status[3]).toBe('error');
    expect(s.error).toMatch(/no part was gripped/);
  });

  it('E-stop halts the sequence; Run resumes from the interrupted step after reset', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    c.dispatch({ type: 'SCENARIO_RUN' });
    let t = 0;
    while (c.snapshot().scenario.index < 4 && t < 30) {
      c.tick(0.001);
      t += 0.001;
    }
    run(c, 0.2); // part way through the lift
    c.dispatch({ type: 'ESTOP' });
    const halted = c.snapshot();
    expect(halted.scenario.running).toBe(false);
    expect(halted.scenario.status[4]).toBe('pending');
    expect(halted.payload?.name).toBe('Cube'); // still held, not dropped
    expect(c.dispatch({ type: 'SCENARIO_RUN' }).ok).toBe(false);
    c.dispatch({ type: 'RESET' });
    expect(c.dispatch({ type: 'SCENARIO_RUN' })).toEqual({ ok: true });
    runSequence(c);
    expect(cube(c).stationId).toBe('stand-b');
  });

  it('refuses manual moves and mode changes while the sequence runs', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    c.dispatch({ type: 'SCENARIO_RUN' });
    run(c, 0.1);
    expect(c.dispatch({ type: 'GRIPPER', action: 'close' }).ok).toBe(false);
    expect(c.dispatch({ type: 'HOME' }).ok).toBe(false);
    expect(c.dispatch({ type: 'RUN_PROGRAM' }).ok).toBe(false);
    expect(c.dispatch({ type: 'SET_MODE', mode: 'manual' }).ok).toBe(false);
  });

  it('workcell reset puts the cube back and rewinds the sequence', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    c.dispatch({ type: 'SCENARIO_RUN' });
    runSequence(c);
    expect(cube(c).stationId).toBe('stand-b');
    expect(c.dispatch({ type: 'WORKCELL_RESET' })).toEqual({ ok: true });
    expect(cube(c).stationId).toBe('stand-a');
    expect(c.snapshot().scenario.route).toBe('Stand A → Stand B');
  });

  it('a cube released on the floor blocks the next cycle with a clear reason', () => {
    const c = new RobotController(arm);
    // Grip the cube, carry it off the stand and drop it.
    const ik = solveIK(
      arm,
      poseFromXyzAbc([400, -260, 140], [0, Math.PI / 2, 0]),
      degArrayToRad(arm.poses.home),
    );
    ik.q.forEach((v, j) => c.dispatch({ type: 'SET_JOINT', joint: j, value: v }));
    c.dispatch({ type: 'GRIPPER', action: 'close' });
    run(c, 0.5);
    c.dispatch({ type: 'JOG_CARTESIAN', axis: 'x', delta: -150, frame: 'base' });
    run(c, 3);
    c.dispatch({ type: 'GRIPPER', action: 'open' });
    run(c, 0.5);
    expect(cube(c).stationId).toBeNull();
    expect(cubeAt(c)[2]).toBeCloseTo(20, 6);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    const r = c.dispatch({ type: 'SCENARIO_RUN' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/not on a stand/);
  });

  it('keeps restingPose upright for any yaw', () => {
    const p = restingPose(cell, cell.objects[0], 400, 260, 0.4);
    expect(getPosition(p)).toEqual([400, 260, 140]);
    expect(p[10]).toBeCloseTo(1, 12);
  });
});
