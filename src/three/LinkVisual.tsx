import { RoundedBox } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { MeshStandardMaterial } from 'three';
import { useUiStore } from '../store/uiStore';
import type { JointAxis, LinkDefinition, MaterialKey, VisualPrimitive } from '../types/robot';
import { createMaterial, HIGHLIGHT_EMISSIVE } from './materials';

// Three.js cylinders run along local Y; rotate them onto the requested axis.
const CYLINDER_ROTATION: Record<JointAxis, [number, number, number]> = {
  x: [0, 0, Math.PI / 2],
  y: [0, 0, 0],
  z: [Math.PI / 2, 0, 0],
};

function Primitive({ p, material }: { p: VisualPrimitive; material: MeshStandardMaterial }) {
  if (p.shape === 'box') {
    const radius = Math.min(p.radius ?? 0.5, Math.min(...p.size) / 2 - 0.1);
    return (
      <RoundedBox
        args={p.size}
        radius={Math.max(0.1, radius)}
        smoothness={4}
        position={p.position}
        rotation={p.rotation}
        material={material}
        castShadow
        receiveShadow
      />
    );
  }
  const [rTop, rBottom, h] = p.size;
  return (
    <mesh
      position={p.position}
      rotation={CYLINDER_ROTATION[p.axis]}
      material={material}
      castShadow
      receiveShadow
    >
      <cylinderGeometry args={[rTop, rBottom, h, 40]} />
    </mesh>
  );
}

/** Renders one link's visual primitives and makes the link selectable. */
export function LinkVisual({
  link,
  active = true,
  onActivate,
}: {
  link: LinkDefinition;
  active?: boolean;
  onActivate?: () => void;
}) {
  const selected = useUiStore((s) => active && s.selectedPart === link.id);
  const selectPart = useUiStore((s) => s.selectPart);

  const materials = useMemo(() => {
    const m = new Map<MaterialKey, MeshStandardMaterial>();
    link.visuals.forEach((v) => {
      if (!m.has(v.material)) m.set(v.material, createMaterial(v.material));
    });
    return m;
  }, [link]);

  useEffect(() => {
    materials.forEach((mat) => mat.emissive.setHex(selected ? HIGHLIGHT_EMISSIVE : 0));
  }, [materials, selected]);

  useEffect(() => () => materials.forEach((mat) => mat.dispose()), [materials]);

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!active) onActivate?.();
    selectPart(link.id, link.attachedTo >= 0 && link.id !== 'gripper' ? link.attachedTo : null);
  };

  return (
    <group onClick={onClick}>
      {link.visuals.map((p, i) => (
        <Primitive key={i} p={p} material={materials.get(p.material)!} />
      ))}
    </group>
  );
}
