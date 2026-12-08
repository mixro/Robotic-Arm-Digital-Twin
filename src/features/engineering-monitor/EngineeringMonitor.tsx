import { Card } from '../../components/ui/Panel';
import { limitUsage } from '../../simulation/kinematics/limits';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';
import { radToDeg } from '../../utils/units';
import { STATE_LABEL } from '../status-bar/StatusBar';

const MODE_LABEL = {
  manual: 'Manual',
  teach: 'Teach',
  auto: 'Automatic',
  simulation: 'Simulation',
} as const;

function ControllerCard() {
  const mode = useRobotStore((s) => s.mode);
  const state = useRobotStore((s) => s.state);
  const opening = useThrottledRobot((s) => s.gripper.opening, 10);
  const stroke = useRobotStore((s) => s.definition.gripper.strokeMm);
  const gripState = opening >= stroke - 0.5 ? 'Open' : opening <= 0.5 ? 'Closed' : 'Moving';
  return (
    <Card title="Controller">
      <dl className="kv">
        <dt>Mode</dt>
        <dd>{MODE_LABEL[mode]}</dd>
        <dt>Motion state</dt>
        <dd>{STATE_LABEL[state]}</dd>
        <dt>Active tool</dt>
        <dd>2-finger gripper</dd>
        <dt>Payload</dt>
        <dd>0.00 kg</dd>
        <dt>Gripper</dt>
        <dd>
          {gripState} {opening.toFixed(0)} mm
        </dd>
      </dl>
    </Card>
  );
}

function TcpReadout() {
  const position = useThrottledRobot((s) => s.tcp.position);
  const orientation = useThrottledRobot((s) => s.tcp.orientation);
  const j5 = useThrottledRobot((s) => radToDeg(s.q[4]));
  const nearSingular = Math.abs(j5) < 5;
  const cells: [string, number][] = [
    ['X mm', position[0]],
    ['Y mm', position[1]],
    ['Z mm', position[2]],
    ['A (Rz) °', radToDeg(orientation[0])],
    ['B (Ry) °', radToDeg(orientation[1])],
    ['C (Rx) °', radToDeg(orientation[2])],
  ];
  return (
    <Card title="Tool centre point" hint="base frame">
      <div className="tcp">
        {cells.map(([label, v]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{(Math.abs(v) < 0.05 ? 0 : v).toFixed(1)}</b>
          </div>
        ))}
      </div>
      <p className={`note${nearSingular ? ' warnline' : ''}`}>
        {nearSingular
          ? `Near wrist singularity: J5 = ${j5.toFixed(1)}°.`
          : `Forward kinematics, updated every step. Wrist margin J5 ${j5.toFixed(1)}°.`}
      </p>
    </Card>
  );
}

function JointTable() {
  const def = useRobotStore((s) => s.definition);
  const q = useThrottledRobot((s) => s.q);
  const qd = useThrottledRobot((s) => s.qd);
  return (
    <Card title="Joints">
      <table>
        <thead>
          <tr>
            <th>Axis</th>
            <th>Pos °</th>
            <th>Vel °/s</th>
            <th>Limit use</th>
          </tr>
        </thead>
        <tbody>
          {def.joints.map((j, i) => {
            const use = Math.min(1, limitUsage(def, i, q[i]));
            const vel = radToDeg(qd[i]);
            return (
              <tr key={j.id}>
                <td>{j.id}</td>
                <td>{radToDeg(q[i]).toFixed(1)}</td>
                <td>{Math.abs(vel) < 0.05 ? '0.0' : vel.toFixed(1)}</td>
                <td>
                  <div className="bar" title={`${Math.round(use * 100)}% of range`}>
                    <i
                      style={{
                        width: `${use * 100}%`,
                        background:
                          use > 0.9 ? 'var(--red)' : use > 0.75 ? 'var(--amb)' : 'var(--grn)',
                      }}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function ComponentInspector() {
  const def = useRobotStore((s) => s.definition);
  const part = useUiStore((s) => s.selectedPart);
  const link = def.links.find((l) => l.id === part);
  const joint =
    link && link.attachedTo >= 0 && link.id !== 'gripper' ? def.joints[link.attachedTo] : null;
  return (
    <section className="card comp">
      <h2>Component inspector</h2>
      {!link ? (
        <p className="note">Click any part of the robot in the viewport.</p>
      ) : (
        <>
          <h3>{link.name}</h3>
          <p>{link.description}</p>
          <dl className="kv">
            {joint ? (
              <>
                <dt>Joint</dt>
                <dd>
                  {joint.id} about local {joint.axis.toUpperCase()}
                </dd>
                <dt>Range</dt>
                <dd>
                  {joint.minDeg}° to +{joint.maxDeg}°
                </dd>
                <dt>Max speed</dt>
                <dd>{joint.maxVelDegS} °/s (demo)</dd>
                <dt>Drive</dt>
                <dd>Servo, reducer, encoder, brake</dd>
              </>
            ) : (
              <>
                <dt>Joint</dt>
                <dd>None, fixed to its parent</dd>
              </>
            )}
          </dl>
        </>
      )}
    </section>
  );
}

export function EngineeringMonitor() {
  return (
    <aside className="panel" id="mon" aria-label="Engineering monitor">
      <ControllerCard />
      <TcpReadout />
      <JointTable />
      <ComponentInspector />
    </aside>
  );
}
