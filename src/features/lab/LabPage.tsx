import { useEffect, useState } from 'react';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';
import { MotionGraphs } from '../graphs/MotionGraphs';
import { ExplorerIcon, LearnIcon } from '../navigation/icons';
import { Viewport } from '../viewport/Viewport';
import { EXPERIMENTS, experiment, type Experiment, type LabStep, type Row } from './experiments';
import { LabControls } from './LabControls';
import { useLabStore } from './labStore';

/**
 * Simulation lab: a sheet with a guided experiment beside the live 3D cell, the controls it needs
 * and the results it measures.
 */
export function LabPage() {
  const section = useUiStore((s) => s.section);
  const e = experiment(section);
  const running = useLabStore((s) => s.running);
  const run = useLabStore((s) => s.run);
  const on = e !== null && running === e.id;

  // The experiment belongs to this page: moving on ends it.
  useEffect(() => () => useLabStore.getState().leave(), [section]);

  return (
    <main className={`page lab-page${on ? ' on' : ''}`}>
      <Viewport panelToggles={false} />
      <div className="lab-sheet" key={section ?? 'all'}>
        {e ? <Sheet e={e} on={on} /> : <List />}
      </div>
      {on && <LabControls key={run} e={e} />}
      {on && <Results e={e} />}
    </main>
  );
}

