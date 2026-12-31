import { Edges } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, type Group, type Mesh, type MeshStandardMaterial } from 'three';
import type { ProcessMark, WorkObjectSnapshot } from '../simulation/workcell/objects';
import { PartMesh } from './PartMesh';
import { useRobotStore } from '../store/robotStore';
import type { ConveyorDefinition, StationDefinition } from '../types/workcell';

/** Stand with a marked target square on its top. Robot frame (mm, Z up). */
function Stand({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      <mesh position={[0, 0, h / 2]} castShadow receiveShadow>
        <boxGeometry args={[w, d, h]} />
        <meshStandardMaterial color={0x3a424c} roughness={0.7} metalness={0.2} />
        <Edges color={0x5b6672} />
      </mesh>
      <mesh position={[0, 0, h + 0.5]}>
        <planeGeometry args={[52, 52]} />
        <meshBasicMaterial color={0x8fd18a} transparent opacity={0.22} />
      </mesh>
    </group>
  );
}

/** Wooden pallet on a low stand, with its slot grid marked. */
function Pallet({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  const deck = 14;
  const boards = 5;
  const k = s.slots;
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      <mesh position={[0, 0, (h - deck - 30) / 2]} castShadow receiveShadow>
        <boxGeometry args={[w - 10, d - 10, h - deck - 30]} />
        <meshStandardMaterial color={0x3a424c} roughness={0.7} metalness={0.2} />
      </mesh>
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[0, (i * (d - 24)) / 2, h - deck - 15]} castShadow>
          <boxGeometry args={[w, 24, 30]} />
          <meshStandardMaterial color={0x9a6b3c} roughness={0.9} />
        </mesh>
      ))}
      {Array.from({ length: boards }, (_, i) => (
        <mesh
          key={i}
          position={[-w / 2 + (w / boards) * (i + 0.5), 0, h - deck / 2]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[w / boards - 6, d, deck]} />
          <meshStandardMaterial color={0xc08a52} roughness={0.85} />
        </mesh>
      ))}
      {k &&
        Array.from({ length: k.cols * k.rows }, (_, i) => {
          const c = i % k.cols;
          const r = Math.floor(i / k.cols);
          return (
            <mesh
              key={i}
              position={[
                (c - (k.cols - 1) / 2) * k.pitchMm,
                (r - (k.rows - 1) / 2) * k.pitchMm,
                h + 0.6,
              ]}
            >
              <planeGeometry args={[44, 44]} />
              <meshBasicMaterial color={0xffffff} transparent opacity={0.12} />
            </mesh>
          );
        })}
    </group>
  );
}

/** Open reject bin: a solid base (the part rest) with low walls around it. */
function Bin({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  const wall = 6;
  const rim = 45;
  const red = 0xb5483f;
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      <mesh position={[0, 0, h / 2]} castShadow receiveShadow>
        <boxGeometry args={[w, d, h]} />
        <meshStandardMaterial color={0x4a3a3a} roughness={0.8} />
      </mesh>
      {[
        [0, (d - wall) / 2, w, wall],
        [0, -(d - wall) / 2, w, wall],
        [(w - wall) / 2, 0, wall, d],
        [-(w - wall) / 2, 0, wall, d],
      ].map(([x, y, sx, sy], i) => (
        <mesh key={i} position={[x, y, h + rim / 2]} castShadow>
          <boxGeometry args={[sx, sy, rim]} />
          <meshStandardMaterial color={red} roughness={0.6} transparent opacity={0.85} />
        </mesh>
      ))}
    </group>
  );
}

const STRIPE_PITCH = 90;

