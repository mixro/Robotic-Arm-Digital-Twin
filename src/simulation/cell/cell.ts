import type { RobotDefinition } from '../../types/robot';
import type { CellLayout } from '../../types/workcell';
import { RobotController } from '../motion/controller';
import type { CommandResult, ControllerEvent, RobotCommand } from '../motion/types';
import { checkBetween, describeHit, type Body } from '../safety/collision';
import type { WorkObjectSnapshot } from '../workcell/objects';
import { ProductionLine, type LineSnapshot } from './line';
import type { CompiledScript } from '../script/language';
import { ScriptRunner, type ScriptSnapshot } from '../script/runner';
import { createSharedWorld, type SharedWorld } from './world';

/** Commands that apply to every robot of the cell at once (one mode switch, one safety circuit). */
const CELL_WIDE: RobotCommand['type'][] = [
  'SET_MODE',
  'SET_SPEED',
  'SET_PROFILE',
  'PAUSE',
  'RESUME',
  'STOP',
  'ESTOP',
  'RESET',
  'SET_COLLISION_CHECK',
];

export const isCellWide = (cmd: RobotCommand) => CELL_WIDE.includes(cmd.type);

export interface CellRobot {
  id: string;
  name: string;
  controller: RobotController;
}

export interface HandoverJobSnapshot {
  running: boolean;
  continuous: boolean;
  /** 'first': the feeding robot brings the part to the table; 'second': the other takes it. */
  phase: 'idle' | 'first' | 'second';
  route: string;
  first: string | null;
  second: string | null;
  cycles: number;
  cycleSeconds: number;
  lastCycleSeconds: number | null;
  error: string | null;
  zones: Record<string, string>;
}

interface JobState {
  running: boolean;
  continuous: boolean;
  phase: 'idle' | 'first' | 'second';
  first: number;
  second: number;
  /** Station ids of the run: feeding robot's stand -> table -> receiving robot's stand. */
  from: string;
  to: string;
  cycles: number;
  cycleStart: number;
  lastCycleSeconds: number | null;
  error: string | null;
}

/** Robots further apart than two arm lengths cannot touch. */
const NEIGHBOUR_MM = 2200;

/** Each robot's own stand in the handover cell, by robot id. */
const HOME_STAND: Record<string, string> = { A: 'stand-a', B: 'stand-b' };
const TABLE = 'handover';

/**
 * A workcell with one or more robots. Ticks every controller on the same 1 ms clock, checks the
 * robots against each other, and runs the cell-level job that coordinates them.
 */
export class Cell {
  readonly layout: CellLayout;
  readonly world: SharedWorld;
  readonly robots: CellRobot[];
  private time = 0;
  private version = 0;
  /** Conveyors, feeder and role-based tasks (line layouts only). */
  readonly line: ProductionLine | null;
  /** Runs instructions: the cell's built-in activity, or the user's own. */
  readonly script: ScriptRunner;
  /** Cell-level messages (line start/stop, pallets), shown with the robots' events. */
  private cellEvents: ControllerEvent[] = [];
  private cellEventId = 0;
  private job: JobState = {
    running: false,
    continuous: false,
    phase: 'idle',
    first: 0,
    second: 1,
    from: '',
    to: '',
    cycles: 0,
    cycleStart: 0,
    lastCycleSeconds: null,
    error: null,
  };

  constructor(layout: CellLayout, def: RobotDefinition) {
    this.layout = layout;
    this.world = createSharedWorld(layout.workcell, layout.sharedStations);
    this.robots = layout.robots.map((placement, i) => ({
      id: placement.id,
      name: placement.name,
      controller: new RobotController(def, {
        world: this.world,
        placement,
        // The teach program is written for a robot at the origin: give it to the first robot.
        demoProgram: i === 0,
      }),
    }));
    this.line =
      layout.job === 'line'
        ? new ProductionLine(layout, this.world, this.robots, (m) => this.logCell(m))
        : null;
    this.script = new ScriptRunner(layout, this.world, this.robots, (m) => this.logCell(m));
  }

  scriptSnapshot(): ScriptSnapshot {
    return this.script.snapshot();
  }

