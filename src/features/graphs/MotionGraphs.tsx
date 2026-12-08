import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { HISTORY_SECONDS, motionHistory, type MotionSample } from '../../store/motionHistory';
import { useRobotStore } from '../../store/robotStore';
import { radToDeg } from '../../utils/units';

type Measure = 'position' | 'velocity' | 'acceleration';

const MEASURES: { id: Measure; label: string; unit: string }[] = [
  { id: 'position', label: 'Position', unit: '°' },
  { id: 'velocity', label: 'Velocity', unit: '°/s' },
  { id: 'acceleration', label: 'Acceleration', unit: '°/s²' },
];

/** Categorical series colours for J1..J6 on the dark panel (validated: CVD ΔE ≥ 10, ≥ 3:1). */
export const JOINT_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'];

const MUTED = '#98a2ae';
const GRID = '#262c33';
const PAD = { l: 52, r: 10, t: 8, b: 20 };

const valueOf = (s: MotionSample, m: Measure, j: number) =>
  radToDeg(m === 'position' ? s.q[j] : m === 'velocity' ? s.qd[j] : s.qdd[j]);

function niceStep(span: number, target = 4): number {
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

interface Hover {
  x: number;
  sample: MotionSample;
}

/**
 * Joint motion over the last 10 s of simulated time: one line per joint, one quantity at a time
 * (a single y axis). With one joint selected its limits are drawn as dashed lines.
 */
export function MotionGraphs() {
  const def = useRobotStore((s) => s.definition);
  const [measure, setMeasure] = useState<Measure>('velocity');
  const [shown, setShown] = useState<boolean[]>(() => def.joints.map(() => true));
  const [frozen, setFrozen] = useState(false);
  const [hover, setHover] = useState<Hover | null>(null);
  const [peaks, setPeaks] = useState<number[]>(() => def.joints.map(() => 0));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<{ data: MotionSample[]; t0: number; t1: number; y0: number; y1: number }>(
    null,
  );
  const unit = MEASURES.find((m) => m.id === measure)!.unit;
  const single = shown.filter(Boolean).length === 1 ? shown.indexOf(true) : -1;

  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) return;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const data = frozen && frameRef.current ? frameRef.current.data : [...motionHistory()];
      const t1 = data.length ? data[data.length - 1].t : 0;
      const t0 = t1 - HISTORY_SECONDS;
      const visible = data.filter((s) => s.t >= t0);

      // y range from the data, widened to include the limits when one joint is selected
      let y0 = Infinity;
      let y1 = -Infinity;
      const nextPeaks = def.joints.map(() => 0);
      for (const s of visible) {
        def.joints.forEach((_, j) => {
          const v = valueOf(s, measure, j);
          nextPeaks[j] = Math.max(nextPeaks[j], Math.abs(v));
          if (!shown[j]) return;
          y0 = Math.min(y0, v);
          y1 = Math.max(y1, v);
        });
      }
      const limits: number[] = [];
      if (single >= 0) {
        const jd = def.joints[single];
        if (measure === 'position') limits.push(jd.minDeg, jd.maxDeg);
        else if (measure === 'velocity') limits.push(-jd.maxVelDegS, jd.maxVelDegS);
        else limits.push(-jd.maxAccDegS2, jd.maxAccDegS2);
        y0 = Math.min(y0, ...limits);
        y1 = Math.max(y1, ...limits);
      }
      if (!Number.isFinite(y0)) {
        y0 = -1;
        y1 = 1;
      }
      if (y1 - y0 < 1) {
        const mid = (y0 + y1) / 2;
        y0 = mid - 0.5;
        y1 = mid + 0.5;
      }
      const step = niceStep(y1 - y0);
      y0 = Math.floor(y0 / step) * step;
      y1 = Math.ceil(y1 / step) * step;
      frameRef.current = { data, t0, t1, y0, y1 };

      const pw = w - PAD.l - PAD.r;
      const ph = h - PAD.t - PAD.b;
      const X = (t: number) => PAD.l + ((t - t0) / HISTORY_SECONDS) * pw;
      const Y = (v: number) => PAD.t + (1 - (v - y0) / (y1 - y0)) * ph;

      // grid and axes (recessive)
      ctx.font = '11px "IBM Plex Sans", system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 1;
      for (let v = y0; v <= y1 + step / 2; v += step) {
        ctx.strokeStyle = Math.abs(v) < step / 1000 ? '#3a424c' : GRID;
        ctx.beginPath();
        ctx.moveTo(PAD.l, Math.round(Y(v)) + 0.5);
        ctx.lineTo(w - PAD.r, Math.round(Y(v)) + 0.5);
        ctx.stroke();
        ctx.fillStyle = MUTED;
        ctx.textAlign = 'right';
        ctx.fillText(`${+v.toFixed(2)}`, PAD.l - 6, Y(v));
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let k = 0; k <= HISTORY_SECONDS; k += 2) {
        ctx.fillStyle = MUTED;
        ctx.fillText(
          k === HISTORY_SECONDS ? 'now' : `−${HISTORY_SECONDS - k} s`,
          X(t0 + k),
          h - PAD.b + 4,
        );
      }

      // limits of the single selected joint
      if (single >= 0) {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = JOINT_COLORS[single];
        ctx.globalAlpha = 0.7;
        for (const l of limits) {
          ctx.beginPath();
          ctx.moveTo(PAD.l, Y(l));
          ctx.lineTo(w - PAD.r, Y(l));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        ctx.fillStyle = MUTED;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`limit ${limits[1]} ${unit}`, w - PAD.r - 2, Y(limits[1]) - 2);
      }

      // series
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD.l, PAD.t, pw, ph);
      ctx.clip();
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      def.joints.forEach((_, j) => {
        if (!shown[j] || visible.length < 2) return;
        ctx.strokeStyle = JOINT_COLORS[j];
        ctx.beginPath();
        visible.forEach((s, i) => {
          const x = X(s.t);
          const y = Y(valueOf(s, measure, j));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      });
      ctx.restore();

      // hover crosshair
      if (hover) {
        ctx.strokeStyle = '#5b6672';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(hover.x) + 0.5, PAD.t);
        ctx.lineTo(Math.round(hover.x) + 0.5, h - PAD.b);
        ctx.stroke();
        def.joints.forEach((_, j) => {
          if (!shown[j]) return;
          const y = Y(valueOf(hover.sample, measure, j));
          ctx.fillStyle = JOINT_COLORS[j];
          ctx.strokeStyle = '#171b20';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(X(hover.sample.t), y, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      }
      setPeaks((prev) => (prev.every((p, i) => p === nextPeaks[i]) ? prev : nextPeaks));
    };
    draw();
    const id = setInterval(draw, 1000 / 15);
    return () => clearInterval(id);
  }, [def, measure, shown, frozen, hover, single, unit]);

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const f = frameRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (!f || !f.data.length || x < PAD.l) return setHover(null);
    const t = f.t0 + ((x - PAD.l) / (rect.width - PAD.l - PAD.r)) * HISTORY_SECONDS;
    let best = f.data[0];
    for (const s of f.data) if (Math.abs(s.t - t) < Math.abs(best.t - t)) best = s;
    setHover({ x, sample: best });
  };

  const limitOf = (j: number) => {
    const jd = def.joints[j];
    return measure === 'velocity'
      ? jd.maxVelDegS
      : measure === 'acceleration'
        ? jd.maxAccDegS2
        : Math.max(Math.abs(jd.minDeg), Math.abs(jd.maxDeg));
  };

  return (
    <section className="graphs">
      <div className="row spread">
        <div className="seg small" role="group" aria-label="Quantity">
          {MEASURES.map((m) => (
            <button
              key={m.id}
              className={measure === m.id ? 'on' : ''}
              aria-pressed={measure === m.id}
              onClick={() => setMeasure(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="row" role="group" aria-label="Joints shown" style={{ gap: 4 }}>
          {def.joints.map((jd, j) => (
            <button
              key={jd.id}
              className={`chip${shown[j] ? ' on' : ''}`}
              aria-pressed={shown[j]}
              title="Click to show or hide; double-click to show only this joint"
              onClick={() => setShown((s) => s.map((v, i) => (i === j ? !v : v)))}
              onDoubleClick={() => setShown(def.joints.map((_, i) => i === j))}
            >
              <i style={{ background: JOINT_COLORS[j] }} />
              {jd.id}
            </button>
          ))}
          {single >= 0 && (
            <span className="graph-hint">dashed: {def.joints[single].id} limits</span>
          )}
          <button className="mini" onClick={() => setShown(def.joints.map(() => true))}>
            All
          </button>
          <button
            className={`mini${frozen ? ' on' : ''}`}
            aria-pressed={frozen}
            onClick={() => setFrozen((f) => !f)}
          >
            {frozen ? 'Resume' : 'Freeze'}
          </button>
        </div>
      </div>
      <div className="graph-body">
        <div className="graph-plot" ref={wrapRef}>
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={`Joint ${measure} over the last ${HISTORY_SECONDS} seconds`}
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
          {hover && (
            <div
              className="graph-tip"
              style={{
                left: Math.min(hover.x + 12, (wrapRef.current?.clientWidth ?? 0) - 150),
              }}
            >
              <b>t {hover.sample.t.toFixed(2)} s</b>
              {def.joints.map((jd, j) =>
                shown[j] ? (
                  <div key={jd.id}>
                    <i style={{ background: JOINT_COLORS[j] }} />
                    {jd.id}
                    <span>
                      {valueOf(hover.sample, measure, j).toFixed(1)} {unit}
                    </span>
                  </div>
                ) : null,
              )}
            </div>
          )}
        </div>
        <table className="peaks">
          <caption className="sr">Peak values in the window</caption>
          <thead>
            <tr>
              <th>Axis</th>
              <th>Peak |{unit}|</th>
              <th
                title={`Peak in the last ${HISTORY_SECONDS} s against the joint's ${measure === 'position' ? 'largest angle' : `maximum ${measure}`} (before speed override)`}
              >
                Use
              </th>
            </tr>
          </thead>
          <tbody>
            {def.joints.map((jd, j) => {
              const use = peaks[j] / limitOf(j);
              return (
                <tr key={jd.id}>
                  <td>
                    <i className="sw" style={{ background: JOINT_COLORS[j] }} />
                    {jd.id}
                  </td>
                  <td>{peaks[j].toFixed(measure === 'acceleration' ? 0 : 1)}</td>
                  <td className={use > 0.95 ? 'warnline' : ''}>{Math.round(use * 100)}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
