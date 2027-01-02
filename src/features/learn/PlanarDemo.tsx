import { useMemo, useRef, useState } from 'react';
import { illustrativeArm } from '../../data/robots/illustrative-6axis';
import { planarArm, planarForward, planarInverse } from '../../simulation/kinematics/planar';
import { clamp, degToRad, radToDeg } from '../../utils/units';

const J2 = illustrativeArm.joints[1];
const J3 = illustrativeArm.joints[2];
const W = 860;
const H = 860;
const X0 = 90;
const Z0 = 830;
const sx = (x: number) => X0 + x;
const sz = (z: number) => Z0 - z;

/**
 * Side view of the arm with two joints. Move the sliders (forward kinematics) or drag the wrist
 * (inverse kinematics); both directions use the real link lengths of the 3D robot.
 */
export function PlanarDemo() {
  const arm = useMemo(() => planarArm(illustrativeArm), []);
  const [q, setQ] = useState<[number, number]>([degToRad(10), degToRad(40)]);
  const [refused, setRefused] = useState<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const { elbow, wrist } = planarForward(arm, q[0], q[1]);
  const [x, z] = wrist;

  const reachFor = (tx: number, tz: number) => {
    const s = planarInverse(arm, tx, tz);
    if (!s) return setRefused('Out of reach: no pair of angles puts the wrist there.');
    const [a, b] = s.map(radToDeg);
    if (a < J2.minDeg || a > J2.maxDeg || b < J3.minDeg || b > J3.maxDeg)
      return setRefused('A joint limit blocks this position.');
    setRefused(null);
    setQ(s);
  };
  const toArm = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * W - X0,
      Z0 - ((e.clientY - r.top) / r.height) * H,
    ] as const;
  };
  const slider = (i: 0 | 1, joint: typeof J2, lo: number, hi: number) => (
    <label className="demo-slider">
      <span>
        {joint.id} {joint.name.toLowerCase()} <b>{radToDeg(q[i]).toFixed(0)}°</b>
      </span>
      <input
        type="range"
        min={lo}
        max={hi}
        value={Math.round(radToDeg(q[i]))}
        onChange={(e) => {
          const v = degToRad(Number(e.target.value));
          setRefused(null);
          setQ((p) => (i === 0 ? [v, p[1]] : [p[0], v]));
        }}
      />
    </label>
  );

  return (
    <figure className="demo">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Side view of the arm. Wrist at X ${x.toFixed(0)}, Z ${z.toFixed(0)} millimetres.`}
        onPointerMove={(e) => dragging.current && reachFor(...toArm(e))}
        onPointerUp={() => (dragging.current = false)}
      >
        <circle
          cx={sx(arm.shoulder[0])}
          cy={sz(arm.shoulder[1])}
          r={arm.upper + arm.fore}
          className="demo-reach"
        />
        <line x1={0} x2={W} y1={Z0} y2={Z0} className="demo-floor" />
        <line x1={sx(x)} x2={sx(x)} y1={sz(z)} y2={Z0} className="demo-dim" />
        <line x1={sx(0)} x2={sx(x)} y1={sz(z)} y2={sz(z)} className="demo-dim" />
        <path d={`M${sx(-70)} ${Z0} L${sx(-45)} ${sz(330)} H${sx(95)} L${sx(70)} ${Z0}Z`} />
        <polyline
          points={[arm.shoulder, elbow, wrist].map((p) => `${sx(p[0])},${sz(p[1])}`).join(' ')}
          className="demo-links"
        />
        <circle cx={sx(arm.shoulder[0])} cy={sz(arm.shoulder[1])} r={26} className="demo-joint" />
        <circle cx={sx(elbow[0])} cy={sz(elbow[1])} r={22} className="demo-joint" />
        <circle
          cx={sx(x)}
          cy={sz(z)}
          r={30}
          className="demo-wrist"
          tabIndex={0}
          role="slider"
          aria-label="Wrist position, arrow keys move it"
          aria-valuetext={`X ${x.toFixed(0)}, Z ${z.toFixed(0)} mm`}
          aria-valuenow={Math.round(x)}
          onPointerDown={(e) => {
            dragging.current = true;
            svg.current!.setPointerCapture(e.pointerId);
          }}
          onKeyDown={(e) => {
            const d = {
              ArrowLeft: [-10, 0],
              ArrowRight: [10, 0],
              ArrowUp: [0, 10],
              ArrowDown: [0, -10],
            }[e.key];
            if (!d) return;
            e.preventDefault();
            reachFor(x + d[0], z + d[1]);
          }}
        />
        <text x={sx(arm.shoulder[0]) - 90} y={sz(arm.shoulder[1]) + 10}>
          J2
        </text>
        <text x={sx(elbow[0]) - 20} y={sz(elbow[1]) - 40}>
          J3
        </text>
      </svg>
      <figcaption>
        <p>
          <b>Forward.</b> Set the angles and the wrist goes where they lead.
        </p>
        {slider(0, J2, clamp(J2.minDeg, -60, 0), clamp(J2.maxDeg, 0, 120))}
        {slider(1, J3, clamp(J3.minDeg, -90, 0), clamp(J3.maxDeg, 0, 150))}
        <p>
          <b>Inverse.</b> Drag the orange wrist, and the angles are worked out for you.
        </p>
        <dl className="kv">
          <dt>Wrist X</dt>
          <dd>{x.toFixed(0)} mm</dd>
          <dt>Wrist Z</dt>
          <dd>{z.toFixed(0)} mm</dd>
        </dl>
        <p className="demo-refused" role="status">
          {refused}
        </p>
      </figcaption>
    </figure>
  );
}
