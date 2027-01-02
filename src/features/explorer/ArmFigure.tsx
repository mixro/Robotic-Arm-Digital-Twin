import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useRef, type ReactNode, type RefObject } from 'react';
import type { Group } from 'three';
import { illustrativeArm as def } from '../../data/robots/illustrative-6axis';
import { applyJointAngles } from '../../three/jointChain';
import { finger, linkSolid } from '../../three/model/arm';
import { PickablePart } from '../../three/model/PartView';
import { cached } from '../../three/model/solid';
import type { PartId, Vec3 } from '../../types/robot';
import { armPose } from './cycle';

/** Where each link goes when the arm is taken apart, relative to the link before it. */
const APART: Vec3[] = [
  [0, 0, 110],
  [0, 0, 120],
  [0, 0, 130],
  [150, 0, 0],
  [110, 0, 0],
  [80, 0, 0],
];
const GRIPPER_APART = 90;

/** Pose for taking the arm apart: upright, with the forearm level. */
const STRAIGHT = [0, 0, 0, 0, 0, 0];

/** The robot of the explorer: it follows the demo cycle and can be pulled apart link by link. */
export function ArmFigure({
  clock,
  apart,
  xray,
  selected,
  onSelect,
}: {
  clock: RefObject<{ t: number }>;
  /** 0 assembled, 1 fully apart; eased by the scene. */
  apart: RefObject<number>;
  xray: boolean;
  /** Selected link, or 'all'. */
  selected: PartId | 'all' | null;
  onSelect: (link: PartId) => void;
}) {
  const joints = useRef<Group[]>([]);
  const tool = useRef<Group>(null);
  const fingers = useRef<Group[]>([]);

  useFrame(() => {
    const k = apart.current;
    const { q, opening } = armPose(clock.current.t);
    applyJointAngles(
      def,
      joints.current,
      q.map((v, i) => v + (STRAIGHT[i] - v) * Math.min(1, k * 2.5)),
    );
    joints.current.forEach((j, i) => {
      const o = def.joints[i].parentOffset;
      const a = APART[i];
      j.position.set(o[0] + a[0] * k, o[1] + a[1] * k, o[2] + a[2] * k);
    });
    if (tool.current) tool.current.position.x = GRIPPER_APART * k;
    fingers.current.forEach((f, i) => (f.position.y = ((i ? -1 : 1) * opening) / 2));
  });

  const pick = (id: PartId) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onSelect(id);
  };
  const link = (id: PartId) => (
    <group onClick={pick(id)}>
      <PickablePart
        model={cached(`link:${id}`, () => linkSolid(id))}
        selected={selected === id || selected === 'all'}
        xray={xray}
      />
    </group>
  );
  const chain = (i: number): ReactNode =>
    i < def.joints.length && (
      <group
        ref={(g) => {
          if (g) joints.current[i] = g;
        }}
      >
        {link(`j${i + 1}` as PartId)}
        {i === def.joints.length - 1 && (
          <group ref={tool} onClick={pick('gripper')}>
            {link('gripper')}
            {[0, 1].map((k) => (
              <group
                key={k}
                ref={(g) => {
                  if (g) fingers.current[k] = g;
                }}
                rotation={[k ? Math.PI : 0, 0, 0]}
              >
                <PickablePart
                  model={cached('finger', finger)}
                  selected={selected === 'gripper' || selected === 'all'}
                />
              </group>
            ))}
          </group>
        )}
        {chain(i + 1)}
      </group>
    );
  return (
    <group>
      {link('base')}
      {chain(0)}
    </group>
  );
}
