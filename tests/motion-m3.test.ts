import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { RobotController } from '../src/simulation/motion/controller';
import {
  LINEAR_LIMITS,
  planLinearMove,
  sampleLinearMove,
} from '../src/simulation/trajectory/linear';
import { planJointMove, profile, sampleJointMove } from '../src/simulation/trajectory/profiles';
import { cross, getPosition, norm, poseFromXyzAbc, sub } from '../src/utils/math';
import { degArrayToRad, degToRad } from '../src/utils/units';

const home = degArrayToRad(arm.poses.home);
const down: [number, number, number] = [0, Math.PI / 2, 0];
const run = (c: RobotController, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.001) {
    c.tick(0.001);
    each?.();
  }
};

describe('S-curve profile', () => {
  it('has continuous acceleration (no jumps), unlike the trapezoid', () => {
    const jump = (kind: 'scurve' | 'trapezoid') => {
      let worst = 0;
      for (let u = 0.001; u < 1; u += 0.001)
        worst = Math.max(worst, Math.abs(profile(kind, u).dds - profile(kind, u - 0.001).dds));
      return worst;
    };
    expect(jump('scurve')).toBeLessThan(0.2);
    expect(jump('trapezoid')).toBeGreaterThan(1);
  });

  it('integrates consistently: ds is the derivative of s', () => {
    for (const kind of ['scurve', 'trapezoid'] as const) {
      for (let u = 0.01; u < 0.99; u += 0.07) {
        const h = 1e-6;
        const numeric = (profile(kind, u + h).s - profile(kind, u - h).s) / (2 * h);
        expect(profile(kind, u).ds).toBeCloseTo(numeric, 4);
      }
    }
  });

  it('S-curve joint moves stay within acceleration limits', () => {
    const plan = planJointMove(arm, home, degArrayToRad([120, -40, 90, 90, -60, 200]), 1, 'scurve');
    const dt = 1e-4;
    for (let t = dt; t < plan.duration - dt; t += plan.duration / 300) {
      const a = sampleJointMove(plan, t - dt).qd;
      const b = sampleJointMove(plan, t + dt).qd;
      b.forEach((v, i) =>
        expect(Math.abs(v - a[i]) / (2 * dt)).toBeLessThanOrEqual(
          degToRad(arm.joints[i].maxAccDegS2) * 1.001,
        ),
      );
    }
  });
});

