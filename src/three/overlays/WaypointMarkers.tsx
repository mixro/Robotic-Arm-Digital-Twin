import { Html } from '@react-three/drei';
import { Matrix4 } from 'three';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';
import type { Mat4 } from '../../utils/math';

const toMatrix4 = (m: Mat4) =>
  new Matrix4().set(
    ...(m as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ]),
  );

/** Taught points: a small tool frame and a name tag at each waypoint (Program tab only). */
export function WaypointMarkers() {
  const waypoints = useRobotStore((s) => s.waypoints);
  const program = useRobotStore((s) => s.program);
  const visible = useUiStore((s) => s.showPath && s.jobTab === 'program');
  if (!visible) return null;
  const nextId = program.instructions[program.index]?.waypointId;
  return (
    <>
      {waypoints.map((w) => (
        <group key={w.id} matrixAutoUpdate={false} matrix={toMatrix4(w.pose)}>
          <axesHelper args={[40]} />
          <mesh>
            <sphereGeometry args={[6, 12, 8]} />
            <meshBasicMaterial color={w.id === nextId ? 0xff7a1a : 0xc9d0d8} />
          </mesh>
          <Html distanceFactor={0.9} position={[0, 0, 0]} style={{ pointerEvents: 'none' }}>
            <span className={`wp-tag${w.id === nextId ? ' next' : ''}`}>{w.name}</span>
          </Html>
        </group>
      ))}
    </>
  );
}