/** Belt conveyor: frame, rollers at the ends, and belt cleats that move with the belt. */
function Conveyor({ s, c }: { s: StationDefinition; c: ConveyorDefinition | undefined }) {
  const [w, d, h] = s.size;
  const alongX = w >= d;
  const length = alongX ? w : d;
  const width = alongX ? d : w;
  const stripes = useRef<Group>(null);
  const n = Math.floor(length / STRIPE_PITCH);
  // Belt direction along its axis: +1 if it runs towards +x (or +y).
  const sign = c ? Math.sign(alongX ? c.to[0] - c.from[0] : c.to[1] - c.from[1]) || 1 : 1;
  useFrame(() => {
    const g = stripes.current;
    const line = useRobotStore.getState().line;
    const travel = line?.conveyors.find((k) => k.id === s.id)?.travelMm ?? 0;
    if (!g) return;
    const off = (((travel % STRIPE_PITCH) + STRIPE_PITCH) % STRIPE_PITCH) * sign;
    g.children.forEach((m, i) => {
      let u = -length / 2 + (i + 0.5) * STRIPE_PITCH + off;
      if (u > length / 2) u -= n * STRIPE_PITCH;
      if (u < -length / 2) u += n * STRIPE_PITCH;
      if (alongX) m.position.x = u;
      else m.position.y = u;
    });
  });
  const legs = useMemo(() => {
    const out: [number, number][] = [];
    const count = Math.max(2, Math.round(length / 450) + 1);
    for (let i = 0; i < count; i++) {
      const u = -length / 2 + 30 + ((length - 60) * i) / (count - 1);
      for (const v of [-width / 2 + 10, width / 2 - 10]) out.push(alongX ? [u, v] : [v, u]);
    }
    return out;
  }, [alongX, length, width]);
  const frameH = 36;
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      {legs.map(([x, y], i) => (
        <mesh key={i} position={[x, y, (h - frameH) / 2]} castShadow>
          <boxGeometry args={[16, 16, h - frameH]} />
          <meshStandardMaterial color={0x5b6672} roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 0, h - frameH / 2]} castShadow receiveShadow>
        <boxGeometry args={[w, d, frameH]} />
        <meshStandardMaterial color={0x8a96a3} roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0, h - 1]} receiveShadow>
        <boxGeometry args={alongX ? [w - 8, d - 16, 4] : [w - 16, d - 8, 4]} />
        <meshStandardMaterial color={0x1d2126} roughness={0.95} />
      </mesh>
      <group ref={stripes}>
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} position={[0, 0, h + 1.2]}>
            <boxGeometry args={alongX ? [6, width - 20, 1.5] : [width - 20, 6, 1.5]} />
            <meshStandardMaterial color={0x3a424c} roughness={0.9} />
          </mesh>
        ))}
      </group>
      {[-1, 1].map((e) => (
        <mesh
          key={e}
          position={alongX ? [(e * length) / 2, 0, h - 14] : [0, (e * length) / 2, h - 14]}
          rotation={alongX ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[14, 14, width, 20]} />
          <meshStandardMaterial color={0xb8c2cc} metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
      {c?.gateMm !== undefined && <Gate c={c} s={s} />}
    </group>
  );
}

/** Inspection gate: a light post on each side of the belt and a beam across it. */
function Gate({ c, s }: { c: ConveyorDefinition; s: StationDefinition }) {
  const len = Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]);
  const dir = [(c.to[0] - c.from[0]) / len, (c.to[1] - c.from[1]) / len];
  // Gate position relative to the station centre (a part stops 20 mm before it).
  const g = c.gateMm! + 28;
  const x = c.from[0] + dir[0] * g - s.center[0];
  const y = c.from[1] + dir[1] * g - s.center[1];
  const h = s.size[2];
  const across = c.widthMm / 2 + 8;
  const posts: [number, number][] = [
    [x - dir[1] * across, y + dir[0] * across],
    [x + dir[1] * across, y - dir[0] * across],
  ];
  return (
    <group>
      {posts.map(([px, py], i) => (
        <mesh key={i} position={[px, py, h + 40]}>
          <boxGeometry args={[12, 12, 80]} />
          <meshStandardMaterial color={0xd28e05} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[x, y, h + 76]}>
        <boxGeometry args={dir[0] !== 0 ? [6, c.widthMm + 28, 6] : [c.widthMm + 28, 6, 6]} />
        <meshStandardMaterial color={0xd28e05} emissive={0x553300} />
      </mesh>
    </group>
  );
}

/** Parts rack: a light shelf on four legs. */
function Rack({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      <mesh position={[0, 0, h - 6]} castShadow receiveShadow>
        <boxGeometry args={[w, d, 12]} />
        <meshStandardMaterial color={0x4b5a69} roughness={0.6} metalness={0.3} />
        <Edges color={0x7b8a99} />
      </mesh>
      <mesh position={[0, 0, h * 0.35]} receiveShadow>
        <boxGeometry args={[w - 16, d - 16, 6]} />
        <meshStandardMaterial color={0x333c46} roughness={0.7} />
      </mesh>
      {[-1, 1].flatMap((i) =>
        [-1, 1].map((k) => (
          <mesh key={`${i}${k}`} position={[i * (w / 2 - 9), k * (d / 2 - 9), h / 2 - 6]}>
            <boxGeometry args={[14, 14, h - 12]} />
            <meshStandardMaterial color={0x5b6672} roughness={0.5} metalness={0.5} />
          </mesh>
        )),
      )}
    </group>
  );
}

/** Rail line that carries products on their skids. */
function Track({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  const legs = Math.max(2, Math.round(w / 500) + 1);
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      <mesh position={[0, 0, h - 16]} castShadow receiveShadow>
        <boxGeometry args={[w, d - 30, 28]} />
        <meshStandardMaterial color={0x2a3038} roughness={0.7} metalness={0.3} />
        <Edges color={0x4a545f} />
      </mesh>
      {[-38, 38].map((y) => (
        <mesh key={y} position={[0, y, h - 1.5]} receiveShadow>
          <boxGeometry args={[w, 16, 3]} />
          <meshStandardMaterial color={0xaab4be} roughness={0.3} metalness={0.8} />
        </mesh>
      ))}
      {Array.from({ length: legs }, (_, i) => (
        <mesh key={i} position={[-w / 2 + 40 + ((w - 80) * i) / (legs - 1), 0, (h - 30) / 2]}>
          <boxGeometry args={[30, d - 60, h - 30]} />
          <meshStandardMaterial color={0x3a424c} roughness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

/** Stop on the line: a marked floor bay and a lamp on each side that lights while occupied. */
function Stop({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  const lamps = useRef<Group>(null);
  useFrame(() => {
    if (!lamps.current) return;
    const busy = useRobotStore
      .getState()
      .cellObjects.some(
        (o) =>
          o.isProduct &&
          Math.abs(o.pose[3] - s.center[0]) < 3 &&
          Math.abs(o.pose[7] - s.center[1]) < 3,
      );
    lamps.current.children.forEach((c) => {
      const m = (c as Mesh).material as MeshStandardMaterial;
      m.emissive.setHex(busy ? 0x2fbf5f : 0x000000);
    });
  });
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[0, k * (d / 2 + 26), 1]}>
          <planeGeometry args={[w, 10]} />
          <meshBasicMaterial color={0xd2a020} transparent opacity={0.65} />
        </mesh>
      ))}
      <group ref={lamps}>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[k * (w / 2), -d / 2 + 6, h + 4]}>
            <cylinderGeometry args={[6, 6, 10, 14]} />
            <meshStandardMaterial color={0x50606c} roughness={0.4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Machine tool: a table with corner posts and a lamp that glows amber while it works. */
function Machine({ s }: { s: StationDefinition }) {
  const [w, d, h] = s.size;
  const lamp = useRef<Mesh>(null);
  const ring = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const on = s.id in useRobotStore.getState().script.machines;
    if (lamp.current)
      (lamp.current.material as MeshStandardMaterial).emissive.setHex(on ? 0xffa020 : 0x1f7a3f);
    if (ring.current) {
      ring.current.visible = on;
      ring.current.position.z = h + 22 + 18 * Math.sin(clock.elapsedTime * 6);
    }
  });
  return (
    <group position={[s.center[0], s.center[1], 0]}>
      <mesh position={[0, 0, h / 2]} castShadow receiveShadow>
        <boxGeometry args={[w, d, h]} />
        <meshStandardMaterial color={0xd5dbe0} roughness={0.5} metalness={0.15} />
        <Edges color={0x6b7580} />
      </mesh>
      <mesh position={[0, 0, h + 0.8]}>
        <circleGeometry args={[56, 40]} />
        <meshStandardMaterial color={0x3a424c} roughness={0.5} metalness={0.5} />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[k * (w / 2 - 8), 0, h + 16]} castShadow>
          <boxGeometry args={[12, d - 10, 32]} />
          <meshStandardMaterial color={0x2f6fd6} roughness={0.5} />
        </mesh>
      ))}
      <mesh ref={ring} rotation={[0, 0, 0]} visible={false}>
        <torusGeometry args={[46, 2.5, 10, 40]} />
        <meshBasicMaterial color={0xffc040} />
      </mesh>
      <mesh ref={lamp} position={[w / 2 - 8, d / 2 - 12, h + 40]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[6, 6, 16, 14]} />
        <meshStandardMaterial color={0x50606c} />
      </mesh>
    </group>
  );
}

