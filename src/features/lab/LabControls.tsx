import { Card } from '../../components/ui/Panel';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';
import { useCommand } from '../../store/useCommand';
import { JointJogPanel } from '../robot-control/JointJogPanel';
import { MoveToPose } from '../robot-control/MoveToPose';
import type { Experiment, LabControl } from './experiments';
import { useLabStore } from './labStore';

const PANELS: Record<LabControl, () => React.JSX.Element> = {
  joints: JointJogPanel,
  pose: MoveToPose,
  profile: ProfileCard,
  speed: SpeedCard,
  job: JobCard,
  faults: FaultCard,
};

/** Only the controls this experiment needs, so the student is not searching for them. */
export function LabControls({ e }: { e: Experiment }) {
  const act = useLabStore((s) => s.act);
  const showToast = useUiStore((s) => s.showToast);
  const moving = useRobotStore((s) => s.state === 'moving');
  return (
    <aside className="lab-controls" aria-label="Controls">
      {e.actions && (
        <Card title="Try it">
          <div className="options">
            {e.actions.map((a) => (
              <button
                key={a.label}
                className="btn"
                disabled={moving}
                onClick={() => {
                  const problem = act(a);
                  if (problem) showToast(problem);
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
        </Card>
      )}
      {e.controls.map((c) => {
        const Panel = PANELS[c];
        return <Panel key={c} />;
      })}
    </aside>
  );
}

function ProfileCard() {
  const command = useCommand();
  const profile = useRobotStore((s) => s.profile);
  return (
    <Card title="Velocity profile">
      <div className="seg small" role="group" aria-label="Velocity profile">
        {(['scurve', 'trapezoid'] as const).map((k) => (
          <button
            key={k}
            className={profile === k ? 'on' : ''}
            aria-pressed={profile === k}
            onClick={() => command({ type: 'SET_PROFILE', profile: k })}
          >
            {k === 'scurve' ? 'S-curve' : 'Trapezoid'}
          </button>
        ))}
      </div>
    </Card>
  );
}

const SPEEDS = [25, 30, 50, 100];

function SpeedCard() {
  const command = useCommand();
  const speed = Math.round(useRobotStore((s) => s.speedOverride) * 100);
  return (
    <Card title="Speed" hint={`${speed}%`}>
      <div className="seg small" role="group" aria-label="Speed override">
        {SPEEDS.map((v) => (
          <button
            key={v}
            className={speed === v ? 'on' : ''}
            aria-pressed={speed === v}
            onClick={() => command({ type: 'SET_SPEED', value: v / 100 })}
          >
            {v}%
          </button>
        ))}
      </div>
    </Card>
  );
}

function JobCard() {
  const command = useCommand();
  const showToast = useUiStore((s) => s.showToast);
  const job = useRobotStore((s) => s.layout.job);
  const runJob = useRobotStore((s) => s.runJob);
  const state = useRobotStore((s) => s.state);
  const busy = useRobotStore((s) => s.scenario.running || !!s.job?.running || !!s.line?.running);
  const used = useRobotStore((s) => (s.line?.elapsedS ?? 0) > 0);
  const scale = useRobotStore((s) => s.timeScale);
  const setScale = useRobotStore((s) => s.setTimeScale);
  const line = job === 'line';

  const run = () => {
    if (job === 'pick-place') return void command({ type: 'SCENARIO_RUN' });
    const r = runJob(line);
    if (!r.ok) showToast(r.reason);
  };

  return (
    <Card title={line ? 'Line' : 'Job'}>
      <div className="row">
        <button className="btn pri" disabled={busy} onClick={run}>
          {line ? 'Start line' : 'Run'}
        </button>
        <button className="btn warn" disabled={!busy} onClick={() => command({ type: 'STOP' })}>
          Stop
        </button>
        {line ? (
          <button
            className="btn"
            disabled={busy || !used}
            onClick={() => command({ type: 'WORKCELL_RESET' })}
          >
            Clear line
          </button>
        ) : (
          <button
            className="btn"
            disabled={state !== 'estop' && state !== 'fault'}
            onClick={() => command({ type: 'RESET' })}
          >
            Reset
          </button>
        )}
      </div>
      {line && (
        <div className="row" style={{ marginTop: 10 }}>
          <span className="lab">Time</span>
          <div className="seg small" role="group" aria-label="Simulation time">
            {[1, 4].map((v) => (
              <button
                key={v}
                className={scale === v ? 'on' : ''}
                aria-pressed={scale === v}
                onClick={() => setScale(v)}
              >
                {v}×
              </button>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

function FaultCard() {
  const command = useCommand();
  return (
    <Card title="Cause a fault">
      <button
        className="btn warn"
        onClick={() => command({ type: 'INJECT_FAULT', kind: 'encoder', joint: 1 })}
      >
        Lose the encoder signal of J2
      </button>
    </Card>
  );
}
