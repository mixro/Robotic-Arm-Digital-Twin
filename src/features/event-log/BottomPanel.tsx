import { useRobotStore } from '../../store/robotStore';
import { ProgramPanel } from '../program/ProgramPanel';

export function BottomPanel() {
  const events = useRobotStore((s) => s.events);
  return (
    <section className="panel" id="scen">
      <ProgramPanel />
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
