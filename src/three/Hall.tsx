import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  CanvasTexture,
  DoubleSide,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type Group,
} from 'three';
import { useRobotStore } from '../store/robotStore';
import type { CellLayout, RobotPlacement } from '../types/workcell';
import { cellBounds } from './CameraRig';
import { CABINET, cabinetSolid, lightPoleSolid, postSolid } from './model/cell';
import { createFinish } from './model/materials';
import { PartView } from './model/PartView';
import { cached } from './model/solid';

/** Repeatable pseudo-random numbers, so the floor looks the same every time. */
function noise(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Sealed concrete: speckle, a few stains and expansion joints at the tile edge. */
function concreteTexture(): CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = '#575d63';
  g.fillRect(0, 0, size, size);
  const r = noise(7);
  for (let i = 0; i < 9000; i++) {
    const v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${0.02 + r() * 0.05})`;
    g.fillRect(r() * size, r() * size, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 14; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 30 + r() * 90;
    const s = g.createRadialGradient(x, y, 0, x, y, rad);
    s.addColorStop(0, `rgba(30,34,38,${0.05 + r() * 0.06})`);
    s.addColorStop(1, 'rgba(30,34,38,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, size, size);
  }
  g.strokeStyle = 'rgba(35,39,44,0.55)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Welded wire mesh for the fence. */
function meshTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#59626b';
  g.lineWidth = 5;
  g.strokeRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const FENCE_HEIGHT = 1100;
const PANEL = 900;

/** One side of the fence from a to b. It is hidden while it stands between camera and cell. */
function FenceSide({ a, b, out }: { a: [number, number]; b: [number, number]; out: Vector3 }) {
  const ref = useRef<Group>(null);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const n = Math.max(1, Math.round(length / PANEL));
  const texture = useMemo(() => {
    const t = meshTexture();
    t.repeat.set(Math.round(length / 50), Math.round((FENCE_HEIGHT - 130) / 50));
    return t;
  }, [length]);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    // Cell frame (x, y) is the scene's (x, -z), in metres.
    const d =
      (camera.position.x * 1000 - a[0]) * out.x + (-camera.position.z * 1000 - a[1]) * out.y;
    ref.current.visible = d < 0;
  });
  return (
    <group
      ref={ref}
      position={[a[0], a[1], 0]}
      rotation={[0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]}
    >
      {Array.from({ length: n }, (_, i) => (
        <group key={i} position={[(length * i) / n, 0, 0]}>
          <PartView model={cached('post', () => postSolid(FENCE_HEIGHT))} />
        </group>
      ))}
      <mesh
        position={[length / 2, 0, 90 + (FENCE_HEIGHT - 130) / 2]}
        rotation={[Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[length, FENCE_HEIGHT - 130]} />
        <meshStandardMaterial
          map={texture}
          transparent
          opacity={0.75}
          depthWrite={false}
          side={DoubleSide}
          roughness={0.6}
          metalness={0.3}
        />
      </mesh>
      {[90, FENCE_HEIGHT - 40].map((z) => (
        <mesh key={z} position={[length / 2, 0, z]}>
          <boxGeometry args={[length, 18, 18]} />
          <meshStandardMaterial color={0x2c3137} roughness={0.6} metalness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

const LAMPS = ['lampRed', 'lampAmber', 'lampGreen'] as const;

/** Stack light: green moving, amber paused or ready, red fault or emergency stop (flashing). */
export function StackLight({ robotId }: { robotId: string }) {
  const lamps = useMemo(() => LAMPS.map(createFinish), []);
  useFrame(({ clock }) => {
    const r = useRobotStore.getState().robots.find((x) => x.id === robotId);
    if (!r) return;
    const blink = clock.elapsedTime % 0.8 < 0.45 ? 2 : 0.1;
    const lit = [
      r.state === 'estop' || r.state === 'fault' ? blink : 0.04,
      r.state === 'paused' ? blink : r.state === 'ready' ? 1 : 0.04,
      r.state === 'moving' ? 1.6 : 0.04,
    ];
    lamps.forEach((m, i) => (m.emissiveIntensity = lit[i]));
  });
  return (
    <group>
      <PartView model={cached('lightpole', lightPoleSolid)} />
      {lamps.map((m, i) => (
        <mesh key={i} position={[0, 0, 127 - i * 25]} rotation={[Math.PI / 2, 0, 0]} material={m}>
          <cylinderGeometry args={[14, 14, 23, 20]} />
        </mesh>
      ))}
    </group>
  );
}

const CABINET_DISTANCE = 590;

/** Controller cabinet behind a robot with its stack light and the cable duct to the robot. */
function Cabinet({ robot }: { robot: RobotPlacement }) {
  return (
    <group
      position={[robot.position[0], robot.position[1], 0]}
      rotation={[0, 0, (robot.yawDeg * Math.PI) / 180]}
    >
      <group position={[-CABINET_DISTANCE, 0, 0]}>
        <PartView model={cached('cabinet', cabinetSolid)} />
        <group position={[CABINET[0] / 2 - 30, CABINET[1] / 2 - 30, CABINET[2]]}>
          <StackLight robotId={robot.id} />
        </group>
      </group>
      <mesh position={[-397, 0, 9]} castShadow receiveShadow>
        <boxGeometry args={[150, 84, 18]} />
        <meshStandardMaterial color={0xe0b020} roughness={0.7} />
      </mesh>
    </group>
  );
}

/** The cabinet fits behind a robot unless a station or another robot is already there. */
function hasRoom(robot: RobotPlacement, layout: CellLayout): boolean {
  const a = (robot.yawDeg * Math.PI) / 180;
  const x = robot.position[0] - CABINET_DISTANCE * Math.cos(a);
  const y = robot.position[1] - CABINET_DISTANCE * Math.sin(a);
  const r = 200;
  return (
    layout.workcell.stations.every(
      (s) =>
        Math.abs(s.center[0] - x) > s.size[0] / 2 + r ||
        Math.abs(s.center[1] - y) > s.size[1] / 2 + r,
    ) &&
    layout.robots.every(
      (o) => o.id === robot.id || Math.hypot(o.position[0] - x, o.position[1] - y) > 400,
    )
  );
}

/** Floor, safety lines, fence and controller cabinets. Cell frame, mm. */
export function Hall() {
  const layout = useRobotStore((s) => s.layout);
  const concrete = useMemo(concreteTexture, []);
  const b = cellBounds(layout);
  const pad = 480;
  const x0 = b.x0 - pad;
  const x1 = b.x1 + pad;
  const y0 = b.y0 - pad;
  const y1 = b.y1 + pad;
  const w = x1 - x0;
  const d = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const size = Math.max(w, d) * 6;
  const floor = useMemo(() => {
    const t = concrete.clone();
    t.repeat.set(size / 1600, size / 1600);
    return t;
  }, [concrete, size]);
  return (
    <group>
      <mesh position={[cx, cy, -1]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial map={floor} roughness={0.62} metalness={0.05} />
      </mesh>
      {/* Yellow line just inside the fence. */}
      {[
        [cx, y0 + 90, w - 180, 40],
        [cx, y1 - 90, w - 180, 40],
        [x0 + 90, cy, 40, d - 180],
        [x1 - 90, cy, 40, d - 180],
      ].map(([x, y, sx, sy], i) => (
        <mesh key={i} position={[x, y, 0.6]} receiveShadow>
          <planeGeometry args={[sx, sy]} />
          <meshStandardMaterial color={0xe0b020} roughness={0.75} />
        </mesh>
      ))}
      <FenceSide a={[x0, y0]} b={[x1, y0]} out={new Vector3(0, -1, 0)} />
      <FenceSide a={[x1, y0]} b={[x1, y1]} out={new Vector3(1, 0, 0)} />
      <FenceSide a={[x1, y1]} b={[x0, y1]} out={new Vector3(0, 1, 0)} />
      <FenceSide a={[x0, y1]} b={[x0, y0]} out={new Vector3(-1, 0, 0)} />
      {layout.robots
        .filter((r) => hasRoom(r, layout))
        .map((r) => (
          <Cabinet key={r.id} robot={r} />
        ))}
    </group>
  );
}