  /** Check a text and, if it is valid, make it the loaded script. */
  loadScript(source: string, title: string, custom: boolean): CompiledScript {
    const compiled = this.script.load(source, title, custom);
    this.version++;
    return compiled;
  }

  /** Run the loaded script; `single` runs one instruction per robot. */
  runScript(continuous: boolean, single = false): CommandResult {
    if (this.job.running || this.line?.isRunning)
      return { ok: false, reason: 'Stop the running job first.' };
    const r = this.script.start(continuous, single);
    this.version++;
    return r;
  }

  /** Something at cell level is running: the handover job, the line or a script. */
  get busy(): boolean {
    return this.job.running || !!this.line?.isRunning || this.script.isRunning;
  }

  private logCell(message: string): void {
    this.cellEvents = [
      { id: ++this.cellEventId, time: this.time, level: 'info' as const, message },
      ...this.cellEvents,
    ].slice(0, 100);
    this.version++;
  }

  lineSnapshot(): LineSnapshot | null {
    return this.line?.snapshot() ?? null;
  }

  robot(id: string): CellRobot {
    return this.robots.find((r) => r.id === id) ?? this.robots[0];
  }

  get revision(): number {
    return this.version + this.robots.reduce((n, r) => n + r.controller.revision, 0);
  }

  tick(dt: number): void {
    this.time += dt;
    for (const r of this.robots) r.controller.tick(dt);
    if (this.robots.length > 1) this.checkRobots();
    if (this.job.running) this.stepJob();
    if (this.line) {
      this.line.step(dt);
      if (this.line.isRunning) this.version++;
    }
    if (this.script.isRunning) {
      this.version++;
      if (this.script.step(dt))
        for (const r of this.robots) r.controller.dispatch({ type: 'STOP' });
    }
  }

  /** Send a command to every robot; succeeds if any robot accepted it. */
  broadcast(cmd: RobotCommand): CommandResult {
    if (cmd.type === 'SET_MODE') {
      // Check first so the robots never end up in different modes.
      const busy = this.robots.find((r) => {
        const s = r.controller.snapshot();
        return s.state === 'moving' || s.state === 'paused' || s.scenario.running;
      });
      if (busy || this.busy) return { ok: false, reason: 'Stop the robots before changing mode.' };
    }
    const scripted = this.script.isRunning;
    if (cmd.type === 'PAUSE' || cmd.type === 'RESUME') this.script.setPaused(cmd.type === 'PAUSE');
    if (cmd.type === 'STOP' || cmd.type === 'ESTOP') {
      this.job.running = false;
      this.script.stop();
      this.line?.stop(cmd.type === 'ESTOP' ? 'E-stop' : undefined);
    }
    // Only some robots move at any moment, so pausing a script skips the ones standing still.
    const robots = this.robots.filter(({ controller: c }) => {
      if (!scripted) return true;
      const state = c.status().state;
      if (cmd.type === 'PAUSE') return state === 'moving';
      return cmd.type === 'RESUME' ? state === 'paused' : true;
    });
    const results = robots.map((r) => r.controller.dispatch(cmd));
    this.version++;
    if (!results.length) return { ok: true };
    return results.find((r) => r.ok) ?? results[0];
  }

  /** Put the parts back and rewind every robot's sequence and the job. */
  resetParts(): CommandResult {
    if (this.busy) return { ok: false, reason: 'Stop the job first.' };
    if (this.robots.some((r) => r.controller.snapshot().state !== 'ready'))
      return { ok: false, reason: 'Stop the robots first.' };
    this.line?.reset();
    for (const r of this.robots) {
      const res = r.controller.dispatch({ type: 'WORKCELL_RESET' });
      if (!res.ok) return res;
    }
    this.script.reset();
    this.job.phase = 'idle';
    this.job.error = null;
    this.version++;
    return { ok: true };
  }

