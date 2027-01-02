import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { shallow } from 'zustand/shallow';
import { CELL_LAYOUTS, handoverLayout } from '../data/workcells/handover-cell';
import { illustrativeArm } from '../data/robots/illustrative-6axis';
import { Cell, isCellWide, type HandoverJobSnapshot } from '../simulation/cell/cell';
import type { ScriptSnapshot } from '../simulation/script/runner';
import type { LineSnapshot } from '../simulation/cell/line';
import { createFixedStepClock } from '../simulation/clock/fixedStepClock';
import { forwardKinematics, type ForwardKinematicsResult } from '../simulation/kinematics/fk';
import { geometricJacobian, manipulability } from '../simulation/kinematics/jacobian';
import type { ControllerSnapshot, ScenarioSnapshot } from '../simulation/motion/controller';
import type {
  CommandResult,
  ControllerState,
  OperatingMode,
  RobotCommand,
} from '../simulation/motion/types';
import type { WorkObjectSnapshot } from '../simulation/workcell/objects';
import type { RobotDefinition } from '../types/robot';
import type { ToolEffect } from '../simulation/workcell/pickPlace';
import type { CellLayout, ToolKind, WorkcellDefinition } from '../types/workcell';
import type { Mat4 } from '../utils/math';
import { clearHistory, recordSample } from './motionHistory';

/** What the 3D view and the cell panels need from every robot, not only the selected one. */
export interface RobotSummary {
  id: string;
  name: string;
  /** World pose of the robot base. */
  base: Mat4;
  q: number[];
  gripperOpening: number;
  state: ControllerState;
  mode: OperatingMode;
  scenario: ScenarioSnapshot;
  tool: ToolKind;
  /** What the tool is doing right now (sparks, spray ...). */
  effect: ToolEffect | null;
}

/**
 * The selected robot's controller snapshot (so every panel works unchanged for any robot), plus
 * the cell: all robots, the parts in world coordinates and the cell-level job.
 */
export interface RobotStore extends ControllerSnapshot {
  definition: RobotDefinition;
  tcp: ForwardKinematicsResult;
  /** Yoshikawa manipulability at the current pose (0 at a singularity). */
  manipulability: number;
  layout: CellLayout;
  layouts: CellLayout[];
  /** Stations and parts in world coordinates. */
  cellDef: WorkcellDefinition;
  robots: RobotSummary[];
  activeRobot: string;
  cellObjects: WorkObjectSnapshot[];
  job: HandoverJobSnapshot | null;
  /** Conveyor line state (line cells only). */
  line: LineSnapshot | null;
  /** The loaded instructions (the cell's activity or the user's) and how far they are. */
  script: ScriptSnapshot;
  /** Text of the loaded instructions. */
  scriptSource: string;
  /** The only way UI code changes the robots. Cell-wide commands go to every robot. */
  dispatch: (cmd: RobotCommand) => CommandResult;
  runJob: (continuous: boolean) => CommandResult;
  /**
   * Run the user's instructions from a clean cell, or continue the same text after a Stop.
   * Switches to Simulation mode if the robots are in Manual or Teach.
   */
  runText: (
    source: string,
    title: string,
    how: { continuous?: boolean; single?: boolean },
  ) => CommandResult;
  selectRobot: (id: string) => void;
  /** Switch to another cell layout (robots must be stopped). */
  loadLayout: (id: string) => CommandResult;
  /** Build a cell anew, whatever it was doing: robots at home, no faults, parts in place. */
  freshLayout: (id: string) => CommandResult;
  /** Simulated seconds per real second: 1, or more to get through a long run sooner. */
  timeScale: number;
  setTimeScale: (scale: number) => void;
  /** Called once per rendered frame with real elapsed seconds. */
  advance: (realDt: number) => void;
}

// Open on the two-robot cell; the other cells are in the Cell menu of the top bar.
let cell = new Cell(handoverLayout, illustrativeArm);
let active = cell.robots[0].id;
const clock = createFixedStepClock(0.001);

/** Running instructions needs an automatic mode: go to Simulation from Manual or Teach. */
const ensureAutomatic = (): CommandResult => {
  const { mode } = cell.robots[0].controller.status();
  if (mode === 'auto' || mode === 'simulation') return { ok: true };
  return cell.broadcast({ type: 'SET_MODE', mode: 'simulation' });
};

