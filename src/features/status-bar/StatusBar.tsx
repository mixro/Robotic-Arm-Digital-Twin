import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { useUiStore } from '../../store/uiStore';
import { APP_VERSION } from '../../version';
import { CellMenu } from './CellMenu';
import { MoreIcon } from '../navigation/icons';
import type { ControllerState, OperatingMode } from '../../simulation/motion/types';

const MODES: { id: OperatingMode; label: string }[] = [
  { id: 'manual', label: 'Manual' },
  { id: 'teach', label: 'Teach' },
  { id: 'auto', label: 'Auto' },
  { id: 'simulation', label: 'Simulation' },
];

export const STATE_LABEL: Record<ControllerState, string> = {
  ready: 'Ready',
  moving: 'Moving',
  paused: 'Paused',
  estop: 'E-stop',
  fault: 'Fault',
};

/** Manual / Teach / Auto / Simulation switch (top bar, and the side menu on phones). */
export function ModeSwitch() {
  const mode = useRobotStore((s) => s.mode);
  const command = useCommand();
  return (
    <div className="seg" role="group" aria-label="Operating mode">
      {MODES.map((m) => (
        <button
          key={m.id}
          className={mode === m.id ? 'on' : ''}
          aria-pressed={mode === m.id}
          onClick={() => command({ type: 'SET_MODE', mode: m.id })}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

/** Picks which robot the panels show; only shown in cells with more than one arm. */
export function RobotSwitch() {
  const robots = useThrottledRobot(
    (s) => s.robots.map((r) => ({ id: r.id, name: r.name, state: r.state })),
    8,
  );
  const active = useRobotStore((s) => s.activeRobot);
  const selectRobot = useRobotStore((s) => s.selectRobot);
  if (robots.length < 2) return null;
  return (
    <div
      className={`seg robot-seg${robots.length > 3 ? ' many' : ''}`}
      role="group"
      aria-label="Selected robot"
    >
      {robots.map((r) => (
        <button
          key={r.id}
          className={active === r.id ? 'on' : ''}
          aria-pressed={active === r.id}
          title={`${r.name}: ${STATE_LABEL[r.state]}. Panels show the selected robot.`}
          onClick={() => selectRobot(r.id)}
        >
          <i className={r.state} />
          {robots.length > 3 ? r.id : r.name}
        </button>
      ))}
    </div>
  );
}

/** Clears E-stop and faults; returns the handler so the side menu can offer it too. */
export function useReset() {
  const command = useCommand();
  const showToast = useUiStore((s) => s.showToast);
  return () => {
    if (command({ type: 'RESET' }).ok) showToast('Reset done. Robot ready.', 'ok');
  };
}

export function StatusBar() {
  const def = useRobotStore((s) => s.definition);
  const state = useRobotStore((s) => s.state);
  const simTime = useThrottledRobot((s) => s.simTime, 10);
  const command = useCommand();
  const showToast = useUiStore((s) => s.showToast);
  const reset = useReset();
  const menuOpen = useUiStore((s) => s.menuOpen);
  const setMenuOpen = useUiStore((s) => s.setMenuOpen);
  // Reading pages have no running cell, so they get the plain bar. The lab picks its own cell.
  const view = useUiStore((s) => s.view);
  const live = view === 'station' || view === 'lab';

  return (
    <header className={`statusbar${live ? '' : ' plain'}`}>
      <button
        className="topmenu"
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="sidemenu"
        onClick={() => setMenuOpen(!menuOpen)}
      >
        <MoreIcon />
      </button>
      <div className="brand">
        <img className="brand-mark" src="/logo.svg" width={32} height={32} alt="" />
        <div title={`${def.name}: ${def.disclaimer}`}>
          <b>Robotic Arm Digital Twin</b>
          <small>
            {def.name} · illustrative · v{APP_VERSION}
          </small>
        </div>
      </div>
      {view !== 'lab' && (
        <div className="bar-wide">
          <CellMenu />
        </div>
      )}
      <div className="bar-wide">
        <ModeSwitch />
      </div>
      <div className="bar-wide">
        <RobotSwitch />
      </div>
      <span className={`pill ${state}`} role="status">
        <i />
        {STATE_LABEL[state]}
      </span>
      <span className="clock m-hide">t {simTime.toFixed(1)} s</span>
      <button className="btn m-hide" onClick={reset}>
        Reset
      </button>
      <button
        className="estop"
        aria-label="Emergency stop"
        onClick={() => {
          command({ type: 'ESTOP' });
          showToast('Emergency stop. Motion halted; press Reset to recover.');
        }}
      >
        STOP
      </button>
    </header>
  );
}
