import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useRobotStore } from '../store/robotStore';
import type { CellLayout } from '../types/workcell';
import { useUiStore, type CameraPreset } from '../store/uiStore';

// Positions in Three.js world units (metres, Y-up).
export const CAMERA_PRESETS: Record<CameraPreset, [number, number, number]> = {
  iso: [1.65, 1.2, 1.75],
  front: [2.3, 0.6, 0],
  side: [0.25, 0.6, 2.3],
  top: [0.25, 2.9, 0.01],
};
export const CAMERA_TARGET: [number, number, number] = [0.2, 0.38, 0];

/** Floor extent of a cell in mm: robots (with their reach) and stations. */
export function cellBounds(layout: CellLayout) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  const add = (x: number, y: number, r: number) => {
    x0 = Math.min(x0, x - r);
    x1 = Math.max(x1, x + r);
    y0 = Math.min(y0, y - r);
    y1 = Math.max(y1, y + r);
  };
  for (const r of layout.robots) add(r.position[0], r.position[1], 400);
  for (const s of layout.workcell.stations) {
    // The line runs on past the robots at both ends: frame the stops, not its full length.
    if (layout.track && s.kind === 'conveyor') continue;
    add(s.center[0] - s.size[0] / 2, s.center[1] - s.size[1] / 2, 0);
    add(s.center[0] + s.size[0] / 2, s.center[1] + s.size[1] / 2, 0);
  }
  return { x0, x1, y0, y1 };
}

/**
 * Camera presets framed on a cell: centred on its middle and pulled back for its size, and
 * further in a view that is narrower than it is tall (a phone).
 */
export function presetFor(preset: CameraPreset, layout: CellLayout, aspect = 1) {
  if (layout.id === 'single') return { position: CAMERA_PRESETS[preset], target: CAMERA_TARGET };
  const b = cellBounds(layout);
  // Robot frame (x, y) is Three.js (x, -z) in metres.
  const target: [number, number, number] = [(b.x0 + b.x1) / 2000, 0.3, -(b.y0 + b.y1) / 2000];
  const p = CAMERA_PRESETS[preset];
  const k = Math.max(1, Math.max(b.x1 - b.x0, b.y1 - b.y0) / 1650) * Math.max(1, 0.85 / aspect);
  const position: [number, number, number] = [
    target[0] + (p[0] - CAMERA_TARGET[0]) * k,
    target[1] + (p[1] - CAMERA_TARGET[1]) * k,
    target[2] + (p[2] - CAMERA_TARGET[2]) * k,
  ];
  return { position, target };
}

export function CameraRig() {
  const { camera, controls, get } = useThree();
  const { preset, nonce } = useUiStore((s) => s.camera);
  const layout = useRobotStore((s) => s.layout);
  useEffect(() => {
    // Read once, not followed: opening a panel must not throw away the user's own view.
    const { width, height } = get().size;
    const { position, target } = presetFor(
      preset,
      layout,
      width && height ? width / height : undefined,
    );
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
  }, [camera, controls, get, preset, nonce, layout]);
  return null;
}
