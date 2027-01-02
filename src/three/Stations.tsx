import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, Mesh, MeshStandardMaterial } from 'three';
import { useRobotStore } from '../store/robotStore';
import type { ConveyorDefinition, StationDefinition } from '../types/workcell';
import {
  binSolid,
  chuckSolid,
  conveyorSolid,
  cutterSolid,
  machineSolid,
  palletSolid,
  rackSolid,
  rollerSolid,
  sensorSolid,
  spindleSolid,
  standSolid,
  trackSolid,
} from './model/cell';
import { createFinish } from './model/materials';
import { PartView } from './model/PartView';
import { cached, type Solid } from './model/solid';

type Size = [number, number, number];

/** Stations of the same kind and size share one model. */
function sized(kind: string, make: (w: number, d: number, h: number) => Solid, size: Size) {
  return cached(`${kind}:${size.join('x')}`, () => make(...size));
}

const at = (s: StationDefinition): Size => [s.center[0], s.center[1], 0];

/** Stand or table with a marked target square on its top. */
function Stand({ s }: { s: StationDefinition }) {
  return (
    <group position={at(s)}>
      <PartView model={sized('stand', standSolid, s.size)} />
      <mesh position={[0, 0, s.size[2] + 0.5]}>
        <ringGeometry args={[30, 33, 4, 1, Math.PI / 4]} />
        <meshBasicMaterial color={0x8fd18a} transparent opacity={0.6} />
      </mesh>
    </group>
  );
}

/** Wooden pallet on a low lift, with its places marked. */
function Pallet({ s }: { s: StationDefinition }) {
  const k = s.slots;
  return (
    <group position={at(s)}>
      <PartView model={sized('pallet', palletSolid, s.size)} />
      {k &&
        Array.from({ length: k.cols * k.rows }, (_, i) => (
          <mesh
            key={i}
            position={[
              ((i % k.cols) - (k.cols - 1) / 2) * k.pitchMm,
              (Math.floor(i / k.cols) - (k.rows - 1) / 2) * k.pitchMm,
              s.size[2] + 0.6,
            ]}
          >
            <ringGeometry args={[28, 30.5, 4, 1, Math.PI / 4]} />
            <meshBasicMaterial color={0xffffff} transparent opacity={0.3} />
          </mesh>
        ))}
    </group>
  );
}

const MARK_PITCH = 90;
const ROLLER_RADIUS = 14;

/** Belt conveyor: rollers turn and the belt marks move with the belt. */
function Conveyor({ s, c }: { s: StationDefinition; c: ConveyorDefinition | undefined }) {
  const [w, d, h] = s.size;
  const alongX = w >= d;
  const length = alongX ? w : d;
  const width = alongX ? d : w;
  const marks = useRef<Group>(null);
  const rollers = useRef<Group>(null);
  const eye = useMemo(() => createFinish('lampAmber'), []);
  const n = Math.floor(length / MARK_PITCH);
  // Turn the model so its +x end is where the belt delivers.
  const turn = alongX
    ? c && c.to[0] < c.from[0]
      ? Math.PI
      : 0
    : c && c.to[1] < c.from[1]
      ? -Math.PI / 2
      : Math.PI / 2;

  useFrame(() => {
    const { line, cellObjects } = useRobotStore.getState();
    const travel = line?.conveyors.find((k) => k.id === s.id)?.travelMm ?? 0;
    marks.current?.children.forEach((m, i) => {
      const u = (((i + 0.5) * MARK_PITCH + travel) % (n * MARK_PITCH)) - length / 2;
      m.position.x = u;
    });
    rollers.current?.children.forEach((r) => (r.rotation.y = travel / ROLLER_RADIUS));
    if (c) {
      const waiting = cellObjects.some(
        (o) => Math.abs(o.pose[3] - c.to[0]) < 60 && Math.abs(o.pose[7] - c.to[1]) < 60,
      );
      eye.emissiveIntensity = waiting ? 1.6 : 0.05;
    }
  });
  return (
    <group position={at(s)} rotation={[0, 0, turn]}>
      <PartView
        model={cached(`conveyor:${length}:${width}:${h}`, () => conveyorSolid(length, width, h))}
      />
      <group ref={marks}>
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} position={[0, 0, h + 0.4]}>
            <planeGeometry args={[5, width - 24]} />
            <meshStandardMaterial color={0x4a525b} roughness={0.9} />
          </mesh>
        ))}
      </group>
      <group ref={rollers}>
        {[-1, 1].map((e) => (
          <group key={e} position={[(e * length) / 2, 0, h - 15]}>
            <PartView model={cached(`roller:${width}`, () => rollerSolid(width))} />
          </group>
        ))}
      </group>
      <group position={[length / 2 - 26, 0, 0]}>
        <PartView model={cached(`eye:${width}:${h}`, () => sensorSolid(width, h))} />
        <mesh position={[0, -width / 2 - 9, h + 36]} material={eye}>
          <sphereGeometry args={[3.5, 12, 8]} />
        </mesh>
      </group>
      {c?.gateMm !== undefined && (
        <Gate x={c.gateMm + 28 - length / 2} width={c.widthMm} h={h} conveyor={c} />
      )}
    </group>
  );
}

