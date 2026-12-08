import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Line, LineBasicMaterial } from 'three';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';

const MAX_POINTS = 1500;
const MIN_SPACING_MM = 2;

/** Line following the TCP path, from forward kinematics in the store. */
export function TcpTrace() {
  const visible = useUiStore((s) => s.showTrace);
  const line = useMemo(() => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(MAX_POINTS * 3), 3));
    geometry.setDrawRange(0, 0);
    const l = new Line(
      geometry,
      new LineBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.8 }),
    );
    l.frustumCulled = false;
    return l;
  }, []);

  useEffect(() => {
    if (!visible) line.geometry.setDrawRange(0, 0);
  }, [visible, line]);

  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as LineBasicMaterial).dispose();
    },
    [line],
  );

  useFrame(() => {
    if (!visible) return;
    const [x, y, z] = useRobotStore.getState().tcp.position;
    const attr = line.geometry.getAttribute('position') as BufferAttribute;
    const arr = attr.array as Float32Array;
    let count = line.geometry.drawRange.count;
    if (count > 0) {
      const i = (count - 1) * 3;
      if (Math.hypot(arr[i] - x, arr[i + 1] - y, arr[i + 2] - z) < MIN_SPACING_MM) return;
    }
    if (count >= MAX_POINTS) {
      arr.copyWithin(0, 3);
      count = MAX_POINTS - 1;
    }
    arr.set([x, y, z], count * 3);
    line.geometry.setDrawRange(0, count + 1);
    attr.needsUpdate = true;
  });

  return <primitive object={line} visible={visible} />;
}
