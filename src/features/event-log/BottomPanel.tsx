import { useRobotStore } from '../../store/robotStore';

const ROADMAP = [
  ['M1', 'Robot, joint control, FK, limits, inspector', true],
  ['M2', 'Inverse kinematics and Cartesian jog', false],
  ['M3', 'Trajectories, motion profiles, TCP path tools', false],
  ['M4', 'Pick-and-place workcell and sequences', false],
  ['M5', 'Faults, collision, workspace, motion graphs', false],
  ['M6', 'Multi-robot cell', false],
] as const;

export function BottomPanel() {
  const events = useRobotStore((s) => s.events);
  return (
    <section className="panel" id="scen">
      <section>
        <h2>Scenarios</h2>
        <p className="note">
          Pick and place, palletizing, welding, assembly and painting run here from Milestone 4.
        </p>
        <ol className="steps">
          {ROADMAP.map(([id, text, done]) => (
            <li key={id} className={done ? 'done' : ''}>
              <span className="st">{done ? '✓' : ''}</span>
              <span>
                <b>{id}</b> <small>{text}</small>
              </span>
            </li>
          ))}
        </ol>
      </section>
      <section className="logwrap">
        <h2>Event log</h2>
        <div className="log" role="log" aria-live="polite">
          {events.map((e) => (
            <div key={e.id} className={e.level === 'error' ? 'e' : e.level === 'warn' ? 'w' : ''}>
              <span>{e.time.toFixed(1)} s</span>
              {e.message}
            </div>
          ))}
        </div>
      </section>
    </section>
  );
}
