import { useRobotStore } from '../../store/robotStore';
import { useUiStore, type JobTab } from '../../store/uiStore';
import { FaultsPanel } from '../faults/FaultsPanel';
import { MotionGraphs } from '../graphs/MotionGraphs';
import { ProgramPanel } from '../program/ProgramPanel';
import { ScriptPanel } from '../script/ScriptPanel';
import { ScenarioPanel } from '../workcell/ScenarioPanel';

const TABS: { id: JobTab; label: string }[] = [
  { id: 'pick-place', label: 'Scenario' },
  { id: 'script', label: 'Instructions' },
  { id: 'program', label: 'Program' },
  { id: 'graphs', label: 'Graphs' },
  { id: 'faults', label: 'Faults' },
];

export function BottomPanel() {
  const events = useRobotStore((s) => s.events);
  const tab = useUiStore((s) => s.jobTab);
  const setTab = useUiStore((s) => s.setJobTab);
  const layoutId = useRobotStore((s) => s.layout.id);
  const faultCount = useRobotStore((s) => s.faults.length);
  return (
    <section className="panel" id="scen">
      <section className="jobs">
        <div className="seg small" role="tablist" aria-label="Job">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? 'on' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.id === 'faults' && faultCount > 0 && <span className="badge">{faultCount}</span>}
            </button>
          ))}
        </div>
        {tab === 'script' && <ScriptPanel key={layoutId} />}
        {tab === 'program' && <ProgramPanel />}
        {tab === 'pick-place' && <ScenarioPanel />}
        {tab === 'graphs' && <MotionGraphs />}
        {tab === 'faults' && <FaultsPanel />}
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
