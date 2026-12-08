import { PROGRAM_LIBRARY } from '../../data/programs/library';
import type { MotionType } from '../../simulation/motion/program';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { getPosition } from '../../utils/math';
import { fmt } from '../../utils/units';

/** Teach-pendant style program: taught points executed as PTP or LIN moves. */
export function ProgramPanel() {
  const command = useCommand();
  const program = useRobotStore((s) => s.program);
  const waypoints = useRobotStore((s) => s.waypoints);
  const mode = useRobotStore((s) => s.mode);
  const state = useRobotStore((s) => s.state);
  const cycle = useThrottledRobot((s) => s.program.cycleSeconds, 10);
  const path = useThrottledRobot((s) => s.program.pathLengthMm, 10);
  const progress = useThrottledRobot((s) => s.motionProgress, 15);
  const editable = !program.running;
  const teach = mode === 'teach';

  return (
    <section className="program">
      <div className="row spread">
        <div className="row" style={{ gap: 10 }}>
          <h2>
            {program.name} <span>· {program.instructions.length} instructions</span>
          </h2>
          <select
            aria-label="Load a program from the library"
            value=""
            disabled={program.running}
            onChange={(e) => {
              if (e.target.value) command({ type: 'PROGRAM_LOAD', programId: e.target.value });
            }}
          >
            <option value="">Load program…</option>
            {PROGRAM_LIBRARY.map((p) => (
              <option key={p.id} value={p.id} title={p.description}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <span className="lab">
          Cycle {fmt(cycle)} s · path {fmt(path, 0)} mm
          {program.lastCycle && ` · last cycle ${fmt(program.lastCycle.seconds, 2)} s`}
        </span>
      </div>
      <div className="row" style={{ margin: '6px 0 8px' }}>
        <button className="btn pri" onClick={() => command({ type: 'RUN_PROGRAM' })}>
          Run
        </button>
        <button className="btn" onClick={() => command({ type: 'STEP_PROGRAM' })}>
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
        <button className="btn" onClick={() => command({ type: 'TEACH_SAVE' })}>
          Teach point
        </button>
        <span className="lab">
          {teach
            ? 'Teach mode: save, touch up and step through points.'
            : 'Run needs Auto or Simulation mode. Teach points in Teach mode.'}
        </span>
      </div>
      <div className="prog-table">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Point</th>
              <th>Motion</th>
              <th>X mm</th>
              <th>Y mm</th>
              <th>Z mm</th>
              <th>
                <span className="sr">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {program.instructions.map((ins, i) => {
              const wp = waypoints.find((w) => w.id === ins.waypointId);
              const p = wp ? getPosition(wp.pose) : [0, 0, 0];
              const active = i === program.index;
              const select = () => {
                if (editable && !active) command({ type: 'PROGRAM_SELECT', index: i });
              };
              return (
                <tr key={ins.id} className={active ? 'pc' : ''} onClick={select}>
                  <td>
                    {active ? '▶ ' : ''}
                    {i + 1}
                  </td>
                  <td>
                    {wp?.name ?? '?'}
                    {active && program.running && (
                      <div className="bar">
                        <i style={{ width: `${progress * 100}%`, background: 'var(--or)' }} />
                      </div>
                    )}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <select
                      aria-label={`Motion type for instruction ${i + 1}`}
                      value={ins.motion}
                      disabled={!editable}
                      onChange={(e) =>
                        command({
                          type: 'PROGRAM_SET_MOTION',
                          instructionId: ins.id,
                          motion: e.target.value as MotionType,
                        })
                      }
                    >
                      <option value="PTP">PTP</option>
                      <option value="LIN">LIN</option>
                    </select>
                  </td>
                  <td>{fmt(p[0], 0)}</td>
                  <td>{fmt(p[1], 0)}</td>
                  <td>{fmt(p[2], 0)}</td>
                  <td className="acts" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="mini"
                      disabled={!editable}
                      title="Move to this point"
                      onClick={() => command({ type: 'GO_TO_INSTRUCTION', instructionId: ins.id })}
                    >
                      Go
                    </button>
                    <button
                      className="mini"
                      disabled={!editable || !teach}
                      title="Replace with the current pose (Teach mode)"
                      onClick={() => command({ type: 'TEACH_TOUCHUP', instructionId: ins.id })}
                    >
                      Touch up
                    </button>
                    <button
                      className="mini"
                      disabled={!editable || i === 0}
                      aria-label="Move up"
                      onClick={() =>
                        command({ type: 'PROGRAM_MOVE', instructionId: ins.id, offset: -1 })
                      }
                    >
                      ↑
                    </button>
                    <button
                      className="mini"
                      disabled={!editable || i === program.instructions.length - 1}
                      aria-label="Move down"
                      onClick={() =>
                        command({ type: 'PROGRAM_MOVE', instructionId: ins.id, offset: 1 })
                      }
                    >
                      ↓
                    </button>
                    <button
                      className="mini"
                      disabled={!editable}
                      aria-label="Delete"
                      onClick={() => command({ type: 'PROGRAM_DELETE', instructionId: ins.id })}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
            {program.instructions.length === 0 && (
              <tr>
                <td colSpan={7} className="empty">
                  No instructions yet. Switch to Teach, jog the robot and press Teach point.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
