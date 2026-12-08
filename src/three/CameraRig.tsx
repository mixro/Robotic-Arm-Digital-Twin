import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useRobotStore } from '../store/robotStore';
import { useUiStore, type CameraPreset } from '../store/uiStore';

// Positions in Three.js world units (metres, Y-up).
export const CAMERA_PRESETS: Record<CameraPreset, [number, number, number]> = {
  iso: [1.65, 1.2, 1.75],
  front: [2.3, 0.6, 0],
  side: [0.25, 0.6, 2.3],
  top: [0.25, 2.9, 0.01],
};
export const CAMERA_TARGET: [number, number, number] = [0.2, 0.38, 0];

/** Camera presets framed on a cell: centred on its middle and pulled back for its size. */
export function presetFor(preset: CameraPreset, layoutId: string) {
  if (layoutId !== 'handover') return { position: CAMERA_PRESETS[preset], target: CAMERA_TARGET };
  // The two-robot cell is centred 550 mm along X and about 1.6 times as wide.
  const target: [number, number, number] = [0.55, 0.3, 0];
  const p = CAMERA_PRESETS[preset];
  const k = 1.15;
  const position: [number, number, number] = [
    target[0] + (p[0] - CAMERA_TARGET[0]) * k,
    target[1] + (p[1] - CAMERA_TARGET[1]) * k,
    target[2] + (p[2] - CAMERA_TARGET[2]) * k,
  ];
  return { position, target };
}

export function CameraRig() {
  const { camera, controls } = useThree();
  const { preset, nonce } = useUiStore((s) => s.camera);
  const layoutId = useRobotStore((s) => s.layout.id);
  useEffect(() => {
    const { position, target } = presetFor(preset, layoutId);
    camera.position.set(...position);
    const c = controls as unknown as {
      target: { set(x: number, y: number, z: number): void };
      update(): void;
    } | null;
    if (c) {
      c.target.set(...target);
      c.update();
    } else {
      camera.lookAt(...target);
    }
  }, [camera, controls, preset, nonce, layoutId]);
  return null;
}
