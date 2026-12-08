import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { shallow } from 'zustand/shallow';
import { illustrativeArm } from '../data/robots/illustrative-6axis';
import { createFixedStepClock } from '../simulation/clock/fixedStepClock';
import { forwardKinematics, type ForwardKinematicsResult } from '../simulation/kinematics/fk';
import { geometricJacobian, manipulability } from '../simulation/kinematics/jacobian';
import { RobotController, type ControllerSnapshot } from '../simulation/motion/controller';
import type { CommandResult, RobotCommand } from '../simulation/motion/types';
import type { RobotDefinition } from '../types/robot';
import { recordSample } from './motionHistory';

export interface RobotStore extends ControllerSnapshot {
  definition: RobotDefinition;
  tcp: ForwardKinematicsResult;
  /** Yoshikawa manipulability at the current pose (0 at a singularity). */
  manipulability: number;
  /** The only way UI code changes the robot. */
  dispatch: (cmd: RobotCommand) => CommandResult;
  /** Called once per rendered frame with real elapsed seconds. */
  advance: (realDt: number) => void;
}

const controller = new RobotController(illustrativeArm);
const clock = createFixedStepClock(0.001);

const derive = () => {
  const snap = controller.snapshot();
  return {
    ...snap,
    tcp: forwardKinematics(illustrativeArm, snap.q),
    manipulability: manipulability(geometricJacobian(illustrativeArm, snap.q)),
  };
};

export const useRobotStore = create<RobotStore>()((set, get) => ({
  definition: illustrativeArm,
  ...derive(),
  dispatch: (cmd) => {
    const result = controller.dispatch(cmd);
    set(derive());
    return result;
  },
  advance: (realDt) => {
    const before = controller.revision;
    clock.advance(Math.min(realDt, 0.1), (dt) => controller.tick(dt));
    if (controller.revision !== before) {
      set(derive());
      const s = get();
      recordSample(s.simTime, s.q, s.qd);
    }
  },
}));

/**
 * Subscribe to fast-changing robot values at a limited rate (default 15 Hz), so panels do
 * not re-render at the simulation rate. The 3D view reads the store directly in useFrame.
 */
export function useThrottledRobot<T>(selector: (s: RobotStore) => T, hz = 15): T {
  const selectorRef = useRef(selector);
  selectorRef.current = selector;
  const [value, setValue] = useState(() => selector(useRobotStore.getState()));
  useEffect(() => {
    const id = setInterval(() => {
      const next = selectorRef.current(useRobotStore.getState());
      setValue((prev) => (shallow(prev, next) ? prev : next));
    }, 1000 / hz);
    return () => clearInterval(id);
  }, [hz]);
  return value;
}
