import { useState } from 'react';
import { Card } from '../../components/ui/Panel';
import { useRobotStore } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { degToRad, radToDeg } from '../../utils/units';

const FIELDS = ['X mm', 'Y mm', 'Z mm', 'A °', 'B °', 'C °'] as const;

const currentPose = () => {
  const { position, orientation } = useRobotStore.getState().tcp;
  return [...position, ...orientation.map(radToDeg)].map((v) =>
    Math.abs(v) < 0.05 ? '0' : v.toFixed(1),
  );
};

/** Type a TCP target (base frame) and move there through inverse kinematics. */
export function MoveToPose() {
  const command = useCommand();
  const [values, setValues] = useState<string[]>(currentPose);
  const numbers = values.map(Number);
  const valid = values.every((v) => v.trim() !== '' && Number.isFinite(Number(v)));

  const go = (motion: 'PTP' | 'LIN') => {
    if (!valid) return;
    command({
      motion,
      type: 'MOVE_TO_POSE',
      position: [numbers[0], numbers[1], numbers[2]],
      orientation: [degToRad(numbers[3]), degToRad(numbers[4]), degToRad(numbers[5])],
      label: `X ${numbers[0]} Y ${numbers[1]} Z ${numbers[2]}`,
    });
  };

  return (
    <Card title="Move to pose" hint="base frame">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go('PTP');
        }}
      >
        <div className="posegrid">
          {FIELDS.map((label, i) => (
            <label key={label}>
              <small>{label}</small>
              <input
                id={`pose-${i}`}
                inputMode="decimal"
                value={values[i]}
                aria-invalid={!Number.isFinite(Number(values[i])) || values[i].trim() === ''}
                onChange={(e) => setValues((v) => v.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </label>
          ))}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button type="submit" className="btn pri" disabled={!valid} title="Joint-space move">
            Move PTP
          </button>
          <button
            type="button"
            className="btn"
            disabled={!valid}
            onClick={() => go('LIN')}
            title="Straight-line move"
          >
            Move LIN
          </button>
          <button type="button" className="btn" onClick={() => setValues(currentPose())}>
            Current TCP
          </button>
        </div>
      </form>
    </Card>
  );
}
