import { useRef, useState } from 'react';
import { Card } from '../../components/ui/Panel';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { useUiStore } from '../../store/uiStore';
import { degToRad, radToDeg } from '../../utils/units';

const HOLD_DELAY_MS = 280;

function JointJogRow({ index, stepDeg }: { index: number; stepDeg: number }) {
  const joint = useRobotStore((s) => s.definition.joints[index]);
  const q = useThrottledRobot((s) => s.q[index], 20);
  const selected = useUiStore((s) => s.selectedJoint === index);
  const selectJoint = useUiStore((s) => s.selectJoint);
  const command = useCommand();
  const [dragValue, setDragValue] = useState<number | null>(null);
  const hold = useRef<{ timer: number; continuous: boolean } | null>(null);
  const deg = dragValue ?? radToDeg(q);

  const press = (direction: 1 | -1) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    selectJoint(index);
    const h = {
      continuous: false,
      timer: window.setTimeout(() => {
        h.continuous = command({ type: 'JOG_START', joint: index, direction }).ok;
      }, HOLD_DELAY_MS),
    };
    hold.current = h;
  };

  const release = (direction: 1 | -1) => () => {
    const h = hold.current;
    if (!h) return;
    clearTimeout(h.timer);
    hold.current = null;
    if (h.continuous) command({ type: 'JOG_STOP' });
    else command({ type: 'JOG_JOINT', joint: index, delta: degToRad(direction * stepDeg) });
  };

  const cancel = () => {
    if (!hold.current) return;
    clearTimeout(hold.current.timer);
    if (hold.current.continuous) command({ type: 'JOG_STOP' });
    hold.current = null;
  };

  return (
    <div className={`jrow${selected ? ' sel' : ''}`}>
      <span className="jl">{joint.id}</span>
      <div className="mid">
        <div className="top">
          <span>{joint.name}</span>
          <b>{deg.toFixed(1)}°</b>
        </div>
        <input
          type="range"
          id={`joint-${joint.id}`}
          aria-label={`${joint.id} angle in degrees`}
          min={joint.minDeg}
          max={joint.maxDeg}
          step={0.1}
          value={deg}
          onPointerDown={() => selectJoint(index)}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (command({ type: 'SET_JOINT', joint: index, value: degToRad(v) }).ok)
              setDragValue(v);
            else setDragValue(null);
          }}
          onPointerUp={() => setDragValue(null)}
          onBlur={() => setDragValue(null)}
        />
      </div>
      {([-1, 1] as const).map((d) => (
        <button
          key={d}
          className="jb"
          aria-label={`${joint.id} ${d > 0 ? 'plus' : 'minus'}`}
          onPointerDown={press(d)}
          onPointerUp={release(d)}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
        >
          {d > 0 ? '+' : '−'}
        </button>
      ))}
    </div>
  );
}

export function JointJogPanel() {
  const count = useRobotStore((s) => s.definition.joints.length);
  const [step, setStep] = useState(5);
  return (
    <Card title="Joint jog" hint="tap for a step, hold to jog">
      {Array.from({ length: count }, (_, i) => (
        <JointJogRow key={i} index={i} stepDeg={step} />
      ))}
      <div className="row">
        <label className="lab" htmlFor="jog-step">
          Step
        </label>
        <select id="jog-step" value={step} onChange={(e) => setStep(Number(e.target.value))}>
          {[1, 5, 15].map((v) => (
            <option key={v} value={v}>
              {v}°
            </option>
          ))}
        </select>
      </div>
    </Card>
  );
}
