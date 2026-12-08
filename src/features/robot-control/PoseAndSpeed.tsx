import { Card } from '../../components/ui/Panel';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { degArrayToRad } from '../../utils/units';

export function PoseAndSpeed() {
  const command = useCommand();
  const zero = useRobotStore((s) => s.definition.poses.zero);
  const speed = useRobotStore((s) => s.speedOverride);
  const state = useRobotStore((s) => s.state);
  const profile = useRobotStore((s) => s.profile);
  return (
    <Card title="Poses and motion">
      <div className="row spread" style={{ marginBottom: 8 }}>
        <span className="lab">Profile</span>
        <div className="seg small" role="group" aria-label="Motion profile">
          {(
            [
              ['scurve', 'S-curve'],
              ['trapezoid', 'Trapezoid'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              className={profile === k ? 'on' : ''}
              aria-pressed={profile === k}
              onClick={() => command({ type: 'SET_PROFILE', profile: k })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <button className="btn" onClick={() => command({ type: 'HOME' })}>
          Home
        </button>
        <button className="btn" onClick={() => command({ type: 'READY' })}>
          Ready
        </button>
        <button
          className="btn"
          onClick={() => command({ type: 'MOVE_J', target: degArrayToRad(zero), label: 'Zero' })}
        >
          Zero
        </button>
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        {state === 'paused' ? (
          <button className="btn" onClick={() => command({ type: 'RESUME' })}>
            Resume
          </button>
        ) : (
          <button className="btn" onClick={() => command({ type: 'PAUSE' })}>
            Pause
          </button>
        )}
        <button className="btn warn" onClick={() => command({ type: 'STOP' })}>
          Stop
        </button>
      </div>
      <div style={{ marginTop: 12 }}>
        <div className="row spread">
          <label className="lab" htmlFor="speed">
            Speed override
          </label>
          <b>{Math.round(speed * 100)}%</b>
        </div>
        <input
          id="speed"
          type="range"
          min={5}
          max={100}
          value={Math.round(speed * 100)}
          onChange={(e) => command({ type: 'SET_SPEED', value: Number(e.target.value) / 100 })}
        />
      </div>
    </Card>
  );
}

export function GripperControl() {
  const command = useCommand();
  const opening = useThrottledRobot((s) => s.gripper.opening, 20);
  const stroke = useRobotStore((s) => s.definition.gripper.strokeMm);
  return (
    <Card title="Gripper" hint={`two-finger parallel, 0–${stroke} mm`}>
      <div className="row">
        <button className="btn" onClick={() => command({ type: 'GRIPPER', action: 'open' })}>
          Open
        </button>
        <button className="btn" onClick={() => command({ type: 'GRIPPER', action: 'close' })}>
          Close
        </button>
        <span className="lab">{opening.toFixed(0)} mm</span>
      </div>
    </Card>
  );
}
