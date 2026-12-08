import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import type { RobotDefinition } from '../types/robot';
import { GripperFingers } from './Gripper';
import { applyJointAngles } from './jointChain';
import { LinkVisual } from './LinkVisual';
import { TcpMarker } from './overlays/TcpMarker';

/**
 * Builds the articulated robot from its definition: one nested group per joint (translate to
 * the pivot, then rotate about the joint axis), the same convention as forward kinematics.
 * Joint angles are read from the store every frame without React re-renders.
 */
export function RobotModel({ def }: { def: RobotDefinition }) {
  const joints = useRef<Group[]>([]);
  const showFrames = useUiStore((s) => s.showFrames);

  useFrame(() => {
    applyJointAngles(def, joints.current, useRobotStore.getState().q);
  });

  const linksAt = (index: number) =>
    def.links.filter((l) => l.attachedTo === index).map((l) => <LinkVisual key={l.id} link={l} />);

  const buildFrom = (i: number): ReactNode => {
    if (i >= def.joints.length) return null;
    const isLast = i === def.joints.length - 1;
    return (
      <group
        ref={(g) => {
          if (g) joints.current[i] = g;
        }}
        position={def.joints[i].parentOffset}
      >
        {showFrames && <axesHelper args={[90]} />}
        {linksAt(i)}
        {isLast && (
          <>
            <GripperFingers def={def} />
            <TcpMarker offset={def.gripper.tcpOffset} />
          </>
        )}
        {buildFrom(i + 1)}
      </group>
    );
  };

  return (
    <group>
      {linksAt(-1)}
      {buildFrom(0)}
    </group>
  );
}
