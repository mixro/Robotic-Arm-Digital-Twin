import type {
  CellLayout,
  ConveyorDefinition,
  PartKind,
  RobotRole,
  StationDefinition,
} from '../../types/workcell';
import { getPosition, rotation, translation, multiply, type Mat4 } from '../../utils/math';
import type { RobotController } from '../motion/controller';
import type { CommandResult } from '../motion/types';
import { yawOf, type WorkObjectState } from '../workcell/objects';
import { planInspection, planTransfer, type ScenarioPlan } from '../workcell/pickPlace';
import type { SharedWorld } from './world';

/** Gap kept between parts queuing on a belt, and between the last part and the end stop. */
const QUEUE_GAP_MM = 40;
const END_CLEARANCE_MM = 2;
const GOOD_COLOR = 0x3aa0ff;
const REJECT_COLOR = 0xd64545;
const INSPECT_DWELL_S = 1.2;
const INSPECT_STANDOFF_MM = 110;

export interface LineRobot {
  id: string;
  name: string;
  controller: RobotController;
}

export interface LineSnapshot {
  running: boolean;
  elapsedS: number;
  fed: number;
  good: number;
  rejected: number;
  inspected: number;
  palletsDone: number;
  /** Parts per minute that left the line (good + rejected), over the run so far. */
  throughputPerMin: number;
  error: string | null;
  conveyors: { id: string; name: string; travelMm: number; parts: number; running: boolean }[];
  containers: {
    id: string;
    name: string;
    kind: 'pallet' | 'bin';
    count: number;
    capacity: number;
  }[];
  robots: { id: string; name: string; role: string; task: string | null }[];
}

interface ConveyorState {
  def: ConveyorDefinition;
  /** Unit direction on the floor and length. */
  dir: [number, number];
  length: number;
  /** Belt travel so far, for the renderer's moving stripes. */
  travelMm: number;
}

const roleLabel = (r: RobotRole | undefined) =>
  !r ? 'Idle' : r.kind === 'sort' ? 'Sorter' : r.kind === 'inspect' ? 'Inspector' : 'Palletizer';

/** Bring a yaw into [-45°, 45°]: a cube looks the same every quarter turn. */
const cubeYaw = (yaw: number) => {
  const q = Math.PI / 2;
  return yaw - q * Math.round(yaw / q);
};

/**
 * A small production line on top of a cell: belt conveyors that carry parts, a feeder that puts
 * new parts on the infeed, and a supervisor that hands each robot its next task by role
 * (sort good from bad, inspect at a gate, stack on a pallet).
 */
export class ProductionLine {
  private readonly layout: CellLayout;
  private readonly world: SharedWorld;
  private readonly robots: LineRobot[];
  private readonly conveyors: ConveyorState[];
  private running = false;
  private time = 0;
  private startTime = 0;
  private feedTimer = 0;
  private nextPart = 1;
  private patternIndex = 0;
  private fed = 0;
  private good = 0;
  private rejected = 0;
  private inspected = 0;
  private palletsDone = 0;
  /** Next slot per pallet or bin id. */
  private fill: Record<string, number> = {};
  /** What each robot is doing, by robot id. */
  private tasks: Record<string, string | null> = {};
  private error: string | null = null;
  private log: (message: string) => void;

  constructor(
    layout: CellLayout,
    world: SharedWorld,
    robots: LineRobot[],
    log: (message: string) => void,
  ) {
    this.layout = layout;
    this.world = world;
    this.robots = robots;
    this.log = log;
    this.conveyors = (layout.conveyors ?? []).map((def) => {
      const dx = def.to[0] - def.from[0];
      const dy = def.to[1] - def.from[1];
      const length = Math.hypot(dx, dy);
      return { def, dir: [dx / length, dy / length], length, travelMm: 0 };
    });
  }

  get isRunning(): boolean {
    return this.running;
  }

  start(): CommandResult {
    if (this.running) return { ok: false, reason: 'The line is already running.' };
    for (const r of this.robots) {
      const s = r.controller.status();
      if (s.state === 'estop' || s.state === 'fault')
        return {
          ok: false,
          reason: `${r.name}: ${s.state === 'estop' ? 'E-stop' : 'fault'} active. Reset first.`,
        };
      if (s.mode !== 'auto' && s.mode !== 'simulation')
        return { ok: false, reason: 'The line needs Auto or Simulation mode.' };
    }
    // Continue tasks that a Stop cut short (a part may still be in a gripper).
    for (const r of this.robots) {
      const sc = r.controller.scenarioSnapshot();
      if (sc.index > 0 && sc.index < sc.steps.length && !sc.running && !sc.error) {
        const res = r.controller.dispatch({ type: 'SCENARIO_RUN' });
        if (!res.ok) return { ok: false, reason: `${r.name}: ${res.reason}` };
      }
    }
    if (!this.fed) this.feedTimer = this.layout.feeder?.intervalS ?? 0;
    this.startTime = this.time - (this.lastElapsed ?? 0);
    this.running = true;
    this.error = null;
    this.log('Line started.');
    return { ok: true };
  }

