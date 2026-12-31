import type { ProductPoint, StationDefinition } from '../../types/workcell';
import {
  getPosition,
  invertRigid,
  multiply,
  poseFromXyzAbc,
  rotation,
  translation,
  type Mat4,
} from '../../utils/math';
import { degToRad } from '../../utils/units';
import type { RobotController } from '../motion/controller';
import { forwardKinematics } from '../kinematics/fk';
import {
  dimsOf,
  footprintOf,
  graspHeight,
  supportUnder,
  yawOf,
  type ProcessMark,
  type WorkObjectState,
} from '../workcell/objects';
import {
  toolDown,
  type ScenarioPlan,
  type ScenarioStep,
  type ToolEffect,
} from '../workcell/pickPlace';
import type { SharedWorld } from '../cell/world';
import type { Instruction, ProcessOp, Target } from './language';

/**
 * Turns one instruction into motion steps for one robot, from where everything is right now.
 * Positions are looked up in world coordinates and converted to the robot's base frame.
 */

type P3 = [number, number, number];

export class PlanError extends Error {}
const fail = (message: string): never => {
  throw new PlanError(message);
};

const PAINT_STANDOFF_MM = 120;
const INSPECT_STANDOFF_MM = 110;
/** Clearance over the work while moving to and from a process. */
const PROCESS_RETRACT_MM = 80;
const DWELL_S: Record<ProcessOp, number> = { weld: 1, glue: 1, screw: 0.8, inspect: 1.2 };
const SEAM_SPEED: Partial<Record<ProcessOp, number>> = { weld: 0.12, glue: 0.2 };

const up = (p: P3, h: number): P3 => [p[0], p[1], p[2] + h];

/** The product standing at a station (centred on it), if any. */
export function productAt(world: SharedWorld, stationId: string): WorkObjectState | undefined {
  const s = world.cell.stations.find((k) => k.id === stationId);
  if (!s) return undefined;
  return world.objects.find((o) => {
    if (!o.def.product || o.hidden) return false;
    const [x, y] = getPosition(o.pose);
    return Math.abs(x - s.center[0]) < 2 && Math.abs(y - s.center[1]) < 2;
  });
}

const stationById = (world: SharedWorld, id: string): StationDefinition =>
  world.cell.stations.find((s) => s.id === id)!;

/** The shared station a world point is over, whose zone the robot must own. */
function zoneAt(world: SharedWorld, x: number, y: number): string | undefined {
  for (const id of world.sharedStations) {
    const s = stationById(world, id);
    if (Math.abs(x - s.center[0]) <= s.size[0] / 2 && Math.abs(y - s.center[1]) <= s.size[1] / 2)
      return id;
  }
  return undefined;
}

const freeParts = (world: SharedWorld) =>
  world.objects.filter((o) => !o.heldBy && !o.hidden && !o.def.product);

const within = (s: StationDefinition, pose: Mat4) =>
  Math.abs(pose[3] - s.center[0]) <= s.size[0] / 2 &&
  Math.abs(pose[7] - s.center[1]) <= s.size[1] / 2;

/** Nothing rests on top of the part. */
const uncovered = (world: SharedWorld, o: WorkObjectState) => {
  const [x, y, z] = getPosition(o.pose);
  return !freeParts(world).some((k) => {
    const p = getPosition(k.pose);
    return k !== o && p[2] > z + 1 && Math.abs(p[0] - x) < 15 && Math.abs(p[1] - y) < 15;
  });
};

