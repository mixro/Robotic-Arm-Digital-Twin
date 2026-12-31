import { TOOL_LABEL } from '../workcell/ActivityPanel';
import { Card } from '../../components/ui/Panel';
import { SINGULARITY_THRESHOLD } from '../../simulation/kinematics/ik';
import { limitUsage } from '../../simulation/kinematics/limits';
import { reachUsage } from '../../simulation/kinematics/workspace';
import { useRobotStore, useThrottledRobot } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';
import { fmt, radToDeg } from '../../utils/units';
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
  const target = useThrottledRobot((s) => s.gripper.target, 10);
  const stroke = useRobotStore((s) => s.definition.gripper.strokeMm);
  const tool = useRobotStore((s) => s.robots.find((r) => r.id === s.activeRobot)!.tool);
  const payload = useRobotStore((s) => s.payload);
  const faultCount = useRobotStore((s) => s.faults.length);
  const multi = useRobotStore((s) => s.robots.length > 1);
  const robotName = useRobotStore((s) => s.robots.find((r) => r.id === s.activeRobot)?.name);
  const derated = useRobotStore((s) => s.derated);
  const gripState = payload
    ? `Holding ${payload.name.toLowerCase()},`
    : opening >= stroke - 0.5
      ? 'Open'
      : opening <= 0.5
        ? 'Closed'
        : opening === target
          ? 'Stopped at'
          : 'Moving';
  return (
    <Card title="Controller" hint={multi ? robotName : undefined}>
      <dl className="kv">
        <dt>Mode</dt>
        <dd>{MODE_LABEL[mode]}</dd>
        <dt>Motion state</dt>
        <dd>{STATE_LABEL[state]}</dd>
        <dt>Active tool</dt>
        <dd>{TOOL_LABEL[tool]}</dd>
        <dt>Payload</dt>
        <dd>{payload ? `${payload.massKg.toFixed(2)} kg (${payload.name})` : '0.00 kg'}</dd>
        <dt>Faults</dt>
        <dd className={faultCount ? 'warnline' : ''}>
          {faultCount ? `${faultCount} active` : 'None'}
          {derated ? ' · derated' : ''}
        </dd>
        <dt>{tool === 'vacuum' ? 'Suction' : 'Gripper'}</dt>
        <dd>
          {tool === 'gripper'
            ? `${gripState} ${opening.toFixed(0)} mm`
            : payload
              ? `Holding ${payload.name.toLowerCase()}`
              : tool === 'vacuum'
                ? 'Off'
                : 'Not fitted'}
        </dd>
      </dl>
    </Card>
  );
}

function MotionCard() {
  const motion = useRobotStore((s) => s.activeMotion);
  const profile = useRobotStore((s) => s.profile);
  const progress = useThrottledRobot((s) => s.motionProgress, 15);
  const kind = motion
    ? motion.kind === 'linear'
      ? 'LIN (straight line)'
      : 'PTP (joint space)'
    : 'Idle';
  return (
    <Card title="Motion">
      <dl className="kv">
        <dt>Active move</dt>
        <dd>{kind}</dd>
        <dt>Profile</dt>
        <dd>{(motion?.plan.profile ?? profile) === 'scurve' ? 'S-curve' : 'Trapezoid'}</dd>
        <dt>Duration</dt>
        <dd>{motion ? `${fmt(motion.plan.duration, 2)} s` : '–'}</dd>
        {motion?.kind === 'linear' && (
          <>
            <dt>Path length</dt>
            <dd>{fmt(motion.plan.lengthMm, 0)} mm</dd>
          </>
        )}
      </dl>
      <div className="bar" style={{ marginTop: 8 }} title="Progress">
        <i style={{ width: `${(motion ? progress : 0) * 100}%`, background: 'var(--or)' }} />
      </div>
    </Card>
  );
}

function TcpReadout() {
  const position = useThrottledRobot((s) => s.tcp.position);
  const orientation = useThrottledRobot((s) => s.tcp.orientation);
  const w = useThrottledRobot((s) => s.manipulability);
  const lastIk = useRobotStore((s) => s.lastIk);
  const def = useRobotStore((s) => s.definition);
  const q = useThrottledRobot((s) => s.q, 5);
  const reach = reachUsage(def, q);
  const nearSingular = w < SINGULARITY_THRESHOLD;
  const quality = Math.min(1, w / 0.05);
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
            <b>{fmt(v)}</b>
          </div>
        ))}
      </div>
      <div className="row spread" style={{ marginTop: 10 }}>
        <span className="lab">Manipulability</span>
        <b className={nearSingular ? 'warnline' : ''}>{w.toFixed(4)}</b>
      </div>
      <div className="bar" title="Distance from a singularity">
        <i
          style={{
            width: `${quality * 100}%`,
            background: nearSingular ? 'var(--red)' : quality < 0.3 ? 'var(--amb)' : 'var(--grn)',
          }}
        />
      </div>
      <div className="row spread" style={{ marginTop: 10 }}>
        <span className="lab" title="Wrist centre between the inner (0%) and outer (100%) boundary">
          Reach used
        </span>
        <b className={reach !== null && reach > 0.95 ? 'warnline' : ''}>
          {reach === null ? '–' : `${Math.round(reach * 100)}%`}
        </b>
      </div>
      <div className="bar" title="Wrist centre position within the working envelope">
        <i
          style={{
            width: `${(reach ?? 0) * 100}%`,
            background: reach !== null && reach > 0.95 ? 'var(--amb)' : 'var(--blu)',
          }}
        />
      </div>
      <p className={`note${nearSingular ? ' warnline' : ''}`}>
        {nearSingular
          ? 'Near a singularity: Cartesian moves may be refused or slow.'
          : 'Forward kinematics, updated every step.'}
      </p>
      {lastIk && (
        <p className={`note${lastIk.ok ? '' : ' warnline'}`}>
          Last IK:{' '}
          {lastIk.ok
            ? `solved in ${lastIk.iterations} iterations, error ${lastIk.positionErrorMm.toFixed(3)} mm`
            : lastIk.message}
        </p>
      )}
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
                <td>{fmt(radToDeg(q[i]))}</td>
                <td>{fmt(vel)}</td>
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
      <MotionCard />
      <JointTable />
      <ComponentInspector />
    </aside>
  );
}
