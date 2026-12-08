import type { Vec3 } from '../../types/robot';

/** Tool centre point: a small sphere with the tool frame axes (x red, y green, z blue). */
export function TcpMarker({ offset }: { offset: Vec3 }) {
  return (
    <group position={offset}>
      <mesh>
        <sphereGeometry args={[7, 16, 12]} />
        <meshBasicMaterial color={0xffd166} />
      </mesh>
      <axesHelper args={[70]} />
    </group>
  );
}
