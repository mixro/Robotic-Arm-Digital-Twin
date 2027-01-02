import { useState } from 'react';
import { profile, type ProfileKind } from '../../simulation/trajectory/profiles';

const W = 520;
const H = 130;
const N = 120;

const KINDS: { id: ProfileKind; label: string; text: string }[] = [
  {
    id: 'trapezoid',
    label: 'Trapezoid',
    text: 'Acceleration switches on and off at once. It is fast, but the jolts shake the arm and wear the gears.',
  },
  {
    id: 'scurve',
    label: 'S-curve',
    text: 'Acceleration builds up and fades out. The motion is smoother, and it needs a higher peak acceleration for the same time.',
  },
];

/** Velocity and acceleration of one move, from the same profile functions the robots use. */
export function ProfileChart() {
  const [kind, setKind] = useState<ProfileKind>('scurve');
  const pts = Array.from({ length: N + 1 }, (_, i) => profile(kind, i / N));
  // Both kinds share one scale, so switching compares them fairly.
  const line = (v: (p: (typeof pts)[number]) => number, max: number, mid: number, half: number) =>
    pts
      .map((p, i) => `${((i / N) * W).toFixed(1)},${(mid - (v(p) / max) * half).toFixed(1)}`)
      .join(' ');
  return (
    <figure className="profile">
      <div className="seg small" role="group" aria-label="Velocity profile">
        {KINDS.map((k) => (
          <button
            key={k.id}
            className={kind === k.id ? 'on' : ''}
            aria-pressed={kind === k.id}
            onClick={() => setKind(k.id)}
          >
            {k.label}
          </button>
        ))}
      </div>
      <div className="profile-plots">
        {(
          [
            ['Velocity', line((p) => p.ds, 1.5, H - 8, H - 20), H - 8],
            ['Acceleration', line((p) => p.dds, 11.5, H / 2, H / 2 - 6), H / 2],
          ] as const
        ).map(([name, points, zero]) => (
          <div key={name}>
            <span className="lab">{name} over time</span>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${name} of a ${kind} move`}>
              <line x1={0} x2={W} y1={zero} y2={zero} className="demo-floor" />
              <polyline points={points} className="profile-line" />
            </svg>
          </div>
        ))}
      </div>
      <figcaption>{KINDS.find((k) => k.id === kind)!.text}</figcaption>
    </figure>
  );
}
