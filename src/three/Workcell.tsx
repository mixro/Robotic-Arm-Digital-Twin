import { Edges } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Matrix4, type Mesh } from 'three';
import { useRobotStore } from '../store/robotStore';
import type { StationDefinition } from '../types/workcell';

/** Stand with a marked target square on its top. Robot frame (mm, Z up). */
function Station({ s }: { s: StationDefinition }) {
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

const matrix = new Matrix4();

/** One part; its pose (resting or carried by the gripper) is read from the store every frame. */
function Part({ index }: { index: number }) {
  const ref = useRef<Mesh>(null);
  const part = useRobotStore((s) => s.cellDef.objects[index]);
  useFrame(() => {
    const o = useRobotStore.getState().cellObjects[index];
    if (!ref.current || !o) return;
    // Mat4 is row-major, which is the argument order of Matrix4.set().
    matrix.set(...(o.pose as Parameters<Matrix4['set']>));
    ref.current.matrix.copy(matrix);
  });
  return (
    <mesh ref={ref} matrixAutoUpdate={false} castShadow>
      <boxGeometry args={[part.sizeMm, part.sizeMm, part.sizeMm]} />
      <meshStandardMaterial color={part.color} roughness={0.45} metalness={0.05} />
      <Edges color={0x1d4f80} />
    </mesh>
  );
}

/** Pick-and-place workcell: stands and parts. */
export function Workcell() {
  const cell = useRobotStore((s) => s.cellDef);
  return (
    <group>
      {cell.stations.map((s) => (
        <Station key={s.id} s={s} />
      ))}
      {cell.objects.map((o, i) => (
        <Part key={o.id} index={i} />
      ))}
    </group>
  );
}
