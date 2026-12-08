import { Suspense, useEffect, useState } from 'react';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore, type CameraPreset } from '../../store/uiStore';
import { RobotScene } from '../../three/RobotScene';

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

export function Viewport() {
  const def = useRobotStore((s) => s.definition);
  const { showTrace, showFrames, showPath, toggleTrace, toggleFrames, togglePath, setCamera } =
    useUiStore();
  return (
    <section id="view" aria-label="3D simulation viewport">
      <Suspense fallback={<p className="hud">Loading 3D scene…</p>}>
        <RobotScene />
      </Suspense>
      <div className="hud">
        Illustrative model · about {def.reachMm} mm reach · drag to orbit, click a part to inspect
      </div>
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
      </div>
      <Toast />
    </section>
  );
}
