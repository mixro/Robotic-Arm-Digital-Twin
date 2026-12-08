import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { useUiStore } from '../../store/uiStore';
import { STATE_LABEL } from '../status-bar/StatusBar';
import { fmt } from '../../utils/units';

/**
 * Conveyor line: the feeder puts parts on the infeed, and each robot takes the next task its role
 * gives it (sort, inspect, palletize). Shows line counters, pallet and bin fill and what every
 * robot is doing.
 */
export function LinePanel() {
  const command = useCommand();
  const runJob = useRobotStore((s) => s.runJob);
  const layout = useRobotStore((s) => s.layout);
  const showToast = useUiStore((s) => s.showToast);
  const line = useThrottledRobot((s) => s.line!, 10);
  const robots = useThrottledRobot(
    (s) =>
      s.robots.map((r) => {
        const sc = r.scenario;
        const step = sc.running ? sc.steps[sc.index] : null;
        return { id: r.id, name: r.name, state: r.state, step: step?.label ?? null };
      }),
    10,
  );
  const anyPaused = robots.some((r) => r.state === 'paused');

  const start = () => {
    const r = runJob(true);
    if (!r.ok) showToast(r.reason);
  };

  const stats: [string, string][] = [
    ['Fed', String(line.fed)],
    ['Good', String(line.good)],
    ['Rejected', String(line.rejected)],
    ...(line.inspected || layout.roles?.C
      ? [['Inspected', String(line.inspected)] as [string, string]]
      : []),
    ['Pallets', String(line.palletsDone)],
    ['Parts / min', fmt(line.throughputPerMin, 1)],
    ['Run time', `${fmt(line.elapsedS, 0)} s`],
  ];

  return (
    <section className="program">
      <div className="row spread">
        <h2>
          {layout.name} <span>· {layout.description}</span>
        </h2>
      </div>
      <div className="row" style={{ margin: '6px 0 8px' }}>
        <button className="btn pri" onClick={start} disabled={line.running}>
          {line.elapsedS > 0 && !line.running ? 'Continue line' : 'Start line'}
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
          disabled={line.running}
          onClick={() => command({ type: 'WORKCELL_RESET' })}
        >
          Clear line
        </button>
        <span className="lab">
          {line.running
            ? 'Running: belts on, feeder on.'
            : 'Start needs Auto or Simulation mode. Raise the speed for a faster line.'}
        </span>
      </div>
      {line.error && (
        <div className="seq-error" role="alert">
          {line.error}
        </div>
      )}
      <div className="line-grid">
        <dl className="line-stats">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="line-fill">
          {line.containers.map((c) => (
            <div key={c.id} className="fill-row">
              <span>{c.name}</span>
              <span
                className={`meter ${c.kind}`}
                role="meter"
                aria-valuemin={0}
                aria-valuemax={c.capacity}
                aria-valuenow={c.count}
                aria-label={`${c.name} fill`}
              >
                <i style={{ width: `${(100 * c.count) / c.capacity}%` }} />
              </span>
              <b>
                {c.count}/{c.capacity}
              </b>
            </div>
          ))}
          {line.conveyors.map((c) => (
            <div key={c.id} className="fill-row">
              <span>{c.name}</span>
              <span className={`belt${c.running ? ' on' : ''}`}>
                {c.running ? 'moving' : 'stopped'}
              </span>
              <b>{c.parts} on belt</b>
            </div>
          ))}
        </div>
        <div className="prog-table">
          <table>
            <thead>
              <tr>
                <th>Robot</th>
                <th>Role</th>
                <th>Task</th>
                <th>State</th>
              </tr>
            </thead>
            <tbody>
              {line.robots.map((r) => {
                const live = robots.find((k) => k.id === r.id);
                return (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td>{r.role}</td>
                    <td className="detail">
                      {r.task ?? (line.running ? 'Waiting for a part' : '–')}
                      {live?.step && <span className="lab"> · {live.step}</span>}
                    </td>
                    <td>{live ? STATE_LABEL[live.state] : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