const derive = () => {
  const ctrl = cell.robot(active).controller;
  const snap = ctrl.snapshot();
  const robots: RobotSummary[] = cell.robots.map((r) => {
    const s = r.id === active ? snap : r.controller.snapshot();
    return {
      id: r.id,
      name: r.name,
      base: r.controller.base,
      q: s.q,
      gripperOpening: s.gripper.opening,
      state: s.state,
      mode: s.mode,
      scenario: s.scenario,
      tool: r.controller.tool,
      effect: r.controller.effect,
    };
  });
  return {
    ...snap,
    events: cell.events(),
    tcp: forwardKinematics(illustrativeArm, snap.q),
    manipulability: manipulability(geometricJacobian(illustrativeArm, snap.q)),
    layout: cell.layout,
    cellDef: cell.world.cell,
    robots,
    activeRobot: active,
    cellObjects: cell.objectSnapshots(),
    job: cell.layout.job === 'handover' ? cell.jobSnapshot() : null,
    line: cell.lineSnapshot(),
    script: cell.scriptSnapshot(),
    scriptSource: cell.script.loadedSource,
  };
};

export const useRobotStore = create<RobotStore>()((set, get) => ({
  definition: illustrativeArm,
  layouts: CELL_LAYOUTS,
  timeScale: 1,
  setTimeScale: (timeScale) => set({ timeScale }),
  ...derive(),
  dispatch: (cmd) => {
    const result =
      cmd.type === 'WORKCELL_RESET'
        ? cell.resetParts()
        : isCellWide(cmd)
          ? cell.broadcast(cmd)
          : cell.robot(active).controller.dispatch(cmd);
    set(derive());
    return result;
  },
  runText: (source, title, { continuous = false, single = false }) => {
    const result = ((): CommandResult => {
      const s = cell.scriptSnapshot();
      const same = s.custom && cell.script.loadedSource === source && !s.error;
      if (same && s.running) return cell.runScript(continuous, single);
      if (cell.busy) return { ok: false, reason: 'Stop the running job first.' };
      const ready = ensureAutomatic();
      if (!ready.ok) return ready;
      if (!(same && s.interrupted)) {
        const reset = cell.resetParts();
        if (!reset.ok) return reset;
        const compiled = cell.loadScript(source, title, true);
        const bad = compiled.messages.find((m) => m.level === 'error');
        if (bad) return { ok: false, reason: `Line ${bad.line}: ${bad.message}` };
      }
      return cell.runScript(continuous, single);
    })();
    set(derive());
    return result;
  },
  runJob: (continuous) => {
    const result = ((): CommandResult => {
      if (cell.layout.job !== 'script') return cell.runJob(continuous);
      if (cell.busy) return { ok: false, reason: 'Stop the running job first.' };
      const ready = ensureAutomatic();
      if (!ready.ok) return ready;
      const s = cell.scriptSnapshot();
      if (s.custom || s.error) {
        const reset = cell.resetParts();
        if (!reset.ok) return reset;
        cell.loadScript(cell.layout.script ?? '', cell.layout.name, false);
      }
      return cell.runJob(continuous);
    })();
    set(derive());
    return result;
  },
  selectRobot: (id) => {
    if (id === active || !cell.robots.some((r) => r.id === id)) return;
    active = id;
    clearHistory();
    set(derive());
  },
  loadLayout: (id) => {
    if (id === cell.layout.id) return { ok: true };
    const layout = CELL_LAYOUTS.find((l) => l.id === id);
    if (!layout) return { ok: false, reason: 'Unknown cell layout.' };
    const busy = cell.robots.some((r) => {
      const s = r.controller.status();
      return s.state === 'moving' || s.state === 'paused';
    });
    if (busy || cell.busy)
      return { ok: false, reason: 'Stop the robots before changing the cell.' };
    return get().freshLayout(id);
  },
  freshLayout: (id) => {
    const layout = CELL_LAYOUTS.find((l) => l.id === id);
    if (!layout) return { ok: false, reason: 'Unknown cell layout.' };
    const mode = cell.robots[0].controller.status().mode;
    cell = new Cell(layout, illustrativeArm);
    // Keep the operating mode the operator had chosen.
    cell.broadcast({ type: 'SET_MODE', mode });
    // Activities are choreographed for full speed; the slider still slows them down.
    if (layout.job === 'script') cell.broadcast({ type: 'SET_SPEED', value: 1 });
    active = cell.robots[0].id;
    clearHistory();
    set(derive());
    return { ok: true };
  },
  advance: (realDt) => {
    const before = cell.revision;
    for (let i = 0; i < get().timeScale; i++)
      clock.advance(Math.min(realDt, 0.1), (dt) => cell.tick(dt));
    if (cell.revision !== before) {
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
