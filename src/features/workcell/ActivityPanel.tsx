import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useScriptStore } from '../../store/scriptStore';
import { useCommand } from '../../store/useCommand';
import { useUiStore } from '../../store/uiStore';
import type { ToolKind } from '../../types/workcell';
import { fmt } from '../../utils/units';
import { PROGRAM_STATUS } from '../script/ScriptPanel';

export const TOOL_LABEL: Record<ToolKind, string> = {
  gripper: 'Two-finger gripper',
  vacuum: 'Suction cup',
  welder: 'Welding torch',
  sprayer: 'Spray gun',
  screwdriver: 'Screwdriver',
  camera: 'Camera',
};

/** An activity: run it, follow every robot's instruction, or open its text to change it. */
export function ActivityPanel() {
  const command = useCommand();
  const runJob = useRobotStore((s) => s.runJob);
  const layout = useRobotStore((s) => s.layout);
  const selectRobot = useRobotStore((s) => s.selectRobot);
  const active = useRobotStore((s) => s.activeRobot);
  const showToast = useUiStore((s) => s.showToast);
  const setJobTab = useUiStore((s) => s.setJobTab);
  const edit = useScriptStore((s) => s.edit);
  const s = useThrottledRobot((k) => k.script, 10);
  const own = !s.custom;
  const running = s.running && own;

  const start = (continuous: boolean) => {
    const r = runJob(continuous);
    if (!r.ok) showToast(r.reason);
  };
  const programs = new Map(s.programs.map((p) => [p.id, p]));
  const line = programs.get('LINE');

  return (
    <section className="program activity">
      <h2>
        {layout.name} <span>· {layout.description}</span>
      </h2>
      <div className="row" style={{ margin: '6px 0 8px', flexWrap: 'wrap', gap: 6 }}>
        <button className="btn pri" disabled={s.running} onClick={() => start(false)}>
          {own && s.interrupted ? 'Continue' : 'Run'}
        </button>
        <button
          className="btn"
          disabled={s.running}
          title="Start again with fresh parts after every cycle, until you press Stop"
          onClick={() => start(true)}
        >
          Run nonstop
        </button>
        <button
          className="btn"
          disabled={!s.running}
          onClick={() => command({ type: s.paused ? 'RESUME' : 'PAUSE' })}
        >
          {s.paused ? 'Resume' : 'Pause'}
        </button>
        <button className="btn warn" onClick={() => command({ type: 'STOP' })}>
          Stop
        </button>
        <button
          className="btn"
          disabled={s.running}
          onClick={() => command({ type: 'WORKCELL_RESET' })}
        >
          Reset cell
        </button>
        <button
          className="btn"
          title="Open these instructions as your own copy"
          onClick={() => {
            const mine = useScriptStore.getState().drafts[layout.id];
            if (
              mine &&
              mine.text !== layout.script &&
              !window.confirm('Replace the instructions you have open for this cell?')
            )
              return;
            edit(layout.id, { name: `My ${layout.name}`, text: layout.script ?? '' }, layout);
            setJobTab('script');
          }}
        >
          Edit instructions
        </button>
        <span className="lab" role="status">
          {s.running && !own
            ? 'Your own instructions are running.'
            : running
              ? `Running, ${fmt(s.cycleSeconds, 0)} s`
              : own && s.lastCycleSeconds !== null
                ? `Finished in ${fmt(s.lastCycleSeconds, 1)} s`
                : ''}
          {own && s.products && ` · ${s.products.done} of ${s.products.total} finished`}
          {own && s.cycles > 1 && ` · ${s.cycles} cycles`}
        </span>
      </div>
      {own && s.error && (
        <div className="seq-error" role="alert">
          {s.error.message}
        </div>
      )}
      <div className="prog-table">
        <table>
          <thead>
            <tr>
              <th>Robot</th>
              <th>Job</th>
              <th>Now</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {layout.robots.map((r) => {
              const p = programs.get(r.id);
              return (
                <tr
                  key={r.id}
                  className={r.id === active ? 'pc' : ''}
                  onClick={() => selectRobot(r.id)}
                >
                  <td>{r.name}</td>
                  <td>
                    {r.role}
                    <span className="lab"> · {TOOL_LABEL[r.tool ?? 'gripper']}</span>
                  </td>
                  <td className="detail">{now(p)}</td>
                  <td>
                    <Status status={p?.status ?? 'idle'} />
                  </td>
                </tr>
              );
            })}
            {line && (
              <tr>
                <td>Line</td>
                <td>Moves the products</td>
                <td className="detail">{now(line)}</td>
                <td>
                  <Status status={line.status} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type Program = ReturnType<typeof useRobotStore.getState>['script']['programs'][number];

const now = (p: Program | undefined) =>
  !p || p.status === 'idle' || p.status === 'done'
    ? '–'
    : p.waitingFor
      ? `Waiting for ${p.waitingFor}`
      : p.text;

const TONE = { running: 'active', done: 'done', error: 'error' } as Record<string, string>;

function Status({ status }: { status: Program['status'] }) {
  return <span className={`st st-${TONE[status] ?? 'idle'}`}>{PROGRAM_STATUS[status]}</span>;
}
