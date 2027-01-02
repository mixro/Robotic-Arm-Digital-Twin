import { Html, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Box3, CatmullRomCurve3, Vector3, type Group, type Mesh } from 'three';
import { PickablePart } from '../../three/model/PartView';
import { cached, type PartModel } from '../../three/model/solid';
import { StudioLight } from '../../three/StudioLight';
import type { Vec3 } from '../../types/robot';
import { ArmFigure } from './ArmFigure';
import type { Department, ExplorerPart, Flow } from './departments';

export interface ExplorerView {
  /** 0 assembled, 1 fully apart. */
  apart: number;
  xray: boolean;
  playing: boolean;
  /** Speed of the scene's clock; 1 is normal. */
  rate: number;
}

interface Live {
  clock: RefObject<{ t: number }>;
  apart: RefObject<number>;
}

const toScene = ([x, y, z]: Vec3) => new Vector3(x / 1000, z / 1000, -y / 1000);

/** Runs the clock and eases the parts apart and together. */
function Driver({ view, live }: { view: ExplorerView; live: Live }) {
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1);
    if (view.playing) live.clock.current.t += d * view.rate;
    const gap = view.apart - live.apart.current;
    live.apart.current = Math.abs(gap) < 0.001 ? view.apart : live.apart.current + gap * d * 7;
  });
  return null;
}

