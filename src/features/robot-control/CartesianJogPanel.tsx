import { useRef, useState } from 'react';
import { Card } from '../../components/ui/Panel';
import type { CartesianAxis, CartesianFrame } from '../../simulation/motion/types';
import { useCommand } from '../../store/useCommand';
import { degToRad } from '../../utils/units';

const HOLD_DELAY_MS = 280;
const AXES: { axis: CartesianAxis; label: string }[] = [
  { axis: 'x', label: 'X' },
  { axis: 'y', label: 'Y' },
  { axis: 'z', label: 'Z' },
  { axis: 'rz', label: 'A · Rz' },
  { axis: 'ry', label: 'B · Ry' },
  { axis: 'rx', label: 'C · Rx' },
];
const STEPS = [
  { mm: 5, deg: 2 },
  { mm: 20, deg: 5 },
  { mm: 50, deg: 15 },
];

export function CartesianJogPanel() {
  const command = useCommand();
  const [frame, setFrame] = useState<CartesianFrame>('base');
  const [stepIndex, setStepIndex] = useState(1);
  const hold = useRef<{ timer: number; continuous: boolean } | null>(null);
  const step = STEPS[stepIndex];

  const press =
    (axis: CartesianAxis, direction: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      const h = {
        continuous: false,
        timer: window.setTimeout(() => {
          h.continuous = command({ type: 'CART_JOG_START', axis, direction, frame }).ok;
        }, HOLD_DELAY_MS),
      };
      hold.current = h;
    };

  const release = (axis: CartesianAxis, direction: 1 | -1) => () => {
    const h = hold.current;
    if (!h) return;
    clearTimeout(h.timer);
    hold.current = null;
    if (h.continuous) {
      command({ type: 'JOG_STOP' });
      return;
    }
    const linear = axis === 'x' || axis === 'y' || axis === 'z';
    const delta = direction * (linear ? step.mm : degToRad(step.deg));
    command({ type: 'JOG_CARTESIAN', axis, delta, frame });
  };

  const cancel = () => {
    if (!hold.current) return;
    clearTimeout(hold.current.timer);
    if (hold.current.continuous) command({ type: 'JOG_STOP' });
    hold.current = null;
  };

  return (
    <Card title="Cartesian jog" hint="solved by inverse kinematics">
      <div className="row" style={{ marginBottom: 8 }}>
        <div className="seg small" role="group" aria-label="Jog frame">
          {(['base', 'tool'] as const).map((f) => (
            <button
              key={f}
              className={frame === f ? 'on' : ''}
              aria-pressed={frame === f}
              onClick={() => setFrame(f)}
            >
              {f === 'base' ? 'Base frame' : 'Tool frame'}
            </button>
          ))}
        </div>
      </div>
      <div className="cgrid">
        {AXES.map(({ axis, label }) => (
          <div className="ax" key={axis}>
            {([-1, 1] as const).map((d) => (
              <button
                key={d}
                aria-label={`${label} ${d > 0 ? 'plus' : 'minus'}`}
                onPointerDown={press(axis, d)}
                onPointerUp={release(axis, d)}
                onPointerCancel={cancel}
                onLostPointerCapture={cancel}
              >
                {d > 0 ? '+' : '−'}
              </button>
            ))}
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <label className="lab" htmlFor="cart-step">
          Step
        </label>
        <select
          id="cart-step"
          value={stepIndex}
          onChange={(e) => setStepIndex(Number(e.target.value))}
        >
          {STEPS.map((s, i) => (
            <option key={i} value={i}>
              {s.mm} mm / {s.deg}°
            </option>
          ))}
        </select>
      </div>
      <p className="note">
        Tap for a step, hold for a straight-line jog. Steps move in joint space until Milestone 3.
      </p>
    </Card>
  );
}
