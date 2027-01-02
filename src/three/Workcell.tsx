import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, type Group, type Mesh } from 'three';
import type { ProcessMark, WorkObjectSnapshot } from '../simulation/workcell/objects';
import { PartMesh } from './PartMesh';
import { Station } from './Stations';
import { useRobotStore } from '../store/robotStore';
import type { ConveyorDefinition } from '../types/workcell';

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
