import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import type { RobotDefinition } from '../types/robot';
import { createMaterial, HIGHLIGHT_EMISSIVE } from './materials';

/** Two parallel fingers driven by the gripper opening in the store. */
export function GripperFingers({
  def,
  robotId,
  active,
}: {
  def: RobotDefinition;
  robotId: string;
  active: boolean;
}) {
  const left = useRef<Mesh>(null);
  const right = useRef<Mesh>(null);
  const material = useMemo(() => createMaterial('darkSteel'), []);
  const selected = useUiStore((s) => active && s.selectedPart === 'gripper');
  const selectPart = useUiStore((s) => s.selectPart);
  material.emissive.setHex(selected ? HIGHLIGHT_EMISSIVE : 0);
  const [fx, fy, fz] = def.gripper.fingerSize;

  useFrame(() => {
    const r = useRobotStore.getState().robots.find((x) => x.id === robotId);
    if (!r) return;
    const opening = r.gripperOpening;
    const y = opening / 2 + fy / 2;
    if (left.current) left.current.position.y = y;
    if (right.current) right.current.position.y = -y;
  });

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        if (!active) useRobotStore.getState().selectRobot(robotId);
        selectPart('gripper', null);
      }}
    >
      {[left, right].map((ref, i) => (
        <mesh
          key={i}
          ref={ref}
          position={[def.gripper.fingerX, 0, 0]}
          material={material}
          castShadow
        >
          <boxGeometry args={[fx, fy, fz]} />
        </mesh>
      ))}
    </group>
  );
}
