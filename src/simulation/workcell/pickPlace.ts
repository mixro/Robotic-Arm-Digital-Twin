import type { StationDefinition, WorkcellDefinition } from '../../types/workcell';
import { getPosition, poseFromXyzAbc, type Mat4 } from '../../utils/math';
import type { MotionType } from '../motion/program';
import { yawOf, type WorkObjectState } from './objects';

export type ScenarioAction =
  | { kind: 'move'; motion: MotionType; target: Mat4 }
  | { kind: 'home' }
  | { kind: 'gripper'; action: 'open' | 'close'; expectPart: boolean };

export type StepStatus = 'pending' | 'active' | 'done' | 'error';

export interface ScenarioStep {
  id: string;
  label: string;
  detail: string;
  action: ScenarioAction;
}

export interface ScenarioPlan {
  /** e.g. "Stand A → Stand B" */
  route: string;
  steps: ScenarioStep[];
}

/** Tool pointing straight down, fingers aligned with the part's yaw. */
const toolDown = (p: [number, number, number], yaw: number): Mat4 =>
  poseFromXyzAbc(p, [yaw, Math.PI / 2, 0]);

const above = (p: [number, number, number], h: number): [number, number, number] => [
  p[0],
  p[1],
  p[2] + h,
];

/**
 * Plan one pick-and-place cycle: take the part from where it rests and put it on the centre of
 * `destination`. Approaches and departures are straight LIN moves along the vertical; transfers
 * between them are PTP moves (fast, any path, well clear of the stands).
 */
export function planPickAndPlace(
  cell: WorkcellDefinition,
  part: WorkObjectState,
  from: StationDefinition,
  destination: StationDefinition,
): ScenarioPlan {
  const pick = getPosition(part.pose) as [number, number, number];
  const yaw = yawOf(part.pose);
  const place: [number, number, number] = [
    destination.center[0],
    destination.center[1],
    destination.size[2] + part.def.sizeMm / 2,
  ];
  const h = cell.approachHeightMm;
  const name = part.def.name.toLowerCase();
  const steps: ScenarioStep[] = [
    {
      id: 'init',
      label: 'Initialize',
      detail: 'Open the gripper',
      action: { kind: 'gripper', action: 'open', expectPart: false },
    },
    {
      id: 'above-pick',
      label: 'Move above part',
      detail: `PTP to ${h} mm above the ${name} on ${from.name}`,
      action: { kind: 'move', motion: 'PTP', target: toolDown(above(pick, h), yaw) },
    },
    {
      id: 'approach',
      label: 'Approach',
      detail: `LIN down ${h} mm to the grasp point`,
      action: { kind: 'move', motion: 'LIN', target: toolDown(pick, yaw) },
    },
    {
      id: 'grip',
      label: 'Grip and attach',
      detail: `Close the gripper on the ${name}`,
      action: { kind: 'gripper', action: 'close', expectPart: true },
    },
    {
      id: 'lift',
      label: 'Lift',
      detail: `LIN up ${h} mm`,
      action: { kind: 'move', motion: 'LIN', target: toolDown(above(pick, h), yaw) },
    },
    {
      id: 'transfer',
      label: 'Move to destination',
      detail: `PTP to ${h} mm above ${destination.name}`,
      action: { kind: 'move', motion: 'PTP', target: toolDown(above(place, h), 0) },
    },
    {
      id: 'lower',
      label: 'Lower',
      detail: `LIN down ${h} mm onto ${destination.name}`,
      action: { kind: 'move', motion: 'LIN', target: toolDown(place, 0) },
    },
    {
      id: 'release',
      label: 'Release and detach',
      detail: 'Open the gripper',
      action: { kind: 'gripper', action: 'open', expectPart: false },
    },
    {
      id: 'retract',
      label: 'Retract',
      detail: `LIN up ${h} mm`,
      action: { kind: 'move', motion: 'LIN', target: toolDown(above(place, h), 0) },
    },
    { id: 'home', label: 'Return home', detail: 'PTP to Home', action: { kind: 'home' } },
  ];
  return { route: `${from.name} → ${destination.name}`, steps };
}