  /** Start (or continue after Stop) the two-robot handover job. */
  runJob(continuous: boolean): CommandResult {
    if (this.script.isRunning) return { ok: false, reason: 'Stop the instructions first.' };
    if (this.layout.job === 'script') return this.runScript(continuous);
    if (this.line) {
      const r = this.line.start();
      this.version++;
      return r;
    }
    if (this.layout.job !== 'handover' || this.robots.length < 2)
      return { ok: false, reason: 'This cell has no handover job.' };
    if (this.job.running) return { ok: false, reason: 'The job is already running.' };
    for (const r of this.robots) {
      const s = r.controller.snapshot();
      if (s.state === 'estop' || s.state === 'fault')
        return {
          ok: false,
          reason: `${r.name}: ${s.state === 'estop' ? 'E-stop' : 'fault'} active. Reset first.`,
        };
      if (s.mode !== 'auto' && s.mode !== 'simulation')
        return { ok: false, reason: 'The handover job needs Auto or Simulation mode.' };
      if (s.state !== 'ready') return { ok: false, reason: `${r.name} is busy.` };
    }
    const j = this.job;
    j.continuous = continuous;
    j.error = null;
    if (j.phase !== 'idle') {
      // Continue an interrupted cycle: restart whichever sequences were cut short.
      for (const idx of [j.first, j.second]) {
        const sc = this.robots[idx].controller.snapshot().scenario;
        if (sc.index > 0 && sc.index < sc.steps.length) {
          const r = this.robots[idx].controller.dispatch({ type: 'SCENARIO_RUN' });
          if (!r.ok) return r;
        }
      }
      j.running = true;
      this.version++;
      return { ok: true };
    }
    const started = this.startCycle();
    if (started.ok) this.version++;
    return started;
  }

  private startCycle(): CommandResult {
    const j = this.job;
    const part = this.world.objects[0];
    const station = this.robots[0].controller.snapshot().objects[0]?.stationId;
    if (!part || part.heldBy || !station)
      return { ok: false, reason: 'The cube must rest on a stand. Reset the cell.' };
    const a = 0;
    const b = 1;
    if (station === TABLE) {
      // Part already on the table: Robot B takes it.
      j.first = a;
      j.second = b;
      j.phase = 'second';
    } else {
      j.first = station === HOME_STAND[this.robots[a].id] ? a : b;
      j.second = j.first === a ? b : a;
      j.phase = 'first';
    }
    j.from = HOME_STAND[this.robots[j.first].id];
    j.to = HOME_STAND[this.robots[j.second].id];
    j.cycleStart = this.time;
    j.running = true;
    const r =
      j.phase === 'first'
        ? this.robots[j.first].controller.dispatch({
            type: 'SCENARIO_RUN',
            from: j.from,
            to: TABLE,
          })
        : this.robots[j.second].controller.dispatch({
            type: 'SCENARIO_RUN',
            from: TABLE,
            to: j.to,
          });
    if (!r.ok) {
      j.running = false;
      j.phase = 'idle';
    }
    return r;
  }

  private stepJob(): void {
    const j = this.job;
    const snaps = this.robots.map((r) => ({
      ...r.controller.status(),
      scenario: r.controller.scenarioSnapshot(),
    }));
    const bad = snaps.findIndex(
      (s) => s.state === 'fault' || s.state === 'estop' || s.scenario.error,
    );
    if (bad >= 0) {
      const s = snaps[bad];
      j.running = false;
      j.error = `${this.robots[bad].name}: ${s.scenario.error ?? s.fault ?? 'stopped'}`;
      this.version++;
      return;
    }
    const first = snaps[j.first].scenario;
    const second = snaps[j.second].scenario;
    if (j.phase === 'first') {
      // Hand over as soon as the part is on the table; the zone interlock keeps the second robot
      // out until the first has retracted.
      const release = first.steps.findIndex((st) => st.id === 'release');
      if (release >= 0 && first.status[release] === 'done') {
        const r = this.robots[j.second].controller.dispatch({
          type: 'SCENARIO_RUN',
          from: TABLE,
          to: j.to,
        });
        if (!r.ok) {
          j.running = false;
          j.error = `${this.robots[j.second].name}: ${r.reason}`;
        } else j.phase = 'second';
        this.version++;
      }
      return;
    }
    if (
      j.phase === 'second' &&
      !first.running &&
      !second.running &&
      second.index >= second.steps.length
    ) {
      j.cycles++;
      j.lastCycleSeconds = this.time - j.cycleStart;
      j.phase = 'idle';
      j.running = false;
      this.version++;
      if (j.continuous) {
        const r = this.startCycle();
        if (!r.ok) j.error = r.reason;
      }
    }
  }

