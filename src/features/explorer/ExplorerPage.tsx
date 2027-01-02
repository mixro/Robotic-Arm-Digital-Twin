import { useEffect, useRef, useState } from 'react';
import { useUiStore } from '../../store/uiStore';
import { DEPARTMENTS, department } from './departments';
import { DriveBench } from './DriveBench';
import { ExplorerScene } from './ExplorerScene';

/** Motor speed at which the scene's clock runs at normal speed (see `spin`). */
const NORMAL_RPM = 3000;

/** Every department of the system in 3D: take it apart, look inside and see it work. */
export function ExplorerPage() {
  const section = useUiStore((s) => s.section);
  const setView = useUiStore((s) => s.setView);
  const dept = department(section);
  const [apart, setApart] = useState(0);
  const [xray, setXray] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [rpm, setRpm] = useState(NORMAL_RPM);
  const [selected, setSelected] = useState<string | null>(null);
  const canOpen = dept.id === 'arm' || dept.parts.some((p) => p.apart);
  const list = useRef<HTMLUListElement>(null);

  const open = (id: string) => {
    setView('explorer', id);
    setSelected(null);
    setApart(0);
  };
  // A part picked in 3D opens in the list.
  useEffect(() => {
    if (selected)
      list.current?.querySelector('[aria-expanded="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  return (
    <main className="explorer">
      <nav className="dept-tabs" aria-label="Departments">
        {DEPARTMENTS.map((d) => (
          <button
            key={d.id}
            className={d.id === dept.id ? 'on' : ''}
            aria-current={d.id === dept.id ? 'page' : undefined}
            onClick={() => open(d.id)}
          >
            {d.name}
          </button>
        ))}
      </nav>
      <section className="explorer-view" aria-label={`${dept.name} in 3D`}>
        <ExplorerScene
          dept={dept}
          view={{
            apart,
            xray,
            playing,
            rate: dept.id === 'drive' ? rpm / NORMAL_RPM : 1,
          }}
          selected={selected}
          onSelect={setSelected}
        />
        <div className="explorer-tools">
          {canOpen && (
            <label>
              Take apart
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={apart}
                onChange={(e) => setApart(Number(e.target.value))}
              />
            </label>
          )}
          <button
            className={`btn${xray ? ' on' : ''}`}
            aria-pressed={xray}
            onClick={() => setXray(!xray)}
          >
            X-ray
          </button>
          <button className="btn" onClick={() => setPlaying(!playing)}>
            {playing ? 'Pause motion' : 'Play motion'}
          </button>
        </div>
        {dept.flows && (
          <ul className="flow-key" aria-label="Cables">
            {dept.flows.map((f) => (
              <li key={f.label}>
                <i style={{ background: f.color }} />
                {f.label}
              </li>
            ))}
          </ul>
        )}
      </section>
      <aside className="explorer-info">
        <h1>{dept.name}</h1>
        <p>{dept.summary}</p>
        <h2>How it works</h2>
        <ol>
          {dept.how.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ol>
        {dept.id === 'drive' && <DriveBench rpm={rpm} onRpm={setRpm} />}
        <h2>
          Parts <span>· select one here or in 3D</span>
        </h2>
        <ul className="part-list" ref={list}>
          {dept.parts
            .filter((p) => !p.detailOf)
            .map((p) => {
              const on = p.id === selected;
              return (
                <li key={p.id}>
                  <button aria-expanded={on} onClick={() => setSelected(on ? null : p.id)}>
                    {p.name}
                  </button>
                  {on && (
                    <div className="part-info">
                      <p>{p.what}</p>
                      {p.fact && <p className="fact">{p.fact}</p>}
                      {p.opens && (
                        <button className="btn" onClick={() => open(p.opens!)}>
                          Look inside: {department(p.opens).name}
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
        </ul>
      </aside>
    </main>
  );
}