/** Frames a department, and steps back as its parts move apart. */
function Camera({ dept, live }: { dept: Department; live: Live }) {
  const { camera, controls, size } = useThree();
  const scale = useRef(1);
  const moved = useRef(0);
  useEffect(() => {
    const look = toScene(dept.camera.look);
    const from = toScene(dept.camera.from);
    // A narrow view needs more distance for the same width.
    const narrow = Math.max(1, 1.15 / (size.width / size.height));
    camera.position.copy(from.sub(look).multiplyScalar(narrow).add(look));
    scale.current = 1;
    moved.current = 0;
    const c = controls as unknown as { target: Vector3; update(): void } | null;
    if (c) {
      c.target.copy(look);
      c.update();
    }
    // The size is read once: resizing must not undo the user's own view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, controls, dept]);
  useFrame(() => {
    const c = controls as unknown as { target: Vector3 } | null;
    const k = live.apart.current;
    if (c && dept.camera.apart && Math.abs(k - moved.current) > 1e-4) {
      // Slide along with the middle of the parts.
      const step = toScene(dept.camera.apart).sub(toScene(dept.camera.look));
      step.multiplyScalar(k - moved.current);
      camera.position.add(step);
      c.target.add(step);
      moved.current = k;
    }
    const want = 1 + (dept.spread ?? 0) * k;
    if (!c || Math.abs(want - scale.current) < 1e-4) return;
    camera.position
      .sub(c.target)
      .multiplyScalar(want / scale.current)
      .add(c.target);
    scale.current = want;
  });
  return null;
}

const boxes = new WeakMap<PartModel, Box3>();
function boundsOf(model: PartModel): Box3 {
  let b = boxes.get(model);
  if (!b) {
    b = new Box3();
    for (const { geometry } of model) {
      geometry.computeBoundingBox();
      b.union(geometry.boundingBox!);
    }
    boxes.set(model, b);
  }
  return b;
}

function Part({
  dept,
  part,
  live,
  xray,
  selected,
  onSelect,
}: {
  dept: string;
  part: ExplorerPart;
  live: Live;
  xray: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const root = useRef<Group>(null);
  const oval = useRef<Group>(null);
  const body = useRef<Group>(null);
  const model = cached(`explorer:${dept}:${part.id}`, part.model!);
  const top = useMemo(() => {
    const b = boundsOf(model);
    const c = b.getCenter(new Vector3());
    return [c.x, c.y, b.max.z] as Vec3;
  }, [model]);

  useFrame(() => {
    if (!root.current || !oval.current || !body.current) return;
    const k = live.apart.current;
    const at = part.at ?? [0, 0, 0];
    const away = part.apart ?? [0, 0, 0];
    const m = part.motion?.(live.clock.current.t) ?? {};
    const shift = m.shift ?? [0, 0, 0];
    root.current.position.set(
      at[0] + away[0] * k + shift[0],
      at[1] + away[1] * k + shift[1],
      at[2] + away[2] * k + shift[2],
    );
    const [rx, ry, rz] = m.turn ?? [0, 0, 0];
    if (m.wave) {
      // Stretch along a direction that turns with the wave, while the part turns on its own.
      const { angle, amount } = m.wave;
      oval.current.parent!.rotation.x = angle;
      oval.current.scale.set(1, 1 + amount, 1 - amount);
      body.current.rotation.set(rx - angle, 0, 0);
    } else body.current.rotation.set(rx, ry, rz);
  });

  return (
    <group
      ref={root}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(part.detailOf ?? part.id);
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <group rotation={part.turn}>
        <group>
          <group ref={oval}>
            <group ref={body}>
              <PickablePart model={model} selected={selected} xray={xray && part.shell} />
            </group>
          </group>
        </group>
      </group>
      {selected && (
        <Html position={top} style={{ pointerEvents: 'none' }} zIndexRange={[5, 0]}>
          <span className="part-tag">{part.name}</span>
        </Html>
      )}
    </group>
  );
}

const PULSES = 4;

/** Cable with pulses that travel in the direction of the signal. */
function FlowLine({ flow, live }: { flow: Flow; live: Live }) {
  const pulses = useRef<Group>(null);
  const curve = useMemo(
    () => new CatmullRomCurve3(flow.points.map((p) => new Vector3(...p))),
    [flow],
  );
  useFrame(() => {
    pulses.current?.children.forEach((p, i) =>
      curve.getPointAt((live.clock.current.t * 0.45 + i / PULSES) % 1, (p as Mesh).position),
    );
  });
  return (
    <group>
      <mesh castShadow>
        <tubeGeometry args={[curve, 48, 7, 10]} />
        <meshStandardMaterial color={0x1b1e22} roughness={0.8} />
      </mesh>
      <group ref={pulses}>
        {Array.from({ length: PULSES }, (_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[13, 16, 12]} />
            <meshBasicMaterial color={flow.color} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** 3D view of one department: its parts, apart or together, moving or still. */
export function ExplorerScene({
  dept,
  view,
  selected,
  onSelect,
}: {
  dept: Department;
  view: ExplorerView;
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const clock = useRef({ t: 0 });
  const apart = useRef(view.apart);
  const live: Live = { clock, apart };
  const armParts = dept.parts.filter((p) => p.arm);
  const figure = armParts.find((p) => p.id === selected)?.arm ?? null;
  const size = Math.hypot(...dept.camera.from) / 1000;
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ fov: 34, near: 0.01, far: 40, position: toScene(dept.camera.from) }}
      onPointerMissed={() => onSelect(null)}
    >
      <color attach="background" args={[0x262c33]} />
      <StudioLight intensity={0.62} />
      <hemisphereLight args={[0xe6edff, 0x2a2f36, 0.5]} />
      <directionalLight
        key={dept.id}
        position={[size * 0.7, size * 1.3, size * 0.5]}
        intensity={1.9}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-size * 0.7}
        shadow-camera-right={size * 0.7}
        shadow-camera-top={size * 0.7}
        shadow-camera-bottom={-size * 0.7}
        shadow-camera-far={size * 4}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-size, size * 0.5, -size]} intensity={0.7} color={0xffd9b8} />
      <Driver view={view} live={live} />
      <group rotation={[-Math.PI / 2, 0, 0]} scale={0.001}>
        {dept.parts
          .filter((p) => p.model)
          .map((p) => (
            <Part
              key={`${dept.id}:${p.id}`}
              dept={dept.id}
              part={p}
              live={live}
              xray={view.xray}
              selected={p.id === selected}
              onSelect={onSelect}
            />
          ))}
        {armParts.length > 0 && (
          <ArmFigure
            key={dept.id}
            clock={clock}
            apart={apart}
            xray={view.xray}
            selected={figure}
            onSelect={(link) => onSelect((armParts.find((p) => p.arm === link) ?? armParts[0]).id)}
          />
        )}
        {dept.flows?.map((f) => (
          <FlowLine key={f.label} flow={f} live={live} />
        ))}
        <Floor dept={dept} />
      </group>
      <OrbitControls makeDefault enableDamping />
      <Camera dept={dept} live={live} />
    </Canvas>
  );
}

/** Departments that stand on the floor; the others float in the light. */
const ON_FLOOR: Record<string, number> = {
  system: 0,
  arm: 0,
  safety: 0,
  conveyor: 0,
  controller: -346,
};

function Floor({ dept }: { dept: Department }) {
  const z = ON_FLOOR[dept.id];
  if (z === undefined) return null;
  return (
    <mesh position={[dept.camera.look[0], dept.camera.look[1], z - 1]} receiveShadow>
      <circleGeometry args={[Math.hypot(...dept.camera.from) * 0.72, 72]} />
      <meshStandardMaterial color={0x4b525a} roughness={0.7} />
    </mesh>
  );
}
