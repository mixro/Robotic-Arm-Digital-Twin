import type { StepStatus } from '../../simulation/workcell/pickPlace';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { fmt } from '../../utils/units';

const STATUS_LABEL: Record<StepStatus, string> = {
  pending: 'Pending',
  active: 'Active',
  done: 'Done',
  error: 'Failed',
};

/** Pick-and-place sequence: scenario picker, run controls and per-step status. */
export function ScenarioPanel() {
  const command = useCommand();
  const scenario = useThrottledRobot((s) => s.scenario, 12);
  const state = useRobotStore((s) => s.state);
  const mode = useRobotStore((s) => s.mode);
  const cubeStation = useRobotStore((s) => s.objects[0]?.stationId ?? null);
  const held = useRobotStore((s) => s.payload !== null);
  const cycle = useThrottledRobot((s) => s.scenario.cycleSeconds, 10);
  const progress = useThrottledRobot((s) => s.motionProgress, 15);
  const gripper = useThrottledRobot((s) => s.gripper, 15);
  const stroke = useRobotStore((s) => s.definition.gripper.strokeMm);
  const stations = useRobotStore((s) => s.workcell.stations);
  const where = held
    ? 'in the gripper'
    : (stations.find((st) => st.id === cubeStation)?.name ?? 'off the stands');

  const stepProgress = (i: number) => {
    const a = scenario.steps[i]?.action;
    if (!a) return 0;
    if (a.kind !== 'gripper') return progress;
    const span = Math.abs(stroke - gripper.target) || 1;
    return 1 - Math.abs(gripper.target - gripper.opening) / span;
  };

  return (
    <section className="program">
      <div className="row spread">
        <label className="row" style={{ gap: 8 }}>
          <span className="sr">Scenario</span>
          <select aria-label="Scenario" defaultValue="pick-place" disabled={scenario.running}>
            <option value="pick-place">Pick and place: single cube</option>
            <option value="handover" disabled>
              Two-robot handover (Milestone 6)
            </option>
          </select>
          <span className="lab">{scenario.route}</span>
        </label>
        <span className="lab">
          Cycle {fmt(cycle)} s · cycles {scenario.cycles}
          {scenario.lastCycle &&
            ` · last ${fmt(scenario.lastCycle.seconds, 2)} s, ${fmt(scenario.lastCycle.pathLengthMm, 0)} mm`}
        </span>
      </div>
      <div className="row" style={{ margin: '6px 0 8px' }}>
        <button className="btn pri" onClick={() => command({ type: 'SCENARIO_RUN' })}>
          Run
        </button>
        <button className="btn" onClick={() => command({ type: 'SCENARIO_STEP' })}>
          Step
        </button>
        {state === 'paused' ? (
          <button className="btn" onClick={() => command({ type: 'RESUME' })}>
            Resume
          </button>
        ) : (
          <button className="btn" onClick={() => command({ type: 'PAUSE' })}>
            Pause
          </button>
        )}
        <button className="btn warn" onClick={() => command({ type: 'STOP' })}>
          Stop
        </button>
        <button
          className="btn"
          disabled={scenario.running}
          onClick={() => command({ type: 'WORKCELL_RESET' })}
        >
          Reset cell
        </button>
        <span className="lab">
          Cube: {where}.{' '}
          {mode === 'auto' || mode === 'simulation'
            ? ''
            : mode === 'teach'
              ? 'Teach mode: Step only.'
              : 'Run needs Auto or Simulation mode.'}
        </span>
      </div>
      {scenario.error && (
        <div className="seq-error" role="alert">
          {scenario.error}
        </div>
      )}
      <div className="prog-table">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Step</th>
              <th>Action</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {scenario.steps.map((step, i) => {
              const status = scenario.status[i];
              const current = i === scenario.index && status !== 'done';
              return (
                <tr key={step.id} className={current ? 'pc' : ''}>
                  <td>
                    {current ? '▶ ' : ''}
                    {i + 1}
                  </td>
                  <td>
                    {step.label}
                    {status === 'active' && (
                      <div className="bar">
                        <i
                          style={{
                            width: `${Math.max(0, Math.min(1, stepProgress(i))) * 100}%`,
                            background: 'var(--or)',
                          }}
                        />
                      </div>
                    )}
                  </td>
                  <td className="detail">{step.detail}</td>
                  <td>
                    <span className={`st st-${status}`}>{STATUS_LABEL[status]}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
