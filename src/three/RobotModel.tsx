import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { useRobotStore } from '../store/robotStore';
import { useUiStore } from '../store/uiStore';
import type { RobotDefinition, Vec3 } from '../types/robot';
import { Decal } from './Decal';
import { FlexHose, type HoseEnd } from './FlexHose';
import { GripperFingers } from './Gripper';
import { JointDrive } from './JointDrive';
import { applyJointAngles } from './jointChain';
import { LinkVisual } from './LinkVisual';
import { ToolEffects, ToolVisual } from './ToolVisual';
import { TcpMarker } from './overlays/TcpMarker';

// Lettering on the -y side and on the +y side, read upright or along the arm.
const Q = Math.PI / 2;
const UPRIGHT: Vec3 = [Q, 0, 0];
const UPRIGHT_BACK: Vec3 = [Q, Math.PI, 0];
const ALONG: Vec3 = [Q, 0, Q];
const ALONG_BACK: Vec3 = [Q, Math.PI, Q];

/** Cables between the links: column to upper arm, over the elbow, and along to the tool. */
const HOSES: { from: HoseEnd; to: HoseEnd; radius: number }[] = [
  {
    from: { joint: 0, at: [-62, 80, 304], dir: [-20, 10, 190] },
    to: { joint: 1, at: [-66, 0, 90], dir: [0, 0, 170] },
    radius: 8,
  },
  {
    from: { joint: 1, at: [-60, 0, 242], dir: [-10, 0, 230] },
    to: { joint: 2, at: [34, 0, 94], dir: [190, 0, 0] },
    radius: 8,
  },
  {
    from: { joint: 2, at: [50, 0, 94], dir: [150, 0, 0] },
    to: { joint: 3, at: [216, 0, 48], dir: [150, 0, -20] },
    radius: 7,
  },
  {
    from: { joint: 3, at: [234, 0, 48], dir: [110, 0, 60] },
    to: { joint: 4, at: [54, 0, 38], dir: [110, 0, -30] },
    radius: 5.5,
  },
];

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
  const root = useRef<Group>(null);
  const joints = useRef<Group[]>([]);
  const tool = useRobotStore((s) => s.robots.find((r) => r.id === robotId)?.tool ?? 'gripper');
  const xray = useUiStore((s) => s.xray);
  const showFrames = useUiStore((s) => s.showFrames);

  useFrame(() => {
    const r = useRobotStore.getState().robots.find((x) => x.id === robotId);
    if (r) applyJointAngles(def, joints.current, r.q);
  });

  const linksAt = (index: number) =>
    def.links
      // The other tools replace the gripper body.
      .filter((l) => l.attachedTo === index && (l.id !== 'gripper' || tool === 'gripper'))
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
        {xray && <JointDrive joint={i} robotId={robotId} />}
        {/* Robot letter on the column, model name in the recess of the upper arm. */}
        {!xray && i === 0 && (
          <>
            <Decal text={robotId} size={[46, 46]} at={[18, -77.6, 262]} turn={UPRIGHT} />
            <Decal text={robotId} size={[46, 46]} at={[18, 77.6, 262]} turn={UPRIGHT_BACK} />
          </>
        )}
        {!xray && i === 1 && (
          <>
            <Decal text={def.name} size={[112, 26]} at={[0, -26.6, 175]} turn={ALONG} />
            <Decal text={def.name} size={[112, 26]} at={[0, 26.6, 175]} turn={ALONG_BACK} />
          </>
        )}
        {isLast && (
          <>
            {tool === 'gripper' ? (
              <GripperFingers robotId={robotId} active={active} />
            ) : (
              <ToolVisual tool={tool} robotId={robotId} active={active} />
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
    <group ref={root}>
      {linksAt(-1)}
      {buildFrom(0)}
      {HOSES.map((h, i) => (
        <FlexHose key={i} root={root} joints={joints} {...h} />
      ))}
    </group>
  );
}
