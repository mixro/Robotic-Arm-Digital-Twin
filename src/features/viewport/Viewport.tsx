import { Suspense, useEffect, useState } from 'react';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore, type CameraPreset, type PanelId } from '../../store/uiStore';
import { RobotScene } from '../../three/RobotScene';
import { FaultBanner } from '../faults/FaultsPanel';

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'iso', label: 'Iso' },
  { id: 'front', label: 'Front' },
  { id: 'side', label: 'Side' },
  { id: 'top', label: 'Top' },
];

function Toast() {
  const toast = useUiStore((s) => s.toast);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!toast) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <div
      className={`toast${visible ? ' show' : ''}${toast?.kind === 'ok' ? ' ok' : ''}`}
      role="alert"
    >
      {toast?.message}
    </div>
  );
}

const PANEL_TOGGLES: { id: PanelId; label: string; title: string }[] = [
  { id: 'left', label: 'Controls', title: 'Show or hide the control panel (left)' },
  { id: 'bottom', label: 'Jobs & log', title: 'Show or hide the jobs and event log (bottom)' },
  { id: 'right', label: 'Monitor', title: 'Show or hide the engineering monitor (right)' },
];

/** Buttons to collapse the side and bottom panels, plus a focus mode (key F) that hides all. */
function PanelToggles() {
  const panels = useUiStore((s) => s.panels);
  const togglePanel = useUiStore((s) => s.togglePanel);
  const toggleFocus = useUiStore((s) => s.toggleFocus);
  const focused = !panels.left && !panels.right && !panels.bottom;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName))) return;
      toggleFocus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleFocus]);

  return (
    <div className="paneltools" role="group" aria-label="Panels">
      {PANEL_TOGGLES.map((p) => (
        <button
          key={p.id}
          className={`btn${panels[p.id] ? ' on' : ''}`}
          aria-pressed={panels[p.id]}
          title={p.title}
          onClick={() => togglePanel(p.id)}
        >
          {p.label}
        </button>
      ))}
      <button
        className={`btn${focused ? ' on' : ''}`}
        aria-pressed={focused}
        title="Hide every panel to give the 3D view the whole window (F)"
        onClick={toggleFocus}
      >
        {focused ? 'Show panels' : 'Focus view'}
      </button>
    </div>
  );
}

/** Always-visible switch between the one-robot and the two-robot cell. */
function CellSwitch() {
  const layoutId = useRobotStore((s) => s.layout.id);
  const loadLayout = useRobotStore((s) => s.loadLayout);
  const showToast = useUiStore((s) => s.showToast);
  const options = [
    { id: 'single', label: 'One robot' },
    { id: 'handover', label: 'Two robots' },
  ];
  return (
    <div className="seg small cellswitch" role="group" aria-label="Cell">
      {options.map((o) => (
        <button
          key={o.id}
          className={layoutId === o.id ? 'on' : ''}
          aria-pressed={layoutId === o.id}
          onClick={() => {
            const r = loadLayout(o.id);
            if (!r.ok) showToast(r.reason);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Viewport() {
  const def = useRobotStore((s) => s.definition);
  const robotCount = useRobotStore((s) => s.robots.length);
  const {
    showTrace,
    showFrames,
    showPath,
    showWorkspace,
    toggleTrace,
    toggleFrames,
    togglePath,
    toggleWorkspace,
    setCamera,
  } = useUiStore();
  return (
    <section id="view" aria-label="3D simulation viewport">
      <Suspense fallback={<p className="hud">Loading 3D scene…</p>}>
        <RobotScene />
      </Suspense>
      <div className="hud">
        Illustrative model · about {def.reachMm} mm reach ·{' '}
        {robotCount > 1
          ? `${robotCount} robots, click one to select it · drag to orbit`
          : 'drag to orbit, click a part to inspect'}
      </div>
      <div className="vbar">
        <PanelToggles />
        <CellSwitch />
        <div className="tools">
          {PRESETS.map((p) => (
            <button key={p.id} className="btn" onClick={() => setCamera(p.id)}>
              {p.label}
            </button>
          ))}
          <button
            className={`btn${showTrace ? ' on' : ''}`}
            aria-pressed={showTrace}
            onClick={toggleTrace}
          >
            Trace
          </button>
          <button
            className={`btn${showPath ? ' on' : ''}`}
            aria-pressed={showPath}
            onClick={togglePath}
          >
            Path
          </button>
          <button
            className={`btn${showFrames ? ' on' : ''}`}
            aria-pressed={showFrames}
            onClick={toggleFrames}
          >
            Frames
          </button>
          <button
            className={`btn${showWorkspace ? ' on' : ''}`}
            aria-pressed={showWorkspace}
            title="Wrist-centre working envelope"
            onClick={toggleWorkspace}
          >
            Workspace
          </button>
        </div>
      </div>
      <FaultBanner />
      <Toast />
    </section>
  );
}
