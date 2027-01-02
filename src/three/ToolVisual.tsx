import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh, MeshBasicMaterial, PointLight, Points, PointsMaterial } from 'three';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import type { RobotDefinition } from '../types/robot';
import type { ToolKind } from '../types/workcell';
import { toolSolid } from './model/arm';
import { PickablePart } from './model/PartView';
import { cached } from './model/solid';

/**
 * Tools other than the two-finger gripper, in the flange frame (x points out of the flange).
 * Each one ends at the tool centre point, 130 mm out.
 */
export function ToolVisual({
  tool,
  robotId,
  active,
}: {
  tool: ToolKind;
  robotId: string;
  active: boolean;
}) {
  const selected = useUiStore((s) => active && s.selectedPart === 'gripper');
  const selectPart = useUiStore((s) => s.selectPart);
  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        if (!active) useRobotStore.getState().selectRobot(robotId);
        selectPart('gripper', null);
      }}
    >
      <PickablePart model={cached(`tool:${tool}`, () => toolSolid(tool))} selected={selected} />
    </group>
  );
}

const SPARKS = 48;
const PUFFS = 6;
const SPARK_SEEDS = Float32Array.from({ length: SPARKS * 3 }, (_, i) => (i * 0.618034) % 1);

/** What the tool gives off while it works: sparks, spray, a glue bead or the camera's light. */
export function ToolEffects({ robotId, def }: { robotId: string; def: RobotDefinition }) {
  const root = useRef<Group>(null);
  const sparks = useRef<Points>(null);
  const cone = useRef<Group>(null);
  const coneMaterial = useRef<MeshBasicMaterial>(null);
  const glow = useRef<Group>(null);
  const glowMaterial = useRef<MeshBasicMaterial>(null);
  const arc = useRef<PointLight>(null);
  const smoke = useRef<Group>(null);
  const mist = useRef<Points>(null);
  const tool = useRobotStore((s) => s.robots.find((r) => r.id === robotId)?.tool);

  useFrame(({ clock }) => {
    const effect = useRobotStore.getState().robots.find((r) => r.id === robotId)?.effect ?? null;
    if (!root.current) return;
    root.current.visible = effect !== null;
    if (arc.current) arc.current.intensity = 0;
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
    // The arc lights up everything around it and flickers; smoke rises from it.
    if (arc.current && welding)
      arc.current.intensity = 0.5 + 0.5 * Math.abs(Math.sin(t * 73) * Math.sin(t * 41));
    if (smoke.current) {
      smoke.current.visible = welding;
      smoke.current.children.forEach((puff, i) => {
        const life = (t * 0.55 + i / PUFFS) % 1;
        puff.position.set(-30 - life * 190, 14 * Math.sin(i * 2.4 + t), 14 * Math.cos(i * 1.7 + t));
        puff.scale.setScalar(12 + life * 46);
        ((puff as Mesh).material as MeshBasicMaterial).opacity = 0.16 * (1 - life) * life * 4;
      });
    }
    if (mist.current) {
      const painting = effect.kind === 'paint';
      mist.current.visible = painting;
      if (painting) {
        const a = mist.current.geometry.attributes.position;
        for (let i = 0; i < SPARKS; i++) {
          const life = (t * 3.2 + SPARK_SEEDS[i * 3]) % 1;
          const dir = SPARK_SEEDS[i * 3 + 1] * 2 * Math.PI;
          const r = 48 * life * Math.sqrt(SPARK_SEEDS[i * 3 + 2]);
          a.setXYZ(i, -20 + life * 135, Math.cos(dir) * r, Math.sin(dir) * r);
        }
        a.needsUpdate = true;
        (mist.current.material as PointsMaterial).color.setHex(effect.color ?? 0xffffff);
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
    <group position={def.gripper.tcpOffset}>
      {/* Always mounted for a welder: adding a light later would recompile every material. */}
      {tool === 'welder' && (
        <pointLight
          ref={arc}
          position={[-25, 0, 0]}
          color={0xbfe0ff}
          intensity={0}
          distance={1.4}
        />
      )}
      <group ref={root} visible={false}>
        <points ref={sparks}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[new Float32Array(SPARKS * 3), 3]}
            />
          </bufferGeometry>
          <pointsMaterial color={0xffc866} size={0.007} transparent opacity={0.95} />
        </points>
        <points ref={mist}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[new Float32Array(SPARKS * 3), 3]}
            />
          </bufferGeometry>
          <pointsMaterial size={0.009} transparent opacity={0.55} depthWrite={false} />
        </points>
        <group ref={smoke}>
          {Array.from({ length: PUFFS }, (_, i) => (
            <mesh key={i}>
              <icosahedronGeometry args={[1, 2]} />
              <meshBasicMaterial color={0xb9c2cb} transparent depthWrite={false} />
            </mesh>
          ))}
        </group>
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
    </group>
  );
}
