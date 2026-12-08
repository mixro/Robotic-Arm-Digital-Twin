import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, Path, Shape, type Group } from 'three';
import { workspaceEnvelope } from '../../simulation/kinematics/workspace';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';

/**
 * Wrist-centre working envelope: the reachable section in the arm's plane (turns with J1) and,
 * on the floor, the arc of maximum horizontal reach over J1's range. Robot frame, mm.
 */
export function WorkspaceEnvelope() {
  const visible = useUiStore((s) => s.showWorkspace);
  const def = useRobotStore((s) => s.definition);
  const plane = useRef<Group>(null);
  const env = useMemo(() => (visible ? workspaceEnvelope(def) : null), [def, visible]);

  const shape = useMemo(() => {
    if (!env) return null;
    const sh = new Shape(env.section.map(([x, z]) => ({ x, y: z }) as never));
    if (env.hole) sh.holes.push(new Path(env.hole.map(([x, z]) => ({ x, y: z }) as never)));
    return sh;
  }, [env]);
  const outline = useMemo(() => {
    if (!env) return null;
    const loop = (pts: [number, number][]) =>
      new Float32Array([...pts, pts[0]].flatMap(([x, z]) => [x, 0, z]));
    return [loop(env.section), ...(env.hole ? [loop(env.hole)] : [])];
  }, [env]);

  useFrame(() => {
    if (plane.current) plane.current.rotation.z = useRobotStore.getState().q[0];
  });

  if (!env || !shape || !outline) return null;
  const sweep = env.j1Max - env.j1Min;
  return (
    <group>
      <group ref={plane}>
        {/* Shape is drawn in x-y; turn it up into the arm's x-z plane. */}
        <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={2}>
          <shapeGeometry args={[shape, 1]} />
          <meshBasicMaterial
            color={0x4ea1ff}
            transparent
            opacity={0.12}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {outline.map((pts, i) => (
          <line key={i}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[pts, 3]} />
            </bufferGeometry>
            <lineBasicMaterial color={0x4ea1ff} transparent opacity={0.8} />
          </line>
        ))}
      </group>
      <mesh position={[0, 0, 1.5]} renderOrder={1}>
        <ringGeometry args={[env.maxRadius - 6, env.maxRadius, 96, 1, env.j1Min, sweep]} />
        <meshBasicMaterial color={0x4ea1ff} transparent opacity={0.6} side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0, 1]} renderOrder={1}>
        <circleGeometry args={[env.maxRadius, 96, env.j1Min, sweep]} />
        <meshBasicMaterial
          color={0x4ea1ff}
          transparent
          opacity={0.05}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