function List() {
  const setView = useUiStore((s) => s.setView);
  const completed = useLabStore((s) => s.completed);
  return (
    <>
      <h1>Simulation lab</h1>
      <p>
        Each experiment loads its own cell, tells you what to try and measures the result. Take them
        in order, or pick the one you need.
      </p>
      <p className="note">
        {completed.length} of {EXPERIMENTS.length} finished on this device
      </p>
      <ol className="lab-list">
        {EXPERIMENTS.map((e) => (
          <li key={e.id}>
            <button onClick={() => setView('lab', e.id)}>
              <b>{e.title}</b>
              <span>{e.goal}</span>
              <small>
                About {e.minutes} min
                {completed.includes(e.id) && <em> · Finished</em>}
              </small>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function Sheet({ e, on }: { e: Experiment; on: boolean }) {
  const setView = useUiStore((s) => s.setView);
  const showToast = useUiStore((s) => s.showToast);
  const cell = useRobotStore((s) => s.layouts.find((l) => l.id === e.layout)?.name ?? e.layout);
  const start = useLabStore((s) => s.start);
  const step = useLabStore((s) => s.step);
  const next = EXPERIMENTS[EXPERIMENTS.indexOf(e) + 1];
  const done = on && step >= e.steps.length;

  const begin = () => {
    const problem = start(e);
    if (problem) showToast(problem);
    // Phones and tablets: bring the steps into sight under the 3D view.
    else if (window.innerWidth <= 1180)
      document.getElementById('lab-todo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <button className="linkish" onClick={() => setView('lab')}>
        ← All experiments
      </button>
      <h1>{e.title}</h1>
      <p className="goal">{e.goal}</p>
      <h2>Before you start</h2>
      {e.theory.map((t) => (
        <p key={t}>{t}</p>
      ))}
      <div className="row">
        <button className="btn" onClick={() => setView('learn', e.learn)}>
          <LearnIcon />
          Read more
        </button>
        <button className="btn" onClick={() => setView('explorer', e.department)}>
          <ExplorerIcon />
          See the parts
        </button>
      </div>
      <h2 id="lab-todo">What to do</h2>
      <div className="row lab-start">
        <button className={`btn${on ? '' : ' pri'}`} onClick={begin}>
          {on ? 'Start again' : 'Start experiment'}
        </button>
        {!on && (
          <span className="note">
            Loads the {cell} cell. This stops a running job and clears points you taught on the
            Program page.
          </span>
        )}
      </div>
      <ol className="lab-steps">
        {e.steps.map((st, i) => (
          <li
            key={st.text}
            className={!on ? '' : i < step ? 'done' : i === step ? 'now' : ''}
            aria-current={on && i === step ? 'step' : undefined}
          >
            {st.text}
            {on && i < step && <span className="sr-only"> Done.</span>}
            {on && 'predict' in st && (
              <Predict
                key={i}
                predict={st.predict}
                state={i < step ? 'done' : i === step ? 'now' : 'later'}
              />
            )}
          </li>
        ))}
      </ol>
      <div aria-live="polite">{done && <Question e={e} />}</div>
      {on && done && next && (
        <button className="btn" onClick={() => setView('lab', next.id)}>
          Next: {next.title}
        </button>
      )}
    </>
  );
}

type Prediction = Extract<LabStep, { predict: unknown }>['predict'];

function Predict({ predict: p, state }: { predict: Prediction; state: 'done' | 'now' | 'later' }) {
  const check = useLabStore((s) => s.predict);
  const [text, setText] = useState('');
  const [wrong, setWrong] = useState(false);
  if (state === 'later') return null;
  if (state === 'done')
    return (
      <span className="predicted">
        {p.label} = {p.answer} {p.unit}
      </span>
    );
  return (
    <form
      className="predict"
      onSubmit={(ev) => {
        ev.preventDefault();
        const v = Number(text.replace(',', '.'));
        setWrong(!(text.trim() && Number.isFinite(v) && check(v)));
      }}
    >
      <label>
        {p.label}
        <input
          inputMode="decimal"
          value={text}
          aria-invalid={wrong}
          onChange={(ev) => {
            setText(ev.target.value);
            setWrong(false);
          }}
        />
        {p.unit}
      </label>
      <button className="btn" type="submit">
        Check
      </button>
      {wrong && (
        <span className="hint" role="alert">
          Not yet. {p.hint}
        </span>
      )}
    </form>
  );
}

function Question({ e }: { e: Experiment }) {
  const answer = useLabStore((s) => s.answer);
  const choose = useLabStore((s) => s.choose);
  const picked = answer === null ? null : e.question.options[answer];
  return (
    <section className="lab-question">
      <h2>What did you learn?</h2>
      <p>{e.question.text}</p>
      <div className="options">
        {e.question.options.map((o, i) => (
          <button
            key={o.text}
            className={`btn${answer === i ? (o.right ? ' right' : ' wrong') : ''}`}
            aria-pressed={answer === i}
            onClick={() => choose(i)}
          >
            {o.text}
          </button>
        ))}
      </div>
      {picked && (
        <p>
          <b>{picked.right ? 'Right.' : 'Not quite.'}</b> {picked.why}
        </p>
      )}
      {picked?.right && <p className="conclusion">{e.conclusion}</p>}
    </section>
  );
}

const csvCell = (v: string | number) => {
  const t = String(v);
  return /[",\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
};

function download(e: Experiment, rows: Row[]) {
  const text = [e.table!.columns, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `lab-${e.id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Live measurements, and the table that fills up as the student works. */
function Results({ e }: { e: Experiment }) {
  const rows = useLabStore((s) => s.rows);
  const hidden = useLabStore(
    (s) => !!e.hideUntilPredicted && e.steps.slice(s.step).some((st) => 'predict' in st),
  );
  const live = useThrottledRobot((s) => e.live.map((l) => l.value(s)), 10);
  const bar = e.table?.bar;
  const max = bar === undefined ? 1 : Math.max(...rows.map((r) => Number(r[bar])), 1e-9);
  return (
    <section className="lab-results" aria-label="Measurements">
      <dl className="lab-live">
        {e.live.map((l, i) => (
          <div key={l.label}>
            <dt>{l.label}</dt>
            <dd>{hidden ? '?' : live[i]}</dd>
          </div>
        ))}
      </dl>
      {hidden && <p className="note">The values appear once you have made your predictions.</p>}
      {e.graph && <MotionGraphs />}
      {e.table && (
        <>
          <div className="row spread">
            <h2>Your results</h2>
            <button className="btn" disabled={!rows.length} onClick={() => download(e, rows)}>
              Save as CSV
            </button>
          </div>
          {rows.length ? (
            <div className="scroll-x">
              <table>
                <thead>
                  <tr>
                    {e.table.columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      {r.map((v, k) => (
                        <td key={k}>
                          {k === bar && (
                            <span className="lab-bar" aria-hidden="true">
                              <i style={{ width: `${(100 * Number(v)) / max}%` }} />
                            </span>
                          )}
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="note">Your measurements are listed here as you work.</p>
          )}
        </>
      )}
    </section>
  );
}