describe('linear (LIN) moves', () => {
  it('plans a straight path within the Cartesian speed limit', () => {
    const target = poseFromXyzAbc([450, 150, 250], down);
    const r = planLinearMove(arm, home, target, 1, 'scurve');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { plan } = r;
    expect(plan.duration).toBeGreaterThanOrEqual(plan.lengthMm / LINEAR_LIMITS.speedMmS);
    const a = plan.startPos;
    const b = plan.endPos;
    for (let t = 0; t <= plan.duration; t += plan.duration / 50) {
      const p = getPosition(sampleLinearMove(plan, t).pose);
      // distance from the line a-b
      const d = norm(cross(sub(p, a), sub(b, a))) / norm(sub(b, a));
      expect(d).toBeLessThan(1e-6);
    }
  });

  it('executes along the straight line (TCP deviation under 0.2 mm)', () => {
    const c = new RobotController(arm, { demoProgram: false });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    const a = forwardKinematics(arm, home).position;
    const b: [number, number, number] = [450, 150, 250];
    expect(
      c.dispatch({ type: 'MOVE_TO_POSE', position: b, orientation: down, motion: 'LIN' }).ok,
    ).toBe(true);
    let worst = 0;
    run(c, 4, () => {
      const p = forwardKinematics(arm, c.snapshot().q).position;
      worst = Math.max(worst, norm(cross(sub(p, a), sub(b, a))) / norm(sub(b, a)));
    });
    expect(worst).toBeLessThan(0.2);
    const end = forwardKinematics(arm, c.snapshot().q).position;
    end.forEach((v, i) => expect(v).toBeCloseTo(b[i], 1));
  });

  it('never drives a joint faster than its limit, even when the path passes near a singularity', () => {
    const c = new RobotController(arm, { demoProgram: false });
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    // Straight line passing close above the base: J1 must swing quickly.
    c.dispatch({ type: 'MOVE_TO_POSE', position: [300, -200, 350], orientation: down });
    run(c, 4);
    const r = c.dispatch({
      type: 'MOVE_TO_POSE',
      position: [-60, 260, 350],
      orientation: [Math.PI / 2, Math.PI / 2, 0],
      motion: 'LIN',
    });
    if (!r.ok) return; // refusing is also acceptable behaviour
    let last = c.snapshot().q;
    run(c, 20, () => {
      const q = c.snapshot().q;
      q.forEach((v, i) =>
        expect(Math.abs(v - last[i]) / 0.001).toBeLessThanOrEqual(
          degToRad(arm.joints[i].maxVelDegS) * 1.05,
        ),
      );
      last = q;
    });
  });

  it('refuses a straight path that leaves the workspace', () => {
    const c = new RobotController(arm, { demoProgram: false });
    const r = c.dispatch({
      type: 'MOVE_TO_POSE',
      position: [1000, 0, 300],
      orientation: down,
      motion: 'LIN',
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/Straight path is blocked/);
  });
});

describe('teach and program execution', () => {
  it('loads the demo program', () => {
    const s = new RobotController(arm).snapshot();
    expect(s.program.instructions).toHaveLength(7);
    expect(s.waypoints.map((w) => w.name)).toEqual(['Home', 'P1', 'P2', 'P3', 'P4']);
  });

  it('refuses to run outside Auto or Simulation', () => {
    const c = new RobotController(arm);
    expect(c.dispatch({ type: 'RUN_PROGRAM' }).ok).toBe(false);
  });

  it('runs the whole cycle in Auto, traces the rectangle and returns home', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    expect(c.dispatch({ type: 'RUN_PROGRAM' }).ok).toBe(true);
    let corners = 0;
    run(c, 30, () => {
      const p = forwardKinematics(arm, c.snapshot().q).position;
      if (Math.abs(p[2] - 300) < 0.5 && Math.abs(Math.abs(p[1]) - 150) < 0.5) corners++;
    });
    const s = c.snapshot();
    expect(s.program.running).toBe(false);
    expect(s.program.lastCycle).not.toBeNull();
    // Rectangle 300 x 100 plus approach and return
    expect(s.program.lastCycle!.pathLengthMm).toBeGreaterThan(800);
    expect(corners).toBeGreaterThan(0);
    s.q.forEach((v, i) => expect(v).toBeCloseTo(home[i], 6));
  });

  it('Step executes one instruction and stops', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'teach' });
    c.dispatch({ type: 'PROGRAM_SELECT', index: 1 });
    expect(c.dispatch({ type: 'STEP_PROGRAM' }).ok).toBe(true);
    run(c, 8);
    const s = c.snapshot();
    expect(s.program.running).toBe(false);
    expect(s.program.index).toBe(2);
    const p1 = s.waypoints.find((w) => w.name === 'P1')!;
    s.q.forEach((v, i) => expect(v).toBeCloseTo(p1.q[i], 6));
  });

  it('E-stop aborts the program', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    c.dispatch({ type: 'RUN_PROGRAM' });
    run(c, 0.5);
    c.dispatch({ type: 'ESTOP' });
    expect(c.snapshot().program.running).toBe(false);
    expect(c.snapshot().activeMotion).toBeNull();
  });

  it('teaches, touches up, reorders, changes motion type and deletes points', () => {
    const c = new RobotController(arm, { demoProgram: false });
    expect(c.dispatch({ type: 'TEACH_SAVE' }).ok).toBe(false); // needs Teach mode
    c.dispatch({ type: 'SET_MODE', mode: 'teach' });
    c.dispatch({ type: 'TEACH_SAVE' });
    c.dispatch({ type: 'JOG_JOINT', joint: 0, delta: degToRad(30) });
    run(c, 2);
    c.dispatch({ type: 'TEACH_SAVE' });
    let s = c.snapshot();
    expect(s.waypoints.map((w) => w.name)).toEqual(['P1', 'P2']);
    const [i1, i2] = s.program.instructions;
    c.dispatch({ type: 'PROGRAM_SET_MOTION', instructionId: i2.id, motion: 'LIN' });
    c.dispatch({ type: 'PROGRAM_MOVE', instructionId: i2.id, offset: -1 });
    s = c.snapshot();
    expect(s.program.instructions.map((i) => i.id)).toEqual([i2.id, i1.id]);
    expect(s.program.instructions[0].motion).toBe('LIN');
    c.dispatch({ type: 'TEACH_TOUCHUP', instructionId: i1.id });
    expect(c.snapshot().waypoints.find((w) => w.id === i1.waypointId)!.q[0]).toBeCloseTo(
      degToRad(30),
      6,
    );
    c.dispatch({ type: 'PROGRAM_DELETE', instructionId: i2.id });
    s = c.snapshot();
    expect(s.program.instructions).toHaveLength(1);
    expect(s.waypoints).toHaveLength(1);
  });
});

describe('smooth tracking', () => {
  it('a slow linear move changes the joints on every 1 ms step (no skipped steps)', () => {
    const c = new RobotController(arm, { demoProgram: false });
    c.dispatch({ type: 'SET_SPEED', value: 0.1 });
    c.dispatch({ type: 'MOVE_TO_POSE', position: [450, 0, 300], orientation: down, motion: 'LIN' });
    for (let k = 0; k < 300; k++) c.tick(0.001); // into the cruise phase
    let still = 0;
    for (let k = 0; k < 200; k++) {
      c.tick(0.001);
      if (c.snapshot().qd.every((v) => v === 0)) still++;
    }
    expect(still).toBe(0);
  });
});
