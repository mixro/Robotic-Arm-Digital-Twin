import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import { finger } from './model/arm';
import { PickablePart } from './model/PartView';
import { cached } from './model/solid';

/** Two parallel fingers driven by the gripper opening in the store. */
export function GripperFingers({ robotId, active }: { robotId: string; active: boolean }) {
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const selected = useUiStore((s) => active && s.selectedPart === 'gripper');
  const selectPart = useUiStore((s) => s.selectPart);

  useFrame(() => {
    const r = useRobotStore.getState().robots.find((x) => x.id === robotId);
    if (!r) return;
    const y = r.gripperOpening / 2;
    if (left.current) left.current.position.y = y;
    if (right.current) right.current.position.y = -y;
  });

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        if (!active) useRobotStore.getState().selectRobot(robotId);
        selectPart('gripper', null);
      }}
    >
      {[left, right].map((ref, i) => (
        // The second finger is the first one turned half a turn about the flange axis.
        <group key={i} ref={ref} rotation={[i ? Math.PI : 0, 0, 0]}>
          <PickablePart model={cached('finger', finger)} selected={selected} />
        </group>
      ))}
    </group>
  );
}
