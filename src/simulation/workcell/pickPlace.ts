import type { StationDefinition, WorkcellDefinition } from '../../types/workcell';
import { getPosition, poseFromXyzAbc, type Mat4 } from '../../utils/math';
import type { MotionType } from '../motion/program';
import { dimsOf, yawOf, type ProcessMark, type WorkObjectState } from './objects';

export type ScenarioAction =
  /** `speed` slows the move down (fraction), e.g. along a weld seam. */
  | { kind: 'move'; motion: MotionType; target: Mat4; speed?: number }
  | { kind: 'joints'; q: number[] }
  | { kind: 'home' }
  | {
      kind: 'gripper';
      action: 'open' | 'close';
      expectPart: boolean;
      /** Close on this part only. */
      partId?: string;
      /** Opening leaves the held part fitted to a product instead of dropping it. */
      fit?: { product: string; point: string };
    }
  /** Finish a process on a part: leave a weld, glue bead or screw, or a coat of paint. */
  | { kind: 'apply'; partId: string; mark?: ProcessMark; paint?: number }
  /** Hold still for a while (e.g. a camera dwell). */
  | { kind: 'wait'; seconds: number }
  /** Mark a part as inspected (it may then pass the conveyor gate). */
  | { kind: 'mark'; partId: string };

export interface ToolEffect {
  kind: 'weld' | 'paint' | 'glue' | 'screw' | 'inspect';
  color?: number;
}

export type StepStatus = 'pending' | 'waiting' | 'active' | 'done' | 'error';

export interface ScenarioStep {
  id: string;
  label: string;
  detail: string;
  action: ScenarioAction;
  /** Shared station this step moves into; the robot must own its zone first. */
  zone?: string;
  /** The tool is working (sparks, spray, light) during this step. */
  effect?: ToolEffect;
}

export interface ScenarioPlan {
  /** e.g. "Stand A → Stand B" */
  route: string;
  steps: ScenarioStep[];
}

/** Tool pointing straight down, fingers aligned with the part's yaw. */
export const toolDown = (p: [number, number, number], yaw: number): Mat4 =>
  poseFromXyzAbc(p, [yaw, Math.PI / 2, 0]);

const above = (p: [number, number, number], h: number): [number, number, number] => [
  p[0],
  p[1],
  p[2] + h,
];

export interface TransferSpec {
  /** Part centre and yaw where it rests now, in the robot's base frame. */
  pick: [number, number, number];
  pickYaw: number;
  partName: string;
  fromName: string;
  /** Where the part centre goes, in the robot's base frame. */
  place: [number, number, number];
  placeYaw?: number;
  toName: string;
  approachHeightMm: number;
  /** Shared stations (zones) worked at while picking and while placing. */
  pickZone?: string;
  placeZone?: string;
  /** End with a PTP move home (default true). */
  home?: boolean;
}

/**
 * Plan one transfer: take a part from where it rests and put it down at `place`. Approaches and
 * departures are straight LIN moves along the vertical; transfers between them are PTP moves.
 */
export function planTransfer(t: TransferSpec): ScenarioPlan {
  const { pick, place, approachHeightMm: h } = t;
  const yaw = t.pickYaw;
  const placeYaw = t.placeYaw ?? 0;
  const name = t.partName.toLowerCase();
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
      detail: `PTP to ${h} mm above the ${name} on ${t.fromName}`,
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
      detail: `PTP to ${h} mm above ${t.toName}`,
      action: { kind: 'move', motion: 'PTP', target: toolDown(above(place, h), placeYaw) },
    },
    {
      id: 'lower',
      label: 'Lower',
      detail: `LIN down ${h} mm onto ${t.toName}`,
      action: { kind: 'move', motion: 'LIN', target: toolDown(place, placeYaw) },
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
      action: { kind: 'move', motion: 'LIN', target: toolDown(above(place, h), placeYaw) },
    },
  ];
  if (t.home !== false)
    steps.push({
      id: 'home',
      label: 'Return home',
      detail: 'PTP to Home',
      action: { kind: 'home' },
    });
  // Steps that work at a shared station need its zone: picking (above, down, grip, up) and
  // placing (arrive above, down, release, up). Transfers away and Home leave the zone.
  const zoneOf: Record<string, string | undefined> = {
    'above-pick': t.pickZone,
    approach: t.pickZone,
    grip: t.pickZone,
    lift: t.pickZone,
    transfer: t.placeZone,
    lower: t.placeZone,
    release: t.placeZone,
    retract: t.placeZone,
  };
  for (const st of steps) {
    const z = zoneOf[st.id];
    if (z) st.zone = z;
  }
  return { route: `${t.fromName} → ${t.toName}`, steps };
}

/**
 * Plan one pick-and-place cycle: take the part from where it rests and put it on the centre of
 * `destination`.
 */
export function planPickAndPlace(
  cell: WorkcellDefinition,
  part: WorkObjectState,
  from: StationDefinition,
  destination: StationDefinition,
  sharedStations: ReadonlySet<string> = new Set(),
): ScenarioPlan {
  return planTransfer({
    pick: getPosition(part.pose) as [number, number, number],
    pickYaw: yawOf(part.pose),
    partName: part.def.name,
    fromName: from.name,
    place: [
      destination.center[0],
      destination.center[1],
      destination.size[2] + dimsOf(part.def)[2] / 2,
    ],
    toName: destination.name,
    approachHeightMm: cell.approachHeightMm,
    pickZone: sharedStations.has(from.id) ? from.id : undefined,
    placeZone: sharedStations.has(destination.id) ? destination.id : undefined,
  });
}

/**
 * Plan an inspection: hover the camera (tool) over a part, dwell, mark it inspected, retract and
 * go home. `part` is the part centre in the robot's base frame.
 */
export function planInspection(
  part: [number, number, number],
  partId: string,
  partName: string,
  where: string,
  opts: { approachHeightMm: number; standoffMm: number; dwellS: number },
): ScenarioPlan {
  const h = opts.approachHeightMm;
  const scan = above(part, opts.standoffMm);
  const name = partName.toLowerCase();
  return {
    route: `Inspect ${name} at ${where}`,
    steps: [
      {
        id: 'above-part',
        label: 'Move above part',
        detail: `PTP to ${opts.standoffMm + h} mm above the ${name}`,
        action: { kind: 'move', motion: 'PTP', target: toolDown(above(scan, h), 0) },
      },
      {
        id: 'scan-pos',
        label: 'Approach',
        detail: `LIN down to ${opts.standoffMm} mm above the part`,
        action: { kind: 'move', motion: 'LIN', target: toolDown(scan, 0) },
      },
      {
        id: 'dwell',
        label: 'Inspect',
        detail: `Camera dwell ${opts.dwellS.toFixed(1)} s`,
        action: { kind: 'wait', seconds: opts.dwellS },
      },
      {
        id: 'mark',
        label: 'Mark inspected',
        detail: 'Signal the gate to let the part through',
        action: { kind: 'mark', partId },
      },
      {
        id: 'retract',
        label: 'Retract',
        detail: `LIN up ${h} mm`,
        action: { kind: 'move', motion: 'LIN', target: toolDown(above(scan, h), 0) },
      },
      { id: 'home', label: 'Return home', detail: 'PTP to Home', action: { kind: 'home' } },
    ],
  };
}
