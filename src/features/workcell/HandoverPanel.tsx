import type { StepStatus } from '../../simulation/workcell/pickPlace';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { useUiStore } from '../../store/uiStore';
import { fmt } from '../../utils/units';
import { CellPicker } from './CellPicker';

const STATUS_LABEL: Record<StepStatus, string> = {
  pending: 'Pending',
  waiting: 'Waiting',
  active: 'Active',
  done: 'Done',
  error: 'Failed',
};

/**
 * Two-robot handover: Robot A takes the cube from its stand to the shared table, Robot B takes
 * it on to its own stand (and back the other way on the next cycle). Each robot's sequence is
 * shown side by side with the zone interlock between them.
 */
export function HandoverPanel() {
  const command = useCommand();
  const runJob = useRobotStore((s) => s.runJob);
  const showToast = useUiStore((s) => s.showToast);
  const job = useThrottledRobot((s) => s.job!, 12);
  const robots = useThrottledRobot((s) => s.robots.map((r) => r), 12);
  const anyPaused = robots.some((r) => r.state === 'paused');
  const cube = useThrottledRobot((s) => {
    const o = s.cellObjects[0];
    if (!o) return '–';
    if (o.heldBy) return `held by ${s.robots.find((r) => r.id === o.heldBy)?.name}`;
    return s.cellDef.stations.find((st) => st.id === o.stationId)?.name ?? 'off the stands';
  }, 10);
  const zone = Object.entries(job.zones)[0];
  // Each robot's leg of the job: the feeding robot to the table, the other from it.
  const [stand1, table, stand2] = job.route.split(' → ');
  const feeder = job.first ?? robots[0]?.name;
  const legOf = (name: string) =>
    name === feeder ? `${stand1} → ${table}` : `${table} → ${stand2}`;

  const run = (continuous: boolean) => {
    const r = runJob(continuous);
    if (!r.ok) showToast(r.reason);
  };

  return (
    <section className="program">
      <div className="row spread">
        <label className="row" style={{ gap: 8 }}>
          <span className="sr">Cell</span>
          <CellPicker disabled={job.running} />
          <span className="lab">{job.route}</span>
        </label>
        <span className="lab">
          Cycle {fmt(job.cycleSeconds)} s · cycles {job.cycles}
          {job.lastCycleSeconds !== null && ` · last ${fmt(job.lastCycleSeconds, 2)} s`}
        </span>
      </div>
      <div className="row" style={{ margin: '6px 0 8px' }}>
        <button className="btn pri" onClick={() => run(false)}>
          Run cycle
        </button>
        <button className="btn" onClick={() => run(true)}>
          Run continuous
        </button>
        {anyPaused ? (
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
          disabled={job.running}
          onClick={() => command({ type: 'WORKCELL_RESET' })}
        >
          Reset cell
        </button>
        <span className="lab">
          Cube: {cube}. Zone:{' '}
          {zone ? (
            <b className="zone-busy">
              {zone[0]} held by {zone[1]}
            </b>
          ) : (
            'handover table free'
          )}
          .{job.continuous && job.running ? ' Continuous.' : ''}
        </span>
      </div>
      {job.error && (
        <div className="seq-error" role="alert">
          {job.error}
        </div>
      )}
      <div className="dual">
        {robots.map((r) => (
          <div key={r.id} className="prog-table">
            <table>
              <caption>
                {r.name} <span className="lab">· {legOf(r.name)}</span>
                {r.scenario.waitingFor && (
                  <span className="st st-waiting">waiting for {r.scenario.waitingFor.zone}</span>
                )}
              </caption>
              <tbody>
                {r.scenario.steps.map((step, i) => {
                  const status = r.scenario.status[i];
                  const current =
                    i === r.scenario.index && (status === 'active' || status === 'waiting');
                  return (
                    <tr key={step.id} className={current ? 'pc' : ''} title={step.detail}>
                      <td>{i + 1}</td>
                      <td>
                        {step.label}
                        {step.zone && (
                          <span className="zone-tag" title="Enters the shared handover zone">
                            zone
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={`st st-${status}`}>{STATUS_LABEL[status]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
}
