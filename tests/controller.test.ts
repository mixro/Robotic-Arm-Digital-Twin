import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { RobotController } from '../src/simulation/motion/controller';
import { degArrayToRad, degToRad, radToDeg } from '../src/utils/units';

const run = (c: RobotController, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.001) c.tick(0.001);
};

describe('motion controller', () => {
  it('moves home after a joint jog, using a planned motion', () => {
    const c = new RobotController(arm);
    expect(c.dispatch({ type: 'JOG_JOINT', joint: 0, delta: degToRad(30) }).ok).toBe(true);
    expect(c.snapshot().state).toBe('moving');
    run(c, 3);
    expect(radToDeg(c.snapshot().q[0])).toBeCloseTo(30, 6);
    expect(c.snapshot().state).toBe('ready');
    c.dispatch({ type: 'HOME' });
    run(c, 3);
    c.snapshot().q.forEach((v, i) => expect(v).toBeCloseTo(degArrayToRad(arm.poses.home)[i], 6));
  });

  it('refuses targets outside joint limits and does not move', () => {
    const c = new RobotController(arm);
    const before = c.snapshot().q;
    const r = c.dispatch({ type: 'SET_JOINT', joint: 4, value: degToRad(130) });
    expect(r).toEqual({ ok: false, reason: 'Target outside J5 limit +120°.' });
    expect(c.snapshot().q).toEqual(before);
  });

  it('E-stop halts motion, latches, and needs an explicit reset', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'JOG_JOINT', joint: 0, delta: degToRad(90) });
    run(c, 0.2);
    c.dispatch({ type: 'ESTOP' });
    const frozen = c.snapshot().q[0];
    run(c, 1);
    expect(c.snapshot().q[0]).toBe(frozen);
    expect(c.snapshot().state).toBe('estop');
    expect(c.snapshot().activeMotion).toBeNull();
    expect(c.dispatch({ type: 'HOME' }).ok).toBe(false);
    expect(c.dispatch({ type: 'RESET' }).ok).toBe(true);
    expect(c.snapshot().state).toBe('ready');
    expect(c.dispatch({ type: 'HOME' }).ok).toBe(true);
  });

  it('jogging is refused in Automatic mode', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_MODE', mode: 'auto' });
    const r = c.dispatch({ type: 'JOG_JOINT', joint: 0, delta: 0.1 });
    expect(r.ok).toBe(false);
  });

  it('continuous jog stops at the joint limit', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    c.dispatch({ type: 'JOG_START', joint: 4, direction: 1 });
    run(c, 3);
    const s = c.snapshot();
    expect(radToDeg(s.q[4])).toBeCloseTo(120, 6);
    expect(s.jog).toBeNull();
    expect(s.state).toBe('ready');
  });

  it('pause freezes motion and resume continues it', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'JOG_JOINT', joint: 0, delta: degToRad(90) });
    run(c, 0.2);
    c.dispatch({ type: 'PAUSE' });
    const at = c.snapshot().q[0];
    run(c, 0.5);
    expect(c.snapshot().q[0]).toBe(at);
    c.dispatch({ type: 'RESUME' });
    run(c, 5);
    expect(radToDeg(c.snapshot().q[0])).toBeCloseTo(90, 6);
  });

  it('gripper closes and opens at its configured speed', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'GRIPPER', action: 'close' });
    run(c, 0.2);
    expect(c.snapshot().gripper.opening).toBeCloseTo(60 - 150 * 0.2, 1);
    run(c, 1);
    expect(c.snapshot().gripper.opening).toBe(0);
  });

  it('velocity readout matches the commanded motion', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    c.dispatch({ type: 'JOG_START', joint: 0, direction: 1 });
    run(c, 0.1);
    expect(radToDeg(c.snapshot().qd[0])).toBeCloseTo(360 * 0.25, 3);
  });
});