  private lastElapsed: number | null = null;

  stop(reason?: string): void {
    if (!this.running) return;
    this.running = false;
    this.lastElapsed = this.time - this.startTime;
    if (reason) this.error = reason;
    this.log(reason ? `Line stopped: ${reason}` : 'Line stopped.');
  }

  /** Remove every fed part and zero the counters. */
  reset(): void {
    this.running = false;
    const keep = this.world.objects.filter((o) => o.def.startStation);
    this.world.objects.splice(0, this.world.objects.length, ...keep);
    this.fed = this.good = this.rejected = this.inspected = this.palletsDone = 0;
    this.nextPart = 1;
    this.patternIndex = 0;
    this.feedTimer = 0;
    this.fill = {};
    this.tasks = {};
    this.error = null;
    this.lastElapsed = null;
    for (const c of this.conveyors) c.travelMm = 0;
  }

  step(dt: number): void {
    this.time += dt;
    if (!this.running) return;
    const bad = this.robots.find((r) => {
      const s = r.controller.status();
      return s.state === 'fault' || s.state === 'estop' || r.controller.scenarioSnapshot().error;
    });
    if (bad) {
      const s = bad.controller.status();
      this.stop(`${bad.name}: ${bad.controller.scenarioSnapshot().error ?? s.fault ?? 'E-stop'}`);
      return;
    }
    for (const c of this.conveyors) this.moveBelt(c, dt);
    this.feed(dt);
    this.emptyContainers();
    for (const r of this.robots) {
      const sc = r.controller.scenarioSnapshot();
      if (!sc.running && this.tasks[r.id]) this.tasks[r.id] = null;
      if (!r.controller.idleForTask) continue;
      const role = this.layout.roles?.[r.id];
      if (!role) continue;
      const res = this.assign(r, role);
      if (res && !res.ok) this.stop(`${r.name}: ${res.reason}`);
    }
  }

  // ------------------------------------------------------------------ belts and feeder

  private conveyor(id: string): ConveyorState {
    const c = this.conveyors.find((k) => k.def.id === id);
    if (!c) throw new Error(`Unknown conveyor ${id}`);
    return c;
  }

  /** Free parts resting on the belt, with their distance along it, front first. */
  private partsOn(c: ConveyorState): { o: WorkObjectState; s: number }[] {
    const { def, dir } = c;
    const out: { o: WorkObjectState; s: number }[] = [];
    for (const o of this.world.objects) {
      if (o.heldBy) continue;
      const [x, y, z] = getPosition(o.pose);
      if (Math.abs(z - (def.heightMm + o.def.sizeMm / 2)) > 1) continue;
      const rx = x - def.from[0];
      const ry = y - def.from[1];
      const s = rx * dir[0] + ry * dir[1];
      const lateral = Math.abs(-rx * dir[1] + ry * dir[0]);
      if (s < -1 || s > c.length + 1 || lateral > def.widthMm / 2) continue;
      out.push({ o, s });
    }
    return out.sort((a, b) => b.s - a.s);
  }

  private endStop(c: ConveyorState, size: number) {
    return c.length - size / 2 - END_CLEARANCE_MM;
  }

  private moveBelt(c: ConveyorState, dt: number): void {
    const v = c.def.speedMmS * dt;
    c.travelMm += v;
    let ahead: { s: number; size: number } | null = null;
    for (const p of this.partsOn(c)) {
      const size = p.o.def.sizeMm;
      let limit = this.endStop(c, size);
      if (ahead) limit = Math.min(limit, ahead.s - (ahead.size + size) / 2 - QUEUE_GAP_MM);
      const gate = c.def.gateMm;
      if (gate !== undefined && !p.o.inspected && p.s <= gate + 0.5) limit = Math.min(limit, gate);
      const s = Math.max(p.s, Math.min(p.s + v, limit));
      if (s !== p.s) {
        const d = s - p.s;
        const pose = [...p.o.pose] as Mat4;
        pose[3] += c.dir[0] * d;
        pose[7] += c.dir[1] * d;
        p.o.pose = pose;
      }
      ahead = { s, size };
    }
  }