function choosePart(c: RobotController, t: Target): WorkObjectState {
  const world = c.world;
  if (t.kind === 'part') {
    const o = world.objects.find((k) => k.def.id === t.id)!;
    if (o.hidden) fail(`${o.def.name} is not in the cell.`);
    if (o.heldBy) fail(`${o.def.name} is held by ${world.robotNames.get(o.heldBy) ?? o.heldBy}.`);
    return o;
  }
  const dist = (o: WorkObjectState) =>
    Math.hypot(...getPosition(c.worldToLocal(o.pose)).slice(0, 2));
  const station = t.kind === 'station' ? stationById(world, t.id) : null;
  const candidates = freeParts(world).filter(
    (o) =>
      !o.fitted && (station ? within(station, o.pose) : o.def.type === t.id) && uncovered(world, o),
  );
  if (!candidates.length)
    return fail(station ? `${station.name} is empty.` : `There is no free ${t.id} left.`);
  // Nearest first; parts at the same distance in the order they were listed.
  return candidates.reduce((a, b) => (dist(b) < dist(a) - 1 ? b : a));
}

/** Tool yaw (robot frame) for closing the fingers across the part, the way that turns J6 least. */
function gripYaw(localPose: Mat4, across: 'x' | 'y' = 'y'): number {
  const [x, y] = getPosition(localPose);
  const j1 = Math.atan2(y, x);
  const part = yawOf(localPose) + (across === 'x' ? Math.PI / 2 : 0);
  const turn = (yaw: number) => {
    const d = j1 - yaw;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  return turn(part) <= turn(part + Math.PI) + 1e-9 ? part : part + Math.PI;
}

function planPick(c: RobotController, t: Target): ScenarioPlan {
  if (c.tool !== 'gripper' && c.tool !== 'vacuum')
    fail(`${c.name} carries a ${c.tool} and cannot pick parts.`);
  if (c.held) fail(`${c.name} is already holding ${c.held.def.name}.`);
  const world = c.world;
  const part = choosePart(c, t);
  if (c.tool === 'gripper' && part.def.sizeMm > c.def.gripper.strokeMm)
    fail(
      `${part.def.name} is ${part.def.sizeMm} mm wide; the gripper opens ${c.def.gripper.strokeMm} mm.`,
    );
  const local = c.worldToLocal(part.pose);
  const p = up(getPosition(local) as P3, graspHeight(part.def, c.tool));
  const yaw = gripYaw(local, part.def.gripAcross);
  const h = world.cell.approachHeightMm;
  const zone = zoneAt(world, part.pose[3], part.pose[7]);
  const name = part.def.name;
  return {
    route: `Pick ${name}`,
    steps: [
      {
        id: 'init',
        label: 'Open',
        detail: 'Open the gripper',
        action: { kind: 'gripper', action: 'open', expectPart: false },
      },
      {
        id: 'above-pick',
        label: `Move above ${name}`,
        detail: `PTP to ${h} mm above`,
        action: { kind: 'move', motion: 'PTP', target: toolDown(up(p, h), yaw) },
        zone,
      },
      {
        id: 'approach',
        label: 'Approach',
        detail: `LIN down ${h} mm`,
        action: { kind: 'move', motion: 'LIN', target: toolDown(p, yaw) },
        zone,
      },
      {
        id: 'grip',
        label: 'Grip',
        detail: `Close on ${name}`,
        action: { kind: 'gripper', action: 'close', expectPart: true, partId: part.def.id },
        zone,
      },
      {
        id: 'lift',
        label: 'Lift',
        detail: `LIN up ${h} mm`,
        action: { kind: 'move', motion: 'LIN', target: toolDown(up(p, h), yaw) },
        zone,
      },
    ],
  };
}

/** First slot of a pallet, rack or bin with room, layer by layer. World coordinates, part centre. */
function slotPosition(
  world: SharedWorld,
  s: StationDefinition,
  held: WorkObjectState,
  wanted?: number,
): P3 {
  const k = s.slots!;
  const perLayer = k.cols * k.rows;
  const parts = freeParts(world);
  for (let i = wanted ?? 0; i < perLayer * k.layers; i++) {
    const layer = Math.floor(i / perLayer);
    const x = s.center[0] + ((i % k.cols) - (k.cols - 1) / 2) * k.pitchMm;
    const y = s.center[1] + (Math.floor((i % perLayer) / k.cols) - (k.rows - 1) / 2) * k.pitchMm;
    const stacked = parts.filter(
      (o) => Math.abs(o.pose[3] - x) < k.pitchMm / 2 && Math.abs(o.pose[7] - y) < k.pitchMm / 2,
    );
    if (stacked.length > layer) {
      if (wanted !== undefined) fail(`Slot ${wanted + 1} of ${s.name} is taken.`);
      continue;
    }
    const below = supportUnder(
      world.cell,
      x,
      y,
      stacked.map((o) => footprintOf(o, o.pose)),
    );
    return [x, y, below.z + dimsOf(held.def)[2] / 2];
  }
  return fail(`${s.name} is full.`);
}

function planPlace(c: RobotController, ins: Instruction & { op: 'place' }): ScenarioPlan {
  const world = c.world;
  const held = c.held ?? fail(`${c.name} is not holding a part.`);
  const t = ins.target;
  let pose: Mat4;
  let fit: { product: string; point: string } | undefined;
  let where: string;
  if (t.point) {
    const { product, point } = productPoint(world, t);
    if (point.accepts && point.accepts !== held.def.type)
      fail(`${t.text} takes a ${point.accepts}, not ${held.def.name}.`);
    if (
      world.objects.some((o) => o.fitted?.product === product.def.id && o.fitted.point === t.point)
    )
      fail(`${t.text} already has a part.`);
    pose = multiply(product.pose, translation(...point.pos));
    fit = { product: product.def.id, point: t.point };
    where = `${product.def.name} ${t.point}`;
  } else {
    const h = dimsOf(held.def)[2] / 2;
    let p: P3;
    if (t.kind === 'part') {
      const on = world.objects.find((o) => o.def.id === t.id)!;
      if (on === held) fail(`${held.def.name} cannot be placed on itself.`);
      if (on.heldBy) fail(`${on.def.name} is in a gripper.`);
      p = getPosition(on.pose) as P3;
      p[2] += dimsOf(on.def)[2] / 2 + h;
      where = on.def.name;
    } else {
      const s = stationById(world, t.id);
      where = s.name;
      if (s.slots)
        p = slotPosition(world, s, held, ins.slot === undefined ? undefined : ins.slot - 1);
      else {
        const x = s.center[0] + (ins.offset?.[0] ?? 0);
        const y = s.center[1] + (ins.offset?.[1] ?? 0);
        const under = supportUnder(
          world.cell,
          x,
          y,
          freeParts(world).map((o) => footprintOf(o, o.pose)),
        );
        p = [x, y, under.z + h];
      }
    }
    if (ins.offset && (t.kind === 'part' || stationById(world, t.id).slots)) {
      p[0] += ins.offset[0];
      p[1] += ins.offset[1];
    }
    pose = multiply(translation(...p), rotation('z', degToRad(ins.yaw ?? 0)));
  }
  // Exact for any grasp: the tool goes where it brings the held part to its place.
  const tcp = multiply(c.worldToLocal(pose), invertRigid(held.grasp!));
  const h = world.cell.approachHeightMm;
  const above = multiply(translation(0, 0, h), tcp);
  const zone = zoneAt(world, pose[3], pose[7]);
  return {
    route: `Place ${held.def.name} on ${where}`,
    steps: [
      {
        id: 'transfer',
        label: `Move to ${where}`,
        detail: `PTP to ${h} mm above`,
        action: { kind: 'move', motion: 'PTP', target: above },
        zone,
      },
      {
        id: 'lower',
        label: 'Lower',
        detail: `LIN down ${h} mm`,
        action: { kind: 'move', motion: 'LIN', target: tcp },
        zone,
      },
      {
        id: 'release',
        label: fit ? 'Fit' : 'Release',
        detail: 'Open the gripper',
        action: { kind: 'gripper', action: 'open', expectPart: false, fit },
        zone,
      },
      {
        id: 'retract',
        label: 'Retract',
        detail: `LIN up ${h} mm`,
        action: { kind: 'move', motion: 'LIN', target: above },
        zone,
      },
    ],
  };
}

/** The product and point behind "stop-1.wheel-fl" or "car-1.wheel-fl". */
function productPoint(world: SharedWorld, t: Target) {
  const product =
    t.kind === 'part'
      ? world.objects.find((o) => o.def.id === t.id && !o.hidden)
      : productAt(world, t.id);
  if (!product) return fail(`There is no product at ${t.text.split('.')[0]}.`);
  const point: ProductPoint =
    product.def.product?.points[t.point!] ??
    fail(`${product.def.name} has no place called "${t.point}".`);
  return { product, point };
}

/** Top centre of a part or product with everything fitted to it, and its half size. */
function topOf(
  world: SharedWorld,
  t: Target,
): { o: WorkObjectState; top: P3; half: [number, number] } {
  let o: WorkObjectState | undefined;
  if (t.kind === 'part') o = world.objects.find((k) => k.def.id === t.id);
  else if (t.kind === 'station') {
    const s = stationById(world, t.id);
    o =
      productAt(world, t.id) ??
      freeParts(world)
        .filter((k) => within(s, k.pose) && uncovered(world, k))
        .sort((a, b) => b.pose[11] - a.pose[11])[0];
  } else o = freeParts(world).find((k) => k.def.type === t.id);
  if (!o || o.hidden) return fail(`There is nothing at ${t.text}.`);
  if (o.heldBy) fail(`${o.def.name} is in a gripper.`);
  const p = getPosition(o.pose) as P3;
  const d = dimsOf(o.def);
  let z = p[2] + d[2] / 2;
  for (const k of world.objects)
    if (k.fitted?.product === o.def.id) z = Math.max(z, k.pose[11] + dimsOf(k.def)[2] / 2);
  const turned = Math.abs(o.pose[4]) > 0.7;
  return { o, top: [p[0], p[1], z], half: turned ? [d[1] / 2, d[0] / 2] : [d[0] / 2, d[1] / 2] };
}

const localPoint = (c: RobotController, p: P3) =>
  getPosition(c.worldToLocal(translation(...p))) as P3;

/** Tool down with an unrolled wrist: for tools that are round, any yaw will do. */
const down = (p: P3): Mat4 => toolDown(p, Math.atan2(p[1], p[0]));

const TOOL_FOR: Record<ProcessOp | 'paint', string> = {
  weld: 'welder',
  glue: 'sprayer',
  screw: 'screwdriver',
  inspect: 'camera',
  paint: 'sprayer',
};

function planProcess(c: RobotController, ins: Instruction & { op: 'process' }): ScenarioPlan {
  const world = c.world;
  const op = ins.process;
  if (c.held) fail(`${c.name} is holding ${c.held.def.name}: put it down before ${ins.text}.`);
  let from: P3;
  let to: P3 | null = null;
  let target: WorkObjectState;
  if (ins.target.point) {
    const { product, point } = productPoint(world, ins.target);
    target = product;
    const at = (p: P3) => getPosition(multiply(product.pose, translation(...p))) as P3;
    from = at(point.pos);
    if (point.to) to = at(point.to);
    const part = world.objects.find(
      (o) => o.fitted?.product === product.def.id && o.fitted.point === ins.target.point,
    );
    if (part) from = up(getPosition(part.pose) as P3, dimsOf(part.def)[2] / 2);
  } else {
    const top = topOf(world, ins.target);
    target = top.o;
    from = top.top;
  }
  const zone = zoneAt(world, from[0], from[1]);
  const inverse = invertRigid(target.pose);
  const relative = (p: P3) => getPosition(multiply(inverse, translation(...p))) as P3;
  const standoff = op === 'inspect' ? INSPECT_STANDOFF_MM : op === 'screw' ? 2 : 5;
  const a = up(localPoint(c, from), standoff);
  const b = to ? up(localPoint(c, to), standoff) : null;
  // One yaw for the whole seam, so the wrist does not turn along it.
  const yaw = Math.atan2(a[1], a[0]);
  const effect: ToolEffect = { kind: op };
  const verb = { weld: 'Weld', glue: 'Glue', screw: 'Drive screw', inspect: 'Inspect' }[op];
  const steps: ScenarioStep[] = [
    {
      id: 'above',
      label: `Move to ${ins.target.text}`,
      detail: `PTP to ${PROCESS_RETRACT_MM} mm above`,
      action: { kind: 'move', motion: 'PTP', target: toolDown(up(a, PROCESS_RETRACT_MM), yaw) },
      zone,
    },
    {
      id: 'approach',
      label: 'Approach',
      detail: `LIN down to ${standoff} mm`,
      action: { kind: 'move', motion: 'LIN', target: toolDown(a, yaw) },
      zone,
    },
  ];
  if (b)
    steps.push({
      id: 'seam',
      label: `${verb} seam`,
      detail: 'LIN along the seam',
      action: {
        kind: 'move',
        motion: 'LIN',
        target: toolDown(b, yaw),
        speed: SEAM_SPEED[op] ?? 0.3,
      },
      zone,
      effect,
    });
  if (!b || ins.seconds !== undefined)
    steps.push({
      id: 'dwell',
      label: verb,
      detail: `Hold ${(ins.seconds ?? DWELL_S[op]).toFixed(1)} s`,
      action: { kind: 'wait', seconds: ins.seconds ?? DWELL_S[op] },
      zone,
      effect,
    });
  if (op === 'inspect')
    steps.push({
      id: 'mark',
      label: 'Mark inspected',
      detail: 'Passed',
      action: { kind: 'mark', partId: target.def.id },
      zone,
    });
  else {
    const mark: ProcessMark = {
      kind: op,
      from: relative(from),
      ...(to ? { to: relative(to) } : {}),
    };
    steps.push({
      id: 'finish',
      label: 'Finish',
      detail: `${verb} done`,
      action: { kind: 'apply', partId: target.def.id, mark },
      zone,
    });
  }
  steps.push({
    id: 'retract',
    label: 'Retract',
    detail: `LIN up ${PROCESS_RETRACT_MM} mm`,
    action: {
      kind: 'move',
      motion: 'LIN',
      target: toolDown(up(b ?? a, PROCESS_RETRACT_MM), yaw),
    },
    zone,
  });
  return { route: `${verb} ${ins.target.text}`, steps };
}

/** Spray over the top in lanes along the product, then the coat shows. */
function planPaint(c: RobotController, ins: Instruction & { op: 'paint' }): ScenarioPlan {
  const world = c.world;
  if (c.held) fail(`${c.name} is holding ${c.held.def.name}: put it down before painting.`);
  if (ins.target.point) fail('PAINT covers a whole part: leave out the point after the dot.');
  const { o, top, half } = topOf(world, ins.target);
  const zone = zoneAt(world, top[0], top[1]);
  const effect: ToolEffect = { kind: 'paint', color: ins.color };
  // Two lanes on wide parts; the spray cone covers the rest.
  const lanes = half[1] > 45 ? [-half[1] / 2, half[1] / 2] : [0];
  const reach = Math.max(0, half[0] - 40);
  const pts = lanes.flatMap((y, i) => {
    const ends = [-reach, reach].map((x) =>
      up([top[0] + x, top[1] + y, top[2]], PAINT_STANDOFF_MM),
    );
    return i % 2 ? ends.reverse() : ends;
  });
  const local = pts.map((p) => localPoint(c, p as P3));
  const yaw = Math.atan2(local[0][1], local[0][0]);
  const at = (p: P3): Mat4 => toolDown(p, yaw);
  return {
    route: `Paint ${o.def.name} ${ins.colorName}`,
    steps: [
      {
        id: 'above',
        label: `Move over ${o.def.name}`,
        detail: 'PTP to the first lane',
        action: { kind: 'move', motion: 'PTP', target: at(local[0]) },
        zone,
      },
      ...local.slice(1).map((p, i): ScenarioStep => ({
        id: `lane-${i}`,
        label: `Spray ${ins.colorName}`,
        detail: 'LIN over the part',
        action: { kind: 'move', motion: 'LIN', target: at(p), speed: 0.3 },
        zone,
        effect,
      })),
      {
        id: 'finish',
        label: 'Finish',
        detail: 'Coat applied',
        action: { kind: 'apply', partId: o.def.id, paint: ins.color },
        zone,
      },
    ],
  };
}

/** Motion steps for an instruction, or null for instructions that do not move the robot. */
export function planInstruction(c: RobotController, ins: Instruction): ScenarioPlan | null {
  const one = (action: ScenarioStep['action'], zone?: string): ScenarioPlan => ({
    route: ins.text,
    steps: [{ id: 'do', label: ins.text, detail: '', action, zone }],
  });
  switch (ins.op) {
    case 'home':
      return one({ kind: 'home' });
    case 'ready':
      return one({ kind: 'joints', q: c.def.poses.ready.map(degToRad) });
    case 'joints':
      return one({ kind: 'joints', q: ins.deg.map(degToRad) });
    case 'joint': {
      const q = [...c.joints];
      q[ins.index] = degToRad(ins.deg);
      return one({ kind: 'joints', q });
    }
    case 'open':
    case 'close':
      return one({ kind: 'gripper', action: ins.op, expectPart: false });
    case 'move': {
      const target = ins.orientation
        ? poseFromXyzAbc(ins.position, ins.orientation.map(degToRad) as P3)
        : down(ins.position);
      const world = multiply(c.base, target);
      return one(
        { kind: 'move', motion: ins.linear ? 'LIN' : 'PTP', target },
        zoneAt(c.world, world[3], world[7]),
      );
    }
    case 'shift': {
      const tcp = forwardKinematics(c.def, [...c.joints]).tcp;
      const target = multiply(translation(...ins.delta), tcp);
      const world = multiply(c.base, target);
      return one({ kind: 'move', motion: 'LIN', target }, zoneAt(c.world, world[3], world[7]));
    }
    case 'move-to': {
      const t = ins.target;
      const station = t.kind === 'station' && !t.point ? stationById(c.world, t.id) : null;
      let p: P3;
      if (t.point) {
        const { product, point } = productPoint(c.world, t);
        p = getPosition(multiply(product.pose, translation(...point.pos))) as P3;
      } else if (station) p = [station.center[0], station.center[1], station.size[2]];
      else p = topOf(c.world, t).top;
      // Held parts hang below the tool, so stay that much higher.
      const hang = c.held ? dimsOf(c.held.def)[2] : 0;
      const local = up(localPoint(c, p), (ins.above ?? c.world.cell.approachHeightMm) + hang);
      return one(
        { kind: 'move', motion: ins.linear ? 'LIN' : 'PTP', target: down(local) },
        zoneAt(c.world, p[0], p[1]),
      );
    }
    case 'pick':
      return planPick(c, ins.target);
    case 'place':
      return planPlace(c, ins);
    case 'process':
      if (ins.process !== 'inspect' && c.tool !== 'gripper' && c.tool !== TOOL_FOR[ins.process])
        fail(`${c.name} carries a ${c.tool}, which cannot ${ins.process}.`);
      return planProcess(c, ins);
    case 'paint':
      if (c.tool !== 'gripper' && c.tool !== 'sprayer')
        fail(`${c.name} carries a ${c.tool}, which cannot paint.`);
      return planPaint(c, ins);
    default:
      return null;
  }
}
