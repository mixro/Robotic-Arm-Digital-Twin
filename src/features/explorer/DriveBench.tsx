import { GEAR_RATIO } from './departments';

export const MAX_RPM = 6000;
const MOTOR_TORQUE = 1.2;
const EFFICIENCY = 0.8;

/** What the gear does to speed and force, with the motor speed under the student's control. */
export function DriveBench({ rpm, onRpm }: { rpm: number; onRpm: (v: number) => void }) {
  const out = rpm / GEAR_RATIO;
  return (
    <section className="bench">
      <h3>Try the gear</h3>
      <label>
        <span>
          Motor speed <b>{rpm} turns/min</b>
        </span>
        <input
          type="range"
          min={0}
          max={MAX_RPM}
          step={100}
          value={rpm}
          onChange={(e) => onRpm(Number(e.target.value))}
        />
      </label>
      <dl className="kv">
        <dt>Joint speed, motor ÷ {GEAR_RATIO}</dt>
        <dd>
          {out.toFixed(0)} turns/min, {(out * 6).toFixed(0)}°/s
        </dd>
        <dt>Motor torque</dt>
        <dd>{MOTOR_TORQUE} N·m</dd>
        <dt>
          Joint torque, × {GEAR_RATIO} × {EFFICIENCY}
        </dt>
        <dd>{(MOTOR_TORQUE * GEAR_RATIO * EFFICIENCY).toFixed(0)} N·m</dd>
      </dl>
      <p className="note">
        The gear loses about 20% to friction. The animation is 50 times slower than the real motor.
      </p>
    </section>
  );
}