  /** Whether a part of `size` can be put at the start of the belt. */
  private startClear(c: ConveyorState, size: number): boolean {
    const parts = this.partsOn(c);
    const last = parts[parts.length - 1];
    return !last || last.s - last.o.def.sizeMm / 2 > size + QUEUE_GAP_MM;
  }

  private feed(dt: number): void {
    const f = this.layout.feeder;
    if (!f) return;
    this.feedTimer += dt;
    if (this.feedTimer < f.intervalS) return;
    const c = this.conveyor(f.conveyor);
    if (!this.startClear(c, f.sizeMm)) return;
    this.feedTimer = 0;
    const kind: PartKind = f.pattern[this.patternIndex++ % f.pattern.length];
    const n = this.nextPart++;
    const s = f.sizeMm / 2 + 5;
    const x = c.def.from[0] + c.dir[0] * s;
    const y = c.def.from[1] + c.dir[1] * s;
    this.world.objects.push({
      def: {
        id: `part-${n}`,
        name: `Part ${n}`,
        sizeMm: f.sizeMm,
        massKg: f.massKg,
        color: kind === 'good' ? GOOD_COLOR : REJECT_COLOR,
        startStation: '',
        kind,
      },
      pose: multiply(translation(x, y, c.def.heightMm + f.sizeMm / 2), rotation('z', 0)),
      grasp: null,
      heldBy: null,
    });
    this.fed++;
  }

  // ------------------------------------------------------------------ pallets and bins

  private station(id: string): StationDefinition {
    const s = this.world.cell.stations.find((k) => k.id === id);
    if (!s) throw new Error(`Unknown station ${id}`);
    return s;
  }

  private capacity(s: StationDefinition): number {
    const k = s.slots;
    return k ? k.cols * k.rows * k.layers : 1;
  }

  /** World position of slot `i` of a pallet or bin (part centre). */
  private slot(s: StationDefinition, i: number, size: number): [number, number, number] {
    const k = s.slots ?? { cols: 1, rows: 1, pitchMm: 0, layers: 1 };
    const perLayer = k.cols * k.rows;
    const layer = Math.floor(i / perLayer);
    const r = Math.floor((i % perLayer) / k.cols);
    const c = i % k.cols;
    return [
      s.center[0] + (c - (k.cols - 1) / 2) * k.pitchMm,
      s.center[1] + (r - (k.rows - 1) / 2) * k.pitchMm,
      s.size[2] + layer * size + size / 2,
    ];
  }

  private partsIn(s: StationDefinition): WorkObjectState[] {
    return this.world.objects.filter((o) => {
      if (o.heldBy) return false;
      const [x, y] = getPosition(o.pose);
      return (
        Math.abs(x - s.center[0]) <= s.size[0] / 2 && Math.abs(y - s.center[1]) <= s.size[1] / 2
      );
    });
  }

  /** A full pallet is taken away (and a full bin emptied) once nobody is working at it. */
  private emptyContainers(): void {
    for (const s of this.world.cell.stations) {
      if (s.kind !== 'pallet' && s.kind !== 'bin') continue;
      if ((this.fill[s.id] ?? 0) < this.capacity(s)) continue;
      if (this.robots.some((r) => this.tasks[r.id]?.includes(s.name))) continue;
      const gone = new Set(this.partsIn(s));
      const keep = this.world.objects.filter((o) => !gone.has(o));
      this.world.objects.splice(0, this.world.objects.length, ...keep);
      this.fill[s.id] = 0;
      if (s.kind === 'pallet') {
        this.palletsDone++;
        this.log(`${s.name} full (${gone.size} parts): swapped for an empty pallet.`);
      } else this.log(`${s.name} emptied (${gone.size} rejects).`);
    }
  }

  // ------------------------------------------------------------------ task assignment

