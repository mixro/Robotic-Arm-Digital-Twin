import { useEffect, useMemo, useRef, useState } from 'react';
import { examplesFor } from '../../data/scripts/examples';
import { compileScript, type ScriptMessage } from '../../simulation/script/language';
import type { ProgramStatus } from '../../simulation/script/runner';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { draftOf, useScriptStore } from '../../store/scriptStore';
import { useUiStore } from '../../store/uiStore';
import { useCommand } from '../../store/useCommand';
import { InstructionBuilder } from './InstructionBuilder';
import { InstructionHelp } from './InstructionHelp';

export const PROGRAM_STATUS: Record<ProgramStatus, string> = {
  idle: 'Not started',
  running: 'Running',
  waiting: 'Waiting',
  held: 'Step done',
  done: 'Done',
  error: 'Stopped',
};

const LINE_HEIGHT = 20;

/** Write instructions for the robots of this cell, check them, run them and save them. */
export function ScriptPanel() {
  const command = useCommand();
  const layout = useRobotStore((s) => s.layout);
  const runText = useRobotStore((s) => s.runText);
  const showToast = useUiStore((s) => s.showToast);
  const drafts = useScriptStore((s) => s.drafts);
  const saved = useScriptStore((s) => s.saved);
  const edit = useScriptStore((s) => s.edit);
  const save = useScriptStore((s) => s.save);
  const remove = useScriptStore((s) => s.remove);
  const script = useThrottledRobot((s) => s.script, 10);
  const loaded = useThrottledRobot((s) => s.scriptSource, 10);
  const busyElsewhere = useThrottledRobot(
    (s) => !!s.line?.running || !!s.job?.running || (s.script.running && !s.script.custom),
    5,
  );
  const [side, setSide] = useState<'build' | 'help'>('build');
  const file = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  const draft = draftOf(drafts, layout);
  const { name, text } = draft;
  const setText = (t: string) => edit(layout.id, { text: t }, layout);
  const compiled = useMemo(() => compileScript(text, layout), [text, layout]);
  const mine = saved.filter((s) => s.layoutId === layout.id);
  const current = mine.find((s) => s.name === name);
  const live = script.custom && loaded === text;
  const running = script.running && script.custom;
  const canContinue = live && script.interrupted;

  /** Messages to show: what the check found, then where the last run stopped. */
  const messages: ScriptMessage[] = [
    ...compiled.messages,
    ...(live && script.error ? [{ ...script.error, level: 'error' as const }] : []),
  ];

  const run = (how: { continuous?: boolean; single?: boolean }) => {
    const r = runText(text, name, how);
    if (!r.ok) showToast(r.reason);
  };

  const goTo = (line: number) => {
    const el = area.current;
    if (!el || line < 1) return;
    const lines = text.split('\n');
    const from = lines.slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0);
    el.focus();
    el.setSelectionRange(from, from + (lines[line - 1]?.length ?? 0));
    el.scrollTop = Math.max(0, (line - 4) * LINE_HEIGHT);
  };

  const open = (value: string) => {
    if (!value) return;
    const [kind, i] = [value[0], Number(value.slice(1))];
    const pick = kind === 'e' ? examplesFor(layout)[i] : mine[i];
    if (!pick) return;
    const known = [...examplesFor(layout), ...mine].some((k) => k.text === text);
    if (!known && !window.confirm('Replace your unsaved instructions?')) return;
    edit(
      layout.id,
      { name: kind === 'e' ? 'My instructions' : pick.name, text: pick.text },
      layout,
    );
  };

  const doSave = () => {
    const title = name.trim() || 'My instructions';
    if (save(layout.id, title, text)) showToast(`Saved "${title}" in this browser.`, 'ok');
    else showToast('This browser did not allow saving. Use Export to keep a file.');
  };

  const doExport = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.trim() || 'instructions'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 200_000) return showToast('That file is too large for instructions.');
    edit(layout.id, { name: f.name.replace(/\.[^.]*$/, ''), text: await f.text() }, layout);
  };

  return (
    <section className="program script">
      <div className="row script-head">
        <input
          className="script-name"
          aria-label="Name of these instructions"
          value={name}
          maxLength={60}
          onChange={(e) => edit(layout.id, { name: e.target.value }, layout)}
        />
        <select aria-label="Open instructions" value="" onChange={(e) => open(e.target.value)}>
          <option value="">Open…</option>
          <optgroup label="Ready-made for this cell">
            {examplesFor(layout).map((x, i) => (
              <option key={x.name} value={`e${i}`}>
                {x.name}
              </option>
            ))}
          </optgroup>
          {mine.length > 0 && (
            <optgroup label="Saved by you">
              {mine.map((s, i) => (
                <option key={s.id} value={`s${i}`}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <button className="btn" onClick={doSave}>
          Save
        </button>
        {current && (
          <button
            className="btn"
            onClick={() => {
              if (window.confirm(`Delete the saved "${current.name}"?`)) remove(current.id);
            }}
          >
            Delete
          </button>
        )}
        <button className="btn" onClick={doExport}>
          Export
        </button>
        <button className="btn" onClick={() => file.current?.click()}>
          Import
        </button>
        <input
          ref={file}
          type="file"
          accept=".txt,text/plain"
          hidden
          onChange={(e) => {
            void doImport(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <div className="row script-run">
        <button
          className="btn pri"
          disabled={running || busyElsewhere || !compiled.ok}
          onClick={() => run({})}
        >
          {canContinue ? 'Continue' : 'Run'}
        </button>
        <button
          className="btn"
          disabled={running || busyElsewhere || !compiled.ok}
          title="Start again with fresh parts after every cycle, until you press Stop"
          onClick={() => run({ continuous: true })}
        >
          Run nonstop
        </button>
        <button
          className="btn"
          disabled={busyElsewhere || !compiled.ok || (running && !anyHeld(script.programs))}
          title="Every robot does one instruction, then waits"
          onClick={() => run({ single: true })}
        >
          Step
        </button>
        <button
          className="btn"
          disabled={!running}
          onClick={() => command({ type: script.paused ? 'RESUME' : 'PAUSE' })}
        >
          {script.paused ? 'Resume' : 'Pause'}
        </button>
        <button className="btn warn" onClick={() => command({ type: 'STOP' })}>
          Stop
        </button>
        <button
          className="btn"
          disabled={script.running}
          onClick={() => command({ type: 'WORKCELL_RESET' })}
        >
          Reset cell
        </button>
        <span className="lab" role="status">
          {running
            ? `Running, ${script.cycleSeconds.toFixed(0)} s`
            : script.custom && script.lastCycleSeconds !== null && !script.error
              ? `Finished in ${script.lastCycleSeconds.toFixed(1)} s`
              : compiled.ok
                ? 'Ready to run'
                : 'Fix the marked lines to run'}
        </span>
      </div>
      <div className="script-grid">
        <div className="script-main">
          <ScriptEditor
            ref={area}
            text={text}
            onChange={setText}
            messages={messages}
            active={
              live
                ? script.programs
                    .filter((p) => p.line && (running || script.interrupted))
                    .map((p) => ({ line: p.line, tag: p.id === 'LINE' ? '≡' : p.id }))
                : []
            }
          />
          {messages.length > 0 && (
            <ul className="script-messages" aria-label="Problems">
              {messages.map((m, i) => (
                <li key={i} className={m.level}>
                  <button onClick={() => goTo(m.line)}>Line {m.line}</button>
                  {m.message}
                </li>
              ))}
            </ul>
          )}
        </div>
        <aside className="script-side">
          <div className="seg small" role="tablist" aria-label="Writing help">
            {(['build', 'help'] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={side === k}
                className={side === k ? 'on' : ''}
                onClick={() => setSide(k)}
              >
                {k === 'build' ? 'Add instruction' : 'All instructions'}
              </button>
            ))}
          </div>
          {side === 'build' ? (
            <InstructionBuilder text={text} onChange={setText} onAdded={goTo} />
          ) : (
            <InstructionHelp />
          )}
        </aside>
      </div>
    </section>
  );
}

const anyHeld = (p: { status: ProgramStatus }[]) => p.some((k) => k.status === 'held');

/** Plain text editor with line numbers, problem marks and the line each robot is working on. */
function ScriptEditor({
  ref,
  text,
  onChange,
  messages,
  active,
}: {
  ref: React.RefObject<HTMLTextAreaElement | null>;
  text: string;
  onChange: (t: string) => void;
  messages: ScriptMessage[];
  active: { line: number; tag: string }[];
}) {
  const gutter = useRef<HTMLDivElement>(null);
  const lines = text.split('\n').length;
  const sync = () => {
    if (gutter.current && ref.current) gutter.current.scrollTop = ref.current.scrollTop;
  };
  useEffect(sync);
  return (
    <div className="script-editor">
      <div className="script-gutter" ref={gutter} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => {
          const level = messages.find((m) => m.line === i + 1)?.level;
          const tags = active.filter((a) => a.line === i + 1).map((a) => a.tag);
          return (
            <div key={i} className={`${level ?? ''}${tags.length ? ' at' : ''}`}>
              <b>{tags.join('')}</b>
              {i + 1}
            </div>
          );
        })}
      </div>
      <textarea
        ref={ref}
        value={text}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        wrap="off"
        aria-label="Instructions, one per line"
        onChange={(e) => onChange(e.target.value)}
        onScroll={sync}
      />
    </div>
  );
}