  /** Robot-to-robot collision check (each robot checks itself against the cell on its own). */
  private checkRobots(): void {
    const moved = this.robots.map((r) => r.controller.movedLastStep);
    if (!moved.includes(true)) return;
    // Placed once per step, and only for robots that have a neighbour within reach.
    const bodies = new Map<CellRobot, Body[]>();
    const bodiesOf = (r: CellRobot) => {
      let v = bodies.get(r);
      if (!v) bodies.set(r, (v = r.controller.worldBodies()));
      return v;
    };
    for (let i = 0; i < this.robots.length; i++) {
      for (let k = i + 1; k < this.robots.length; k++) {
        if (!moved[i] && !moved[k]) continue;
        const a = this.robots[i];
        const b = this.robots[k];
        const [ax, ay] = a.controller.placement.position;
        const [bx, by] = b.controller.placement.position;
        if (Math.hypot(ax - bx, ay - by) > NEIGHBOUR_MM) continue;
        const hit = checkBetween(
          { name: a.name, bodies: bodiesOf(a) },
          { name: b.name, bodies: bodiesOf(b) },
        );
        if (!hit) continue;
        const detail = `${describeHit(hit)}.`.replace(' would hit ', ' hit ');
        a.controller.cellCollision(detail);
        b.controller.cellCollision(detail);
        this.job.running = false;
        this.version++;
      }
    }
  }

  jobSnapshot(): HandoverJobSnapshot {
    const j = this.job;
    const name = (i: number) => this.robots[i]?.name ?? null;
    const stationName = (id: string) =>
      this.layout.workcell.stations.find((s) => s.id === id)?.name ?? id;
    return {
      running: j.running,
      continuous: j.continuous,
      phase: j.phase,
      route:
        j.from && j.to
          ? `${stationName(j.from)} → ${stationName(TABLE)} → ${stationName(j.to)}`
          : `${stationName('stand-a')} → ${stationName(TABLE)} → ${stationName('stand-b')}`,
      first: j.phase === 'idle' && !j.cycles ? null : name(j.first),
      second: j.phase === 'idle' && !j.cycles ? null : name(j.second),
      cycles: j.cycles,
      cycleSeconds: j.running ? this.time - j.cycleStart : (j.lastCycleSeconds ?? 0),
      lastCycleSeconds: j.lastCycleSeconds,
      error: j.error,
      zones: Object.fromEntries(
        Object.entries(this.world.zones.snapshot()).map(([z, id]) => [
          stationName(z),
          this.robot(id).name,
        ]),
      ),
    };
  }

  /** Parts in world coordinates, wherever they are (on a stand or in any gripper). */
  objectSnapshots(): WorkObjectSnapshot[] {
    const base = this.robots[0].controller.snapshot().objects;
    return base.flatMap((o, i) => {
      const state = this.world.objects[i];
      if (state.hidden) return [];
      if (!state.heldBy) return [o];
      const holder = this.robot(state.heldBy).controller;
      return [{ ...o, pose: holder.heldWorldPose(state), held: true, heldBy: state.heldBy }];
    });
  }

  /** Every robot's events, newest first, prefixed with the robot name in a multi-robot cell. */
  events(): ControllerEvent[] {
    if (this.robots.length === 1 && !this.cellEvents.length)
      return this.robots[0].controller.snapshot().events;
    const multi = this.robots.length > 1;
    const all = this.robots.flatMap((r, i) =>
      r.controller.snapshot().events.map((e) => ({
        ...e,
        id: e.id * 16 + i,
        message: multi ? `${r.name}: ${e.message}` : e.message,
      })),
    );
    for (const e of this.cellEvents)
      all.push({ ...e, id: e.id * 16 + 15, message: this.line ? `Line: ${e.message}` : e.message });
    return all.sort((x, y) => y.time - x.time || y.id - x.id).slice(0, 200);
  }
}