  private assign(r: LineRobot, role: RobotRole): CommandResult | null {
    if (role.kind === 'inspect') {
      const c = this.conveyor(role.conveyor);
      const gate = c.def.gateMm;
      if (gate === undefined) return null;
      const p = this.partsOn(c).find((k) => !k.o.inspected && Math.abs(k.s - gate) < 0.5);
      if (!p) return null;
      const local = getPosition(r.controller.worldToLocal(p.o.pose)) as [number, number, number];
      const plan = planInspection(local, p.o.def.id, p.o.def.name, c.def.name, {
        approachHeightMm: this.layout.workcell.approachHeightMm,
        standoffMm: INSPECT_STANDOFF_MM,
        dwellS: INSPECT_DWELL_S,
      });
      return this.run(r, plan, `Inspect ${p.o.def.name}`, () => this.inspected++);
    }

    // Sorter and palletizer: take the part waiting at the end of the pick conveyor.
    const c = this.conveyor(role.pick);
    const front = this.partsOn(c)[0];
    if (!front || front.s < this.endStop(c, front.o.def.sizeMm) - 0.5) return null;
    const part = front.o;
    const size = part.def.sizeMm;
    let place: [number, number, number];
    let toName: string;
    let containerId: string | null = null;
    let onDone: () => void;
    if (role.kind === 'sort' && part.def.kind === 'reject') {
      const bin = this.station(role.reject);
      if ((this.fill[bin.id] ?? 0) >= this.capacity(bin)) return null;
      place = this.slot(bin, this.fill[bin.id] ?? 0, size);
      toName = bin.name;
      containerId = bin.id;
      onDone = () => this.rejected++;
    } else if (role.kind === 'sort' && 'conveyor' in role.good) {
      const out = this.conveyor(role.good.conveyor);
      if (!this.startClear(out, size)) return null;
      const s = size / 2 + 10;
      place = [
        out.def.from[0] + out.dir[0] * s,
        out.def.from[1] + out.dir[1] * s,
        out.def.heightMm + size / 2,
      ];
      toName = out.def.name;
      onDone = () => {};
    } else {
      const palletId =
        role.kind === 'palletize' ? role.pallet : (role.good as { pallet: string }).pallet;
      const pallet = this.station(palletId);
      if ((this.fill[pallet.id] ?? 0) >= this.capacity(pallet)) return null;
      place = this.slot(pallet, this.fill[pallet.id] ?? 0, size);
      toName = pallet.name;
      containerId = pallet.id;
      onDone = () => this.good++;
    }
    const localPart = r.controller.worldToLocal(part.pose);
    const localPlace = getPosition(
      r.controller.worldToLocal(translation(place[0], place[1], place[2])),
    ) as [number, number, number];
    const pickYaw = cubeYaw(yawOf(localPart));
    const plan = planTransfer({
      pick: getPosition(localPart) as [number, number, number],
      pickYaw,
      partName: part.def.name,
      fromName: c.def.name,
      place: localPlace,
      placeYaw: pickYaw,
      toName,
      approachHeightMm: this.layout.workcell.approachHeightMm,
    });
    const verb =
      role.kind === 'palletize' ? 'Palletize' : part.def.kind === 'reject' ? 'Reject' : 'Sort';
    const res = this.run(r, plan, `${verb} ${part.def.name} → ${toName}`, onDone);
    if (res.ok && containerId) this.fill[containerId] = (this.fill[containerId] ?? 0) + 1;
    return res;
  }

  private run(r: LineRobot, plan: ScenarioPlan, task: string, onDone: () => void): CommandResult {
    const res = r.controller.runPlan(plan, task);
    if (res.ok) {
      this.tasks[r.id] = task;
      // Counted when the task starts; a Stop or fault mid-task leaves the part where it is.
      onDone();
    }
    return res;
  }

  snapshot(): LineSnapshot {
    const elapsedS = this.running ? this.time - this.startTime : (this.lastElapsed ?? 0);
    const out = this.good + this.rejected;
    return {
      running: this.running,
      elapsedS,
      fed: this.fed,
      good: this.good,
      rejected: this.rejected,
      inspected: this.inspected,
      palletsDone: this.palletsDone,
      throughputPerMin: elapsedS > 1 ? (out / elapsedS) * 60 : 0,
      error: this.error,
      conveyors: this.conveyors.map((c) => ({
        id: c.def.id,
        name: c.def.name,
        travelMm: c.travelMm,
        parts: this.partsOn(c).length,
        running: this.running,
      })),
      containers: this.world.cell.stations
        .filter((s) => s.kind === 'pallet' || s.kind === 'bin')
        .map((s) => ({
          id: s.id,
          name: s.name,
          kind: s.kind as 'pallet' | 'bin',
          count: this.fill[s.id] ?? 0,
          capacity: this.capacity(s),
        })),
      robots: this.robots.map((r) => ({
        id: r.id,
        name: r.name,
        role: roleLabel(this.layout.roles?.[r.id]),
        task: this.tasks[r.id] ?? null,
      })),
    };
  }
}
