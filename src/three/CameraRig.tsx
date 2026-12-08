import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useUiStore, type CameraPreset } from '../store/uiStore';

// Positions in Three.js world units (metres, Y-up).
export const CAMERA_PRESETS: Record<CameraPreset, [number, number, number]> = {
  iso: [1.65, 1.2, 1.75],
  front: [2.3, 0.6, 0],
  side: [0.25, 0.6, 2.3],
  top: [0.25, 2.9, 0.01],
};
export const CAMERA_TARGET: [number, number, number] = [0.2, 0.38, 0];

export function CameraRig() {
  const { camera, controls } = useThree();
  const { preset, nonce } = useUiStore((s) => s.camera);
  useEffect(() => {
    camera.position.set(...CAMERA_PRESETS[preset]);
    const c = controls as unknown as {
      target: { set(x: number, y: number, z: number): void };
      update(): void;
    } | null;
    if (c) {
      c.target.set(...CAMERA_TARGET);
      c.update();
    } else {
      camera.lookAt(...CAMERA_TARGET);
    }
  }, [camera, controls, preset, nonce]);
  return null;
}
