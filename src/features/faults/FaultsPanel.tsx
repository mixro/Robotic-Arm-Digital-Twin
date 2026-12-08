import { useState } from 'react';
import { FAULTS, type InjectableFault } from '../../simulation/safety/faults';
import { useRobotStore } from '../../store/robotStore';
import { useCommand } from '../../store/useCommand';
import { useUiStore } from '../../store/uiStore';

const INJECTABLE: InjectableFault[] = ['encoder', 'following-error', 'overtemp', 'part-slip'];

/** Active faults with their remedy, collision checking, and fault injection for testing. */
export function FaultsPanel() {
  const command = useCommand();
  const def = useRobotStore((s) => s.definition);
  const faults = useRobotStore((s) => s.faults);
  const armed = useRobotStore((s) => s.armedFaults);
  const collision = useRobotStore((s) => s.collisionChecking);
  const derated = useRobotStore((s) => s.derated);
  const showToast = useUiStore((s) => s.showToast);
  const [kind, setKind] = useState<InjectableFault>('following-error');
  const [joint, setJoint] = useState(1);
  const spec = FAULTS[kind];

  const reset = () => {
    if (command({ type: 'RESET' }).ok) showToast('Faults acknowledged. Robot ready.', 'ok');
  };

  return (
    <section className="faults">
      <div className="fault-cols">
        <div>
          <div className="row spread">
            <h2>
              Active faults <span>· {faults.length || 'none'}</span>
            </h2>
            <button className="btn" disabled={!faults.length} onClick={reset}>
              Acknowledge &amp; reset
            </button>
          </div>
          <div className="fault-list" role="list">
            {faults.map((f) => (
              <div key={f.id} role="listitem" className={`fault ${f.severity}`}>
                <div className="row spread">
                  <b>
                    <span className="code">{f.code}</span> {f.title}
                  </b>
                  <span className="lab">{f.time.toFixed(1)} s</span>
                </div>
                <div>{f.detail}</div>
                <div className="lab">Remedy: {f.remedy}</div>
              </div>
            ))}
            {!faults.length && (
              <p className="note">
                No faults. Collisions, injected faults and warnings appear here with a remedy.
              </p>
            )}
          </div>
        </div>
        <div>
          <h2>Safety and testing</h2>
          <label className="row check">
            <input
              type="checkbox"
              checked={collision}
              onChange={(e) => command({ type: 'SET_COLLISION_CHECK', enabled: e.target.checked })}
            />
            Collision checking (arm, held part, stands, floor)
          </label>
          {derated && <p className="note warnline">Speed derated to 25% (over-temperature).</p>}
          <div className="row" style={{ marginTop: 8 }}>
            <select
              aria-label="Fault to inject"
              value={kind}
              onChange={(e) => setKind(e.target.value as InjectableFault)}
            >
              {INJECTABLE.map((k) => (
                <option key={k} value={k}>
                  {FAULTS[k].code} {FAULTS[k].title}
                </option>
              ))}
            </select>
            {spec.perJoint && (
              <select
                aria-label="Joint"
                value={joint}
                onChange={(e) => setJoint(Number(e.target.value))}
              >
                {def.joints.map((j, i) => (
                  <option key={j.id} value={i}>
                    {j.id}
                  </option>
                ))}
              </select>
            )}
            <button
              className="btn warn"
              onClick={() =>
                command({
                  type: 'INJECT_FAULT',
                  kind,
                  joint: spec.perJoint ? joint : undefined,
                })
              }
            >
              Inject
            </button>
          </div>
          <p className="note">{spec.description}</p>
          {armed.length > 0 && (
            <div className="armed">
              <span className="lab">Armed, waiting for trigger:</span>
              {armed.map((a) => (
                <span key={a.id} className="chip on">
                  {FAULTS[a.kind].code}
                  {a.joint !== undefined ? ` ${def.joints[a.joint].id}` : ''}
                  <button
                    className="x"
                    aria-label={`Disarm ${FAULTS[a.kind].title}`}
                    onClick={() => command({ type: 'DISARM_FAULT', id: a.id })}
                  >
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Red banner over the 3D view while the controller is faulted, so it is seen even with panels hidden. */
export function FaultBanner() {
  const state = useRobotStore((s) => s.state);
  const fault = useRobotStore((s) => s.faults.find((f) => f.severity === 'fault'));
  const command = useCommand();
  if (state !== 'fault' || !fault) return null;
  return (
    <div className="fault-banner" role="alert">
      <b>
        {fault.code} {fault.title}
      </b>
      <span>{fault.detail}</span>
      <button className="btn" onClick={() => command({ type: 'RESET' })}>
        Reset
      </button>
    </div>
  );
}
