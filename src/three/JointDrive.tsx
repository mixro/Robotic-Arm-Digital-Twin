import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { useRobotStore } from '../store/robotStore';
import { DRIVES, driveRotor, driveStator } from './model/arm';
import { PartView } from './model/PartView';
import { cached } from './model/solid';

/** Turns of the motor per turn of the joint. Real ones are about 100; this stays visible. */
export const SHOWN_RATIO = 20;

const TURN = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] } as const;

/** Motor, gear and encoder of one joint, shown in the X-ray view and turning with the joint. */
export function JointDrive({ joint, robotId }: { joint: number; robotId: string }) {
  const rotor = useRef<Group>(null);
  const d = DRIVES[joint];
  useFrame(() => {
    const r = useRobotStore.getState().robots.find((x) => x.id === robotId);
    if (r && rotor.current) rotor.current.rotation.y = r.q[joint] * SHOWN_RATIO;
  });
  const [x, y, z] = TURN[d.axis];
  return (
    <group position={d.at} rotation={[x, y, z]}>
      <PartView model={cached(`stator:${joint}`, () => driveStator(d.r, d.length))} />
      <group ref={rotor}>
        <PartView model={cached(`rotor:${joint}`, () => driveRotor(d.r, d.length))} />
      </group>
    </group>
  );
}
