import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../src/data/robots/illustrative-6axis';
import { forwardKinematics } from '../src/simulation/kinematics/fk';
import { displacePose, RobotController } from '../src/simulation/motion/controller';
import { getAxis, getPosition } from '../src/utils/math';
import { degToRad } from '../src/utils/units';

const run = (c: RobotController, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.001) c.tick(0.001);
};
const tcp = (c: RobotController) => forwardKinematics(arm, c.snapshot().q);

describe('Cartesian control', () => {
  it('base-frame X step moves the TCP 20 mm and keeps orientation', () => {
    const c = new RobotController(arm);
    const before = tcp(c);
    expect(c.dispatch({ type: 'JOG_CARTESIAN', axis: 'x', delta: 20, frame: 'base' }).ok).toBe(
      true,
    );
    run(c, 2);
    const after = tcp(c);
    expect(after.position[0] - before.position[0]).toBeCloseTo(20, 1);
    expect(after.position[1]).toBeCloseTo(before.position[1], 1);
    expect(after.position[2]).toBeCloseTo(before.position[2], 1);
    after.orientation.forEach((v, i) => expect(v).toBeCloseTo(before.orientation[i], 3));
  });

  it('tool-frame X step moves along the tool axis (straight down at home)', () => {
    const c = new RobotController(arm);
    const before = tcp(c).position;
    c.dispatch({ type: 'JOG_CARTESIAN', axis: 'x', delta: 30, frame: 'tool' });
    run(c, 2);
    const after = tcp(c).position;
    expect(after[2] - before[2]).toBeCloseTo(-30, 1);
    expect(after[0]).toBeCloseTo(before[0], 1);
  });

  it('base-frame rotation turns the tool about the TCP', () => {
    const pose = tcp(new RobotController(arm)).tcp;
    const turned = displacePose(pose, 'rz', degToRad(90), 'base');
    getPosition(turned).forEach((v, i) => expect(v).toBeCloseTo(getPosition(pose)[i], 9));
    const y = getAxis(turned, 1);
    expect(y[0]).toBeCloseTo(-1, 9);
  });

  it('refuses a step out of the workspace and does not move', () => {
    const c = new RobotController(arm);
    const before = c.snapshot().q;
    const r = c.dispatch({ type: 'JOG_CARTESIAN', axis: 'x', delta: 600, frame: 'base' });
    expect(r.ok).toBe(false);
    expect(c.snapshot().lastIk?.ok).toBe(false);
    expect(c.snapshot().q).toEqual(before);
  });

  it('move to pose reaches the typed target', () => {
    const c = new RobotController(arm);
    const r = c.dispatch({
      type: 'MOVE_TO_POSE',
      position: [450, 150, 250],
      orientation: [0, Math.PI / 2, 0],
    });
    expect(r.ok).toBe(true);
    run(c, 4);
    const p = tcp(c).position;
    expect(p[0]).toBeCloseTo(450, 1);
    expect(p[1]).toBeCloseTo(150, 1);
    expect(p[2]).toBeCloseTo(250, 1);
  });

  it('continuous jog follows a straight line and stops at the workspace boundary', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'SET_SPEED', value: 1 });
    const start = tcp(c).position;
    expect(c.dispatch({ type: 'CART_JOG_START', axis: 'z', direction: 1, frame: 'base' }).ok).toBe(
      true,
    );
    run(c, 1);
    const mid = tcp(c).position;
    expect(mid[2] - start[2]).toBeCloseTo(100, 0);
    expect(mid[0]).toBeCloseTo(start[0], 1);
    run(c, 10);
    const s = c.snapshot();
    expect(s.cartJog).toBeNull();
    expect(s.state).toBe('ready');
    expect(s.events[0].message).toMatch(/Cartesian jog stopped/);
  });

  it('Cartesian jog is refused during E-stop', () => {
    const c = new RobotController(arm);
    c.dispatch({ type: 'ESTOP' });
    expect(c.dispatch({ type: 'CART_JOG_START', axis: 'x', direction: 1, frame: 'base' }).ok).toBe(
      false,
    );
  });
});