/** Inspection gate: the arm across the belt lifts when the part may pass. */
function Gate({
  x,
  width,
  h,
  conveyor: c,
}: {
  x: number;
  width: number;
  h: number;
  conveyor: ConveyorDefinition;
}) {
  const arm = useRef<Group>(null);
  useFrame((_, dt) => {
    if (!arm.current) return;
    const len = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]);
    const gx = c.from[0] + ((c.to[0] - c.from[0]) * c.gateMm!) / len;
    const gy = c.from[1] + ((c.to[1] - c.from[1]) * c.gateMm!) / len;
    // Closed in front of a part that still has to be inspected, open otherwise.
    const holding = useRobotStore
      .getState()
      .cellObjects.some(
        (o) => !o.inspected && Math.abs(o.pose[3] - gx) < 80 && Math.abs(o.pose[7] - gy) < 40,
      );
    const goal = holding ? 0 : -1.25;
    arm.current.rotation.x += (goal - arm.current.rotation.x) * Math.min(1, dt * 9);
  });
  const across = width / 2 + 12;
  return (
    <group position={[x, 0, 0]}>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[0, k * across, h + 26]} castShadow>
          <boxGeometry args={[14, 12, 70]} />
          <meshStandardMaterial color={0xf2b705} roughness={0.5} />
        </mesh>
      ))}
      <group ref={arm} position={[0, across, h + 50]}>
        <mesh position={[0, -across, 0]} castShadow>
          <boxGeometry args={[6, across * 2, 8]} />
          <meshStandardMaterial color={0xc22a2a} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}

/** Stop on the line: a marked floor bay and a lamp on each side that lights while occupied. */
function Stop({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  const lamp = useMemo(() => createFinish('lampGreen'), []);
  useFrame(() => {
    const busy = useRobotStore
      .getState()
      .cellObjects.some(
        (o) =>
          o.isProduct &&
          Math.abs(o.pose[3] - s.center[0]) < 3 &&
          Math.abs(o.pose[7] - s.center[1]) < 3,
      );
    lamp.emissiveIntensity = busy ? 1.5 : 0.04;
  });
  return (
    <group position={at(s)}>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[0, k * (d / 2 + 26), 1.6]} receiveShadow>
          <planeGeometry args={[w, 12]} />
          <meshStandardMaterial color={0xe0b020} roughness={0.8} />
        </mesh>
      ))}
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * (w / 2), -d / 2 + 6, h + 5]} material={lamp}>
          <sphereGeometry args={[7, 16, 10]} />
        </mesh>
      ))}
    </group>
  );
}

const PARKED = 108;
const WORKING_HEIGHT = 52;

/** Milling machine: the spindle moves over the part and cuts while it is running. */
function Machine({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  const head = useRef<Group>(null);
  const cutter = useRef<Group>(null);
  const spray = useRef<Mesh>(null);
  const lamp = useRef<Mesh>(null);
  const k = useRef(0);
  const lampOn = useMemo(() => createFinish('lampAmber'), []);
  const lampIdle = useMemo(() => createFinish('lampGreen'), []);
  useFrame(({ clock }, dt) => {
    const on = s.id in useRobotStore.getState().script.machines;
    const t = clock.elapsedTime;
    // 0 parked on the column, 1 cutting: move in first, then down.
    k.current += ((on ? 1 : 0) - k.current) * Math.min(1, dt * 5);
    const a = k.current;
    if (head.current) {
      head.current.position.x =
        PARKED * (1 - Math.min(1, a * 1.6)) + (a > 0.9 ? 12 * Math.sin(t * 2.2) : 0);
      head.current.position.z = h + 128 - (128 - WORKING_HEIGHT) * Math.max(0, a * 1.8 - 0.8);
    }
    if (cutter.current) cutter.current.rotation.z += a * dt * 60;
    if (spray.current) {
      spray.current.visible = a > 0.85;
      (spray.current.material as MeshStandardMaterial).opacity = 0.22 + 0.1 * Math.sin(t * 47);
    }
    if (lamp.current) lamp.current.material = on ? lampOn : lampIdle;
  });
  return (
    <group position={at(s)}>
      <PartView model={sized('machine', machineSolid, [w, d, h])} />
      <group position={[0, 0, h + 0.3]}>
        <PartView model={cached('chuck', chuckSolid)} />
      </group>
      <group ref={head} position={[PARKED, 0, h + 128]}>
        <PartView model={cached('spindle', spindleSolid)} />
        <group ref={cutter}>
          <PartView model={cached('cutter', cutterSolid)} />
        </group>
        {/* Coolant on the cutter. */}
        <mesh ref={spray} position={[9, 0, 12]} rotation={[Math.PI / 2, 0, -0.5]} visible={false}>
          <cylinderGeometry args={[1.5, 7, 34, 10, 1, true]} />
          <meshStandardMaterial color={0xbfe3ff} transparent depthWrite={false} />
        </mesh>
      </group>
      <mesh ref={lamp} position={[w / 2 + 32, 0, h + 222]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[11, 11, 24, 20]} />
      </mesh>
    </group>
  );
}

export function Station({
  s,
  conveyors,
}: {
  s: StationDefinition;
  conveyors: ConveyorDefinition[];
}) {
  switch (s.kind) {
    case 'conveyor':
      return s.id === 'track' ? (
        <group position={at(s)}>
          <PartView model={sized('track', trackSolid, s.size)} />
        </group>
      ) : (
        <Conveyor s={s} c={conveyors.find((c) => c.id === s.id)} />
      );
    case 'pallet':
      return <Pallet s={s} />;
    case 'bin':
      return (
        <group position={at(s)}>
          <PartView model={sized('bin', binSolid, s.size)} />
        </group>
      );
    case 'rack':
      return (
        <group position={at(s)}>
          <PartView model={sized('rack', rackSolid, s.size)} />
        </group>
      );
    case 'machine':
      return <Machine s={s} />;
    case 'stop':
      return <Stop s={s} />;
    default:
      return <Stand s={s} />;
  }
}
