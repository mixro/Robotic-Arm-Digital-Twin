import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Matrix4, Object3D } from 'three';
import type { Mat4 } from '../utils/math';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import { CameraRig, CAMERA_PRESETS, CAMERA_TARGET, cellBounds } from './CameraRig';
import { Hall } from './Hall';
import { RobotModel } from './RobotModel';
import { StudioLight } from './StudioLight';
import { Workcell } from './Workcell';
import { PlannedPath } from './overlays/PlannedPath';
import { TcpTrace } from './overlays/TcpTrace';
import { WaypointMarkers } from './overlays/WaypointMarkers';
import { WorkspaceEnvelope } from './overlays/WorkspaceEnvelope';
import { WorldAxes } from './overlays/WorldAxes';

const BACKDROP = 0x20252b;

/** Advances the simulation once per rendered frame (fixed 1 ms steps inside). */
function SimulationDriver() {
  const advance = useRobotStore((s) => s.advance);
  useFrame((_, dt) => advance(dt));
  return null;
}

function Environment() {
  const layout = useRobotStore((s) => s.layout);
  const target = useMemo(() => new Object3D(), []);
  // Shadows, floor, grid and fog grow with the cell, from one arm to a ten-arm line.
  const b = cellBounds(layout);
  const cx = (b.x0 + b.x1) / 2000;
  const cz = -(b.y0 + b.y1) / 2000;
  const reach = Math.max(1.5, (Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2000) * 1.15);
  const k = reach / 1.5;
  const grid = Math.max(4, Math.ceil(reach * 2 + 1));
  return (
    <>
      <color attach="background" args={[BACKDROP]} />
      <fog attach="fog" args={[BACKDROP, 4.5 * k, 11 * k]} />
      <StudioLight intensity={0.5} />
      <hemisphereLight args={[0xdfe8ff, 0x20242a, 0.5]} />
      <directionalLight
        key={layout.id}
        position={[cx + 1.8 * k, 3 * k, cz + 1.6 * k]}
        target={target}
        intensity={1.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-far={12 * k}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-2, 1.5, -2]} intensity={0.6} color={0xffc9a0} />
      <primitive object={target} position={[cx, 0, cz]} />
      <gridHelper
        key={grid}
        args={[grid, grid * 10, 0x4b535b, 0x5b636b]}
        position={[Math.round(cx * 10) / 10, 0.0012, Math.round(cz * 10) / 10]}
      />
    </>
  );
}

const toMatrix4 = (m: Mat4) => new Matrix4().set(...(m as Parameters<Matrix4['set']>));

/** A robot at its base pose in the cell. */
function PlacedRobot({ id, base, active }: { id: string; base: Mat4; active: boolean }) {
  const def = useRobotStore((s) => s.definition);
  const selectRobot = useRobotStore((s) => s.selectRobot);
  const matrix = useMemo(() => toMatrix4(base), [base]);
  return (
    <group matrixAutoUpdate={false} matrix={matrix}>
      <RobotModel def={def} robotId={id} active={active} onActivate={() => selectRobot(id)} />
    </group>
  );
}

/** Overlays for the selected robot, drawn in its base frame. */
function ActiveRobotOverlays() {
  const active = useRobotStore((s) => s.activeRobot);
  const base = useRobotStore((s) => s.robots.find((r) => r.id === s.activeRobot)!.base);
  const matrix = useMemo(() => toMatrix4(base), [base]);
  return (
    <group matrixAutoUpdate={false} matrix={matrix}>
      {/* Remount the trace when the selection changes so it starts clean. */}
      <TcpTrace key={active} />
      <PlannedPath />
      <WaypointMarkers />
      <WorkspaceEnvelope />
    </group>
  );
}

/**
 * 3D viewport. The cell lives in a Z-up, millimetre world frame; this is the single place where
 * it is converted to Three.js' Y-up metres (rotate -90° about X, scale 0.001).
 */
export function RobotScene() {
  const ids = useRobotStore(useShallow((s) => s.robots.map((r) => r.id)));
  const bases = useRobotStore(useShallow((s) => s.robots.map((r) => r.base)));
  const active = useRobotStore((s) => s.activeRobot);
  const clearSelection = useUiStore((s) => s.selectPart);
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ fov: 38, near: 0.01, far: 50, position: CAMERA_PRESETS.iso }}
      onPointerMissed={() => clearSelection(null)}
    >
      <Environment />
      <group rotation={[-Math.PI / 2, 0, 0]} scale={0.001}>
        <WorldAxes />
        {ids.map((id, i) => (
          <PlacedRobot key={id} id={id} base={bases[i]} active={id === active} />
        ))}
        <Hall />
        <Workcell />
        <ActiveRobotOverlays />
      </group>
      <OrbitControls makeDefault target={CAMERA_TARGET} enableDamping />
      <CameraRig />
      <SimulationDriver />
    </Canvas>
  );
}