function Station({ s, conveyors }: { s: StationDefinition; conveyors: ConveyorDefinition[] }) {
  switch (s.kind) {
    case 'conveyor':
      if (s.id === 'track') return <Track s={s} />;
      return <Conveyor s={s} c={conveyors.find((c) => c.id === s.id)} />;
    case 'pallet':
      return <Pallet s={s} />;
    case 'bin':
      return <Bin s={s} />;
    case 'rack':
      return <Rack s={s} />;
    case 'machine':
      return <Machine s={s} />;
    case 'stop':
      return <Stop s={s} />;
    default:
      return <Stand s={s} />;
  }
}

const matrix = new Matrix4();
const NO_CONVEYORS: ConveyorDefinition[] = [];

/** Welds, glue and screws left on a part. */
function Mark({ m }: { m: ProcessMark }) {
  const [x, y, z] = m.from;
  if (m.kind === 'screw')
    return (
      <mesh position={[x, y, z + 2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[6, 6, 5, 6]} />
        <meshStandardMaterial color={0xd9dfe5} metalness={0.8} roughness={0.25} />
      </mesh>
    );
  const to = m.to ?? [x + 8, y, z];
  const [dx, dy] = [to[0] - x, to[1] - y];
  return (
    <mesh
      position={[(x + to[0]) / 2, (y + to[1]) / 2, z + 1.5]}
      rotation={[0, 0, Math.atan2(dy, dx)]}
    >
      <boxGeometry args={[Math.hypot(dx, dy) + 4, 6, 4]} />
      {m.kind === 'weld' ? (
        <meshStandardMaterial
          color={0x6f7780}
          emissive={0x5a2408}
          metalness={0.7}
          roughness={0.4}
        />
      ) : (
        <meshStandardMaterial color={0xf5d76e} roughness={0.3} />
      )}
    </mesh>
  );
}

/** One part; its pose (resting, on a belt or in a gripper) is read from the store every frame. */
function Part({ part }: { part: WorkObjectSnapshot }) {
  const { id, dims, color, shape, marks } = part;
  const ref = useRef<Group>(null);
  const mark = useRef<Mesh>(null);
  useFrame(() => {
    const o = useRobotStore.getState().cellObjects.find((k) => k.id === id);
    if (!ref.current || !o) return;
    // Mat4 is row-major, which is the argument order of Matrix4.set().
    matrix.set(...(o.pose as Parameters<Matrix4['set']>));
    ref.current.matrix.copy(matrix);
    ref.current.matrixWorldNeedsUpdate = true;
    if (mark.current) mark.current.visible = o.inspected;
  });
  return (
    <group ref={ref} matrixAutoUpdate={false}>
      <PartMesh shape={shape} dims={dims} color={color} />
      {marks.map((m, i) => (
        <Mark key={i} m={m} />
      ))}
      {/* Inspection passed: a green plate on the top face, or a green edge under a product. */}
      <mesh
        ref={mark}
        position={[0, 0, part.isProduct ? -dims[2] / 2 + 1.5 : dims[2] / 2 + 0.6]}
        visible={false}
      >
        <planeGeometry
          args={part.isProduct ? [dims[0] + 16, dims[1] + 16] : [dims[0] * 0.55, dims[1] * 0.55]}
        />
        <meshBasicMaterial color={0x0aac23} />
      </mesh>
    </group>
  );
}

const looks = (o: WorkObjectSnapshot) => `${o.id}:${o.color}:${o.marks.length}`;

/** Workcell: stands, conveyors, pallets, bins and every part in the cell. */
export function Workcell() {
  const cell = useRobotStore((s) => s.cellDef);
  const conveyors = useRobotStore((s) => s.layout.conveyors) ?? NO_CONVEYORS;
  // Re-render only when parts appear, disappear or change their looks, not when they move.
  const key = useRobotStore((s) => s.cellObjects.map(looks).join('|'));
  const parts = useMemo(
    () => (key ? useRobotStore.getState().cellObjects : []),
    // The cell is part of the key: two cells can use the same part ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, cell],
  );
  return (
    <group>
      {cell.stations.map((s) => (
        <Station key={`${cell.id}:${s.id}`} s={s} conveyors={conveyors} />
      ))}
      {parts.map((o) => (
        <Part key={`${cell.id}:${o.id}`} part={o} />
      ))}
    </group>
  );
}
