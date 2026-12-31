import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import type { RobotDefinition } from '../types/robot';
import { GripperFingers } from './Gripper';
import { applyJointAngles } from './jointChain';
import { LinkVisual } from './LinkVisual';
import { ToolEffects, ToolVisual } from './ToolVisual';
import { TcpMarker } from './overlays/TcpMarker';

/**
 * Builds the articulated robot from its definition: one nested group per joint (translate to
 * the pivot, then rotate about the joint axis), the same convention as forward kinematics.
 * Joint angles are read from the store every frame without React re-renders.
 */
export function RobotModel({
  def,
  robotId,
  active,
  onActivate,
}: {
  def: RobotDefinition;
  robotId: string;
  /** The selected robot: its parts highlight when picked. */
  active: boolean;
  onActivate: () => void;
}) {
  const joints = useRef<Group[]>([]);
  const tool = useRobotStore((s) => s.robots.find((r) => r.id === robotId)?.tool ?? 'gripper');
  const showFrames = useUiStore((s) => s.showFrames);

  useFrame(() => {
    const r = useRobotStore.getState().robots.find((x) => x.id === robotId);
    if (r) applyJointAngles(def, joints.current, r.q);
  });

  const linksAt = (index: number) =>
    def.links
      .filter((l) => l.attachedTo === index)
      .map((l) => <LinkVisual key={l.id} link={l} active={active} onActivate={onActivate} />);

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
            {tool === 'gripper' ? (
              <GripperFingers def={def} robotId={robotId} active={active} />
            ) : (
              <ToolVisual tool={tool} def={def} />
            )}
            <ToolEffects robotId={robotId} def={def} />
            {active && <TcpMarker offset={def.gripper.tcpOffset} />}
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
