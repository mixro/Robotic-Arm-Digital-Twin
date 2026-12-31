import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { type Group, type MeshBasicMaterial, type Points } from 'three';
import { useRobotStore } from '../store/robotStore';
import type { RobotDefinition } from '../types/robot';
import type { ToolKind } from '../types/workcell';

const steel = <meshStandardMaterial color={0x9aa3ad} roughness={0.3} metalness={0.7} />;
const dark = <meshStandardMaterial color={0x2b3038} roughness={0.5} metalness={0.2} />;

/** Cylinder along the flange x axis, from x0 to x1. */
function Tube({
  x0,
  x1,
  r0,
  r1 = r0,
  children,
}: {
  x0: number;
  x1: number;
  r0: number;
  r1?: number;
  children: React.ReactNode;
}) {
  return (
    <mesh position={[(x0 + x1) / 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
      <cylinderGeometry args={[r1, r0, x1 - x0, 20]} />
      {children}
    </mesh>
  );
}

/**
 * Tools other than the two-finger gripper, in the flange frame (x points out of the flange).
 * Each one ends at the tool centre point, 130 mm out.
 */
export function ToolVisual({ tool, def }: { tool: ToolKind; def: RobotDefinition }) {
  const tcp = def.gripper.tcpOffset[0];
  switch (tool) {
    case 'vacuum':
      return (
        <group>
          <Tube x0={84} x1={112} r0={11}>
            {steel}
          </Tube>
          <Tube x0={112} x1={tcp} r0={13} r1={27}>
            <meshStandardMaterial color={0x1f5fae} roughness={0.7} />
          </Tube>
        </group>
      );
    case 'welder':
      return (
        <group>
          <Tube x0={84} x1={108} r0={12} r1={9}>
            <meshStandardMaterial color={0xb87333} metalness={0.7} roughness={0.35} />
          </Tube>
          <Tube x0={108} x1={tcp} r0={8} r1={3}>
            {steel}
          </Tube>
        </group>
      );
    case 'sprayer':
      return (
        <group>
          <Tube x0={84} x1={106} r0={16}>
            {steel}
          </Tube>
          <Tube x0={106} x1={118} r0={9} r1={14}>
            {dark}
          </Tube>
          <mesh position={[60, 0, 44]} castShadow>
            <cylinderGeometry args={[17, 17, 46, 20]} />
            <meshStandardMaterial color={0xe9ecef} roughness={0.4} />
          </mesh>
        </group>
      );
    case 'screwdriver':
      return (
        <group>
          <Tube x0={84} x1={104} r0={17} r1={11}>
            <meshStandardMaterial color={0xf2b705} roughness={0.5} />
          </Tube>
          <Tube x0={104} x1={tcp} r0={4}>
            {steel}
          </Tube>
        </group>
      );
    case 'camera':
      return (
        <group>
          <Tube x0={84} x1={104} r0={20}>
            {dark}
          </Tube>
          <Tube x0={104} x1={107} r0={15}>
            <meshStandardMaterial color={0x4ea1ff} emissive={0x4ea1ff} emissiveIntensity={0.8} />
          </Tube>
        </group>
      );
    default:
      return null;
  }
}

const SPARKS = 26;
const SPARK_SEEDS = Float32Array.from({ length: SPARKS * 3 }, (_, i) => (i * 0.618034) % 1);

/** What the tool gives off while it works: sparks, spray, a glue bead or the camera's light. */
export function ToolEffects({ robotId, def }: { robotId: string; def: RobotDefinition }) {
  const root = useRef<Group>(null);
  const sparks = useRef<Points>(null);
  const cone = useRef<Group>(null);
  const coneMaterial = useRef<MeshBasicMaterial>(null);
  const glow = useRef<Group>(null);
  const glowMaterial = useRef<MeshBasicMaterial>(null);

  useFrame(({ clock }) => {
    const effect = useRobotStore.getState().robots.find((r) => r.id === robotId)?.effect ?? null;
    if (!root.current) return;
    root.current.visible = effect !== null;
    if (!effect) return;
    const t = clock.elapsedTime;
    const welding = effect.kind === 'weld';
    const beam = effect.kind === 'paint' || effect.kind === 'inspect';
    if (sparks.current) {
      sparks.current.visible = welding;
      if (welding) {
        const a = sparks.current.geometry.attributes.position;
        for (let i = 0; i < SPARKS; i++) {
          const life = (t * 2.6 + SPARK_SEEDS[i * 3]) % 1;
          const dir = SPARK_SEEDS[i * 3 + 1] * 2 * Math.PI;
          const v = 30 + 60 * SPARK_SEEDS[i * 3 + 2];
          // The tool points down: -x of the flange is up.
          a.setXYZ(
            i,
            -life * 60 * (1.4 - 1.8 * life),
            Math.cos(dir) * v * life,
            Math.sin(dir) * v * life,
          );
        }
        a.needsUpdate = true;
      }
    }
    if (cone.current && coneMaterial.current) {
      cone.current.visible = beam;
      coneMaterial.current.color.setHex(effect.color ?? 0x59d0ff);
      coneMaterial.current.opacity = effect.kind === 'paint' ? 0.32 : 0.16 + 0.08 * Math.sin(t * 9);
    }
    if (glow.current && glowMaterial.current) {
      glow.current.visible = !beam;
      const k = welding ? 1 + 0.5 * Math.sin(t * 90) : 0.6;
      glow.current.scale.setScalar(k);
      glowMaterial.current.color.setHex(
        welding ? 0xdff2ff : effect.kind === 'glue' ? 0xf5d76e : 0xffc04d,
      );
    }
  });

  return (
    <group ref={root} position={def.gripper.tcpOffset} visible={false}>
      <points ref={sparks}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[new Float32Array(SPARKS * 3), 3]} />
        </bufferGeometry>
        <pointsMaterial color={0xffc866} size={0.007} transparent opacity={0.95} />
      </points>
      <group ref={glow}>
        <mesh>
          <sphereGeometry args={[7, 12, 12]} />
          <meshBasicMaterial ref={glowMaterial} transparent opacity={0.9} />
        </mesh>
      </group>
      <group ref={cone}>
        {/* From the nozzle down to the work, 120 mm away. */}
        <mesh position={[54, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[52, 130, 28, 1, true]} />
          <meshBasicMaterial ref={coneMaterial} transparent depthWrite={false} side={2} />
        </mesh>
      </group>
    </group>
  );
}
