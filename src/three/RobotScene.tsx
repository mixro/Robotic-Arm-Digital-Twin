import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import { CameraRig, CAMERA_PRESETS, CAMERA_TARGET } from './CameraRig';
import { RobotModel } from './RobotModel';
import { Workcell } from './Workcell';
import { PlannedPath } from './overlays/PlannedPath';
import { TcpTrace } from './overlays/TcpTrace';
import { WaypointMarkers } from './overlays/WaypointMarkers';
import { WorkspaceEnvelope } from './overlays/WorkspaceEnvelope';
import { WorldAxes } from './overlays/WorldAxes';

/** Advances the simulation once per rendered frame (fixed 1 ms steps inside). */
function SimulationDriver() {
  const advance = useRobotStore((s) => s.advance);
  useFrame((_, dt) => advance(dt));
  return null;
}

function Environment() {
  return (
    <>
      <color attach="background" args={[0x0b0d10]} />
      <fog attach="fog" args={[0x0b0d10, 4, 9]} />
      <hemisphereLight args={[0xdfe8ff, 0x20242a, 0.9]} />
      <directionalLight
        position={[1.8, 3, 1.6]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-1.5}
        shadow-camera-right={1.5}
        shadow-camera-top={1.5}
        shadow-camera-bottom={-1.5}
      />
      <directionalLight position={[-2, 1.5, -2]} intensity={0.6} color={0xffc9a0} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12, 12]} />
        <meshStandardMaterial color={0x14171b} roughness={0.95} />
      </mesh>
      <gridHelper args={[4, 40, 0x39414b, 0x22282f]} position={[0, 0.001, 0]} />
    </>
  );
}

/**
 * 3D viewport. The robot lives in a Z-up, millimetre frame; this is the single place where it
 * is converted to Three.js' Y-up metres (rotate -90° about X, scale 0.001).
 */
export function RobotScene() {
  const def = useRobotStore((s) => s.definition);
  const clearSelection = useUiStore((s) => s.selectPart);
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 38, near: 0.01, far: 50, position: CAMERA_PRESETS.iso }}
      onPointerMissed={() => clearSelection(null)}
    >
      <Environment />
      <group rotation={[-Math.PI / 2, 0, 0]} scale={0.001}>
        <WorldAxes />
        <RobotModel def={def} />
        <Workcell />
        <TcpTrace />
        <PlannedPath />
        <WaypointMarkers />
        <WorkspaceEnvelope />
      </group>
      <OrbitControls makeDefault target={CAMERA_TARGET} enableDamping />
      <CameraRig />
      <SimulationDriver />
    </Canvas>
  );
}
