import type { CellLayout, TrackDefinition } from '../../types/workcell';
import { getPosition, translation } from '../../utils/math';
import type { SharedWorld } from '../cell/world';
import type { RobotController } from '../motion/controller';
import type { CommandResult } from '../motion/types';
import { dimsOf, moveProduct, resetObject, type WorkObjectState } from '../workcell/objects';
import {
  compileScript,
  LINE_ID,
  type CompiledScript,
  type Instruction,
  type ScriptProgram,
} from './language';
import { PlanError, planInstruction } from './plans';

export type ProgramStatus = 'idle' | 'running' | 'waiting' | 'held' | 'done' | 'error';

export interface ScriptProgramSnapshot {
  id: string;
  name: string;
  status: ProgramStatus;
  /** Source line of the current instruction (0 before the first and after the last). */
  line: number;
  text: string;
  /** What it waits for, in words. */
  waitingFor: string | null;
  /** Instructions finished in this cycle. */
  done: number;
}

export interface ScriptSnapshot {
  title: string;
  /** Which text is loaded: the cell's own activity or the user's instructions. */
  custom: boolean;
  running: boolean;
  paused: boolean;
  continuous: boolean;
  /** Stopped part-way: Run continues from here. */
  interrupted: boolean;
  cycles: number;
  cycleSeconds: number;
  lastCycleSeconds: number | null;
  error: { line: number; message: string } | null;
  programs: ScriptProgramSnapshot[];
  /** Products that have left the line in this cycle, and how many are planned. */
  products: { done: number; total: number } | null;
  /** Machines at work, with seconds left. */
  machines: Record<string, number>;
}

interface ProgramRun {
  id: string;
  name: string;
  controller: RobotController | null;
  instructions: Instruction[];
  pc: number;
  /** Rounds left per open REPEAT, innermost last. */
  loops: number[];
  status: ProgramStatus;
  waitingFor: string | null;
  /** The current instruction has been handed to the controller. */
  issued: boolean;
  /** Moving out of a shared station before waiting. */
  clearing: boolean;
  waitUntil: number | null;
  transports: Transport[] | null;
  done: number;
  /** Signals this program has used up, by name. */
  used: Map<string, number>;
}

interface Transport {
  product: WorkObjectState;
  from: number;
  to: number;
  start: number;
  duration: number;
}

interface ScriptRobot {
  id: string;
  name: string;
  controller: RobotController;
}

/** Instructions that take no time, per program and tick, before a loop is treated as endless. */
const MAX_INSTANT = 200;

/**
 * Runs a compiled script on a cell: one program per robot side by side, a program for the line
 * that carries products, and signals between them. Each robot instruction becomes a short plan
 * on that robot's controller, so limits, collision checks, faults, pause and E-stop all apply.
 */
export class ScriptRunner {
  private readonly layout: CellLayout;
  private readonly world: SharedWorld;
  private readonly robots: ScriptRobot[];
  private readonly log: (message: string) => void;
  private runs: ProgramRun[] = [];
  private title = '';
  private custom = false;
  private source = '';
  private running = false;
  private paused = false;
  private continuous = false;
  private single = false;
  private interrupted = false;
  private time = 0;
  private cycleStart = 0;
  private cycles = 0;
  private lastCycleSeconds: number | null = null;
  private error: { line: number; message: string } | null = null;
  private signals = new Map<string, number>();
  private machines = new Map<string, number>();
  private shipped = 0;

  constructor(
    layout: CellLayout,
    world: SharedWorld,
    robots: ScriptRobot[],
    log: (message: string) => void,
  ) {
    this.layout = layout;
    this.world = world;
    this.robots = robots;
    this.log = log;
    this.stageProducts();
    if (layout.script) this.load(layout.script, layout.name, false);
  }

  get isRunning(): boolean {
    return this.running;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  /** Load a text. Returns the compile result; the script is only replaced when it is valid. */
  load(source: string, title: string, custom: boolean): CompiledScript {
    const compiled = compileScript(source, this.layout);
    if (this.running || !compiled.ok) return compiled;
    this.source = source;
    this.title = title;
    this.custom = custom;
    this.runs = compiled.programs.map((p) => this.createRun(p));
    this.interrupted = false;
    this.cycles = 0;
    this.lastCycleSeconds = null;
    this.rewind();
    return compiled;
  }

  get loadedSource(): string {
    return this.source;
  }

  private createRun(p: ScriptProgram): ProgramRun {
    const robot = this.robots.find((r) => r.id === p.id);
    return {
      id: p.id,
      name: p.id === LINE_ID ? 'Line' : (robot?.name ?? p.id),
      controller: robot?.controller ?? null,
      instructions: p.instructions,
      pc: 0,
      loops: [],
      status: 'idle',
      waitingFor: null,
      issued: false,
      clearing: false,
      waitUntil: null,
      transports: null,
      done: 0,
      used: new Map(),
    };
  }

  private rewind(): void {
    for (const r of this.runs) {
      r.pc = 0;
      r.loops = [];
      r.status = 'idle';
      r.waitingFor = null;
      r.issued = r.clearing = false;
      r.waitUntil = null;
      r.transports = null;
      r.done = 0;
      r.used.clear();
    }
    this.signals.clear();
    this.machines.clear();
    this.error = null;
    this.shipped = 0;
  }

  /** Products wait outside the cell until the line brings them in. */
  private stageProducts(): void {
    if (!this.layout.track) return;
    for (const o of this.world.objects)
      if (o.def.product || o.def.startFitted) o.hidden = true;
      else o.hidden = false;
  }

  /** Put every part and product back where the cell started, and rewind the programs. */
  reset(): void {
    this.running = this.paused = this.interrupted = false;
    this.cycles = 0;
    this.lastCycleSeconds = null;
    this.restore();
  }

  private restore(): void {
    for (const o of this.world.objects) resetObject(this.world.cell, o);
    this.stageProducts();
    this.rewind();
    for (const r of this.robots) r.controller.programSpeed = 1;
  }

  /** Start, or continue after Stop. `single` runs one instruction per robot. */
  start(continuous: boolean, single = false): CommandResult {
    if (this.running && !this.held()) return { ok: false, reason: 'The instructions are running.' };
    if (!this.runs.length) return { ok: false, reason: 'There are no instructions to run.' };
    for (const r of this.robots) {
      const s = r.controller.status();
      if (s.state === 'estop' || s.state === 'fault')
        return {
          ok: false,
          reason: `${r.name}: ${s.state === 'estop' ? 'E-stop' : 'fault'} active. Press Reset first.`,
        };
      if (s.mode !== 'auto' && s.mode !== 'simulation')
        return { ok: false, reason: 'Running instructions needs Auto or Simulation mode.' };
      if (s.state === 'paused' || (s.state !== 'ready' && !this.running))
        return { ok: false, reason: `${r.name} is busy. Stop it first.` };
    }
    this.single = single;
    this.continuous = continuous;
    if (this.running) {
      for (const r of this.runs) if (r.status === 'held') r.status = 'running';
      return { ok: true };
    }
    if (this.error) return { ok: false, reason: 'Reset the cell before running again.' };
    if (this.interrupted) {
      // Continue plans that a Stop cut short; one that had not begun is planned again.
      for (const r of this.runs) {
        if (!r.controller || !r.issued) continue;
        const t = r.controller.task;
        if (t.running) continue;
        if (t.index === 0) r.issued = false;
        else if (t.index < t.steps) {
          const res = r.controller.dispatch({ type: 'SCENARIO_RUN' });
          if (!res.ok) return res;
        }
      }
      this.interrupted = false;
      this.log('Instructions continued.');
    } else {
      // Run again from the start: fresh material when the last cycle used the old.
      if (this.runs.every((r) => r.status === 'done')) this.restore();
      this.cycleStart = this.time;
      this.log(`${this.title} started.`);
    }
    for (const r of this.runs) if (r.status !== 'done') r.status = 'running';
    this.running = true;
    this.paused = false;
    return { ok: true };
  }

  private held(): boolean {
    return this.runs.some((r) => r.status === 'held') && !this.runs.some((r) => r.issued);
  }

  setPaused(paused: boolean): void {
    if (this.running) this.paused = paused;
  }

  /** Halt where it is. The robots are stopped by the cell. */
  stop(): void {
    if (!this.running) return;
    this.running = this.paused = false;
    this.interrupted = true;
    for (const r of this.runs)
      if (r.status === 'running' || r.status === 'waiting' || r.status === 'held')
        r.status = 'idle';
    this.log('Instructions stopped.');
  }

  /** Returns true when a failure stopped the script (the cell then halts every robot). */
  step(dt: number): boolean {
    if (!this.running || this.paused) return false;
    this.time += dt;
    for (const [id, left] of this.machines) {
      if (left - dt > 0) this.machines.set(id, left - dt);
      else {
        this.machines.delete(id);
        this.raise(id);
        this.machineDone(id);
      }
    }
    for (const r of this.runs) {
      const s = r.controller?.status();
      if (s && (s.state === 'fault' || s.state === 'estop')) {
        const why = s.state === 'estop' ? 'E-stop' : (s.fault ?? 'fault');
        return this.fail(r, `${r.name}: ${why}.`);
      }
      const bad = this.advance(r);
      if (bad) return this.fail(r, bad);
    }
    for (const r of this.robots) r.controller.releaseClearedZones();
    if (this.runs.every((r) => r.status === 'done')) this.finishCycle();
    else if (this.stuck()) {
      const r = this.runs.find((k) => k.status === 'waiting')!;
      return this.fail(r, `${r.name} waits for ${r.waitingFor}, which nobody will give.`);
    }
    return false;
  }

  private fail(r: ProgramRun, message: string): true {
    const ins = r.instructions[r.pc];
    r.status = 'error';
    this.running = false;
    this.error = { line: ins?.line ?? 0, message };
    this.log(ins ? `Stopped at line ${ins.line} (${ins.text}): ${message}` : `Stopped: ${message}`);
    return true;
  }

  private finishCycle(): void {
    this.cycles++;
    this.lastCycleSeconds = this.time - this.cycleStart;
    this.log(`${this.title} finished in ${this.lastCycleSeconds.toFixed(1)} s.`);
    if (this.continuous) {
      const n = this.cycles;
      this.restore();
      this.cycles = n;
      this.cycleStart = this.time;
      for (const r of this.runs) r.status = 'running';
    } else this.running = false;
  }

  /** Everyone who is not finished waits for a signal, and nothing is under way to give it. */
  private stuck(): boolean {
    return (
      !this.machines.size &&
      this.runs.every(
        (r) =>
          r.status === 'done' ||
          (r.status === 'waiting' &&
            !r.issued &&
            r.instructions[r.pc]?.op === 'wait-signal' &&
            !this.available(r, r.instructions[r.pc])),
      )
    );
  }

  // ------------------------------------------------------------------ one program

  /** Run a program as far as it gets in this tick. Returns a message if it failed. */
  private advance(r: ProgramRun): string | null {
    if (r.status === 'done' || r.status === 'held') return null;
    if (r.issued) {
      const t = r.controller!.task;
      if (t.error) return t.error.replace(/^Step \d+ \([^)]*\): /, '');
      if (t.running || !r.controller!.idleForTask) return null;
      r.issued = false;
      if (r.clearing) {
        // At home, whatever lies below: the station is free for the others.
        r.clearing = false;
        this.world.zones.releaseAll(r.id);
      } else if (this.next(r)) return null;
    }
    for (let n = 0; n < MAX_INSTANT; n++) {
      const ins = r.instructions[r.pc];
      if (!ins) {
        if (this.clearZone(r)) return null;
        if (r.controller) r.controller.programSpeed = 1;
        r.status = 'done';
        r.waitingFor = null;
        return null;
      }
      const outcome = this.execute(r, ins);
      if (outcome === 'busy') return null;
      if (outcome !== 'done') return outcome.error;
      if (this.next(r)) return null;
    }
    return null;
  }

  /** Go to the next instruction. Returns true if a single step ends here. */
  private next(r: ProgramRun): boolean {
    const was = r.instructions[r.pc];
    r.pc++;
    r.waitingFor = null;
    r.status = 'running';
    if (was.op !== 'repeat' && was.op !== 'end') r.done++;
    else return false;
    if (this.single && r.pc < r.instructions.length) {
      r.status = 'held';
      return true;
    }
    return false;
  }

  private execute(r: ProgramRun, ins: Instruction): 'done' | 'busy' | { error: string } {
    switch (ins.op) {
      case 'repeat':
        r.loops.push(ins.count);
        return 'done';
      case 'end': {
        const left = r.loops[r.loops.length - 1] - 1;
        if (left > 0) {
          r.loops[r.loops.length - 1] = left;
          // Back to the REPEAT line; next() moves on to the first instruction in the block.
          r.pc = ins.start;
        } else r.loops.pop();
        return 'done';
      }
      case 'say':
        this.log(`${r.name}: ${ins.message}`);
        return 'done';
      case 'signal':
        for (const s of ins.signals) this.raise(s);
        return 'done';
      case 'speed':
        if (r.controller) r.controller.programSpeed = ins.percent / 100;
        return 'done';
      case 'start':
        this.machines.set(ins.machine, ins.seconds);
        this.log(`${this.stationName(ins.machine)} started (${ins.seconds} s).`);
        return 'done';
      case 'wait':
        r.waitUntil ??= this.time + ins.seconds;
        if (this.time + 1e-9 >= r.waitUntil) {
          r.waitUntil = null;
          return 'done';
        }
        r.status = 'waiting';
        r.waitingFor = `${ins.seconds} s`;
        return 'busy';
      case 'wait-signal': {
        if (this.available(r, ins)) {
          for (const s of ins.signals) r.used.set(s, (r.used.get(s) ?? 0) + 1);
          return 'done';
        }
        // Do not block a shared station while waiting.
        if (this.clearZone(r)) return 'busy';
        r.status = 'waiting';
        r.waitingFor = ins.signals.filter((s) => !this.hasSignal(r, s)).join(', ');
        return 'busy';
      }
      case 'index':
      case 'convey':
        return this.transport(r, ins);
      default: {
        const c = r.controller!;
        if (!c.idleForTask) return 'busy';
        try {
          const plan = planInstruction(c, ins);
          if (!plan) return 'done';
          const res = c.runPlan(plan, `Line ${ins.line}: ${ins.text}`, true);
          if (!res.ok) return { error: res.reason };
        } catch (e) {
          if (e instanceof PlanError) return { error: e.message };
          throw e;
        }
        r.issued = true;
        r.status = 'running';
        return 'busy';
      }
    }
  }

  /** Send the robot home if it still occupies a shared station. */
  private clearZone(r: ProgramRun): boolean {
    const c = r.controller;
    if (!c || !this.world.zones.ownedBy(c.id).length || c.held) return false;
    if (!c.idleForTask) return true;
    const res = c.runPlan(
      {
        route: 'Home',
        steps: [{ id: 'home', label: 'Clear the station', detail: '', action: { kind: 'home' } }],
      },
      'Clear the station',
      true,
    );
    if (!res.ok) return false;
    r.issued = r.clearing = true;
    return true;
  }

  // ------------------------------------------------------------------ signals and machines

  private raise(name: string): void {
    this.signals.set(name, (this.signals.get(name) ?? 0) + 1);
  }

  /** Every program uses each signal once, so a signal can start several robots. */
  private hasSignal(r: ProgramRun, name: string): boolean {
    return (this.signals.get(name) ?? 0) > (r.used.get(name) ?? 0);
  }

  private available(r: ProgramRun, ins: Instruction): boolean {
    return ins.op === 'wait-signal' && ins.signals.every((s) => this.hasSignal(r, s));
  }

  private stationName(id: string): string {
    return this.layout.workcell.stations.find((s) => s.id === id)?.name ?? id;
  }

  /** The machine turns the blank on its table into a finished part (bright metal). */
  private machineDone(id: string): void {
    const s = this.layout.workcell.stations.find((k) => k.id === id);
    this.log(`${this.stationName(id)} finished.`);
    if (!s) return;
    for (const o of this.world.objects) {
      const [x, y] = getPosition(o.pose);
      if (o.heldBy || o.hidden) continue;
      if (Math.abs(x - s.center[0]) < s.size[0] / 2 && Math.abs(y - s.center[1]) < s.size[1] / 2)
        o.paint = 0xc9d3dc;
    }
  }

  // ------------------------------------------------------------------ the line

  private transport(r: ProgramRun, ins: Instruction): 'done' | 'busy' | { error: string } {
    const track = this.layout.track!;
    if (r.transports) {
      let moving = false;
      for (const t of r.transports) {
        const u = Math.min(1, (this.time - t.start) / t.duration);
        // Smooth start and stop.
        const s = u * u * (3 - 2 * u);
        this.setProductX(track, t.product, t.from + (t.to - t.from) * s);
        if (u < 1) moving = true;
      }
      if (moving) return 'busy';
      r.transports = null;
      return 'done';
    }
    const blocking = track.stops.find((s) => this.world.zones.owner(s));
    if (blocking) {
      r.status = 'waiting';
      r.waitingFor = `${this.world.robotNames.get(this.world.zones.owner(blocking)!)} to leave ${this.stationName(blocking)}`;
      return 'busy';
    }
    r.status = 'running';
    r.waitingFor = null;
    const xs = [
      ...track.stops.map((id) => this.layout.workcell.stations.find((s) => s.id === id)!.center[0]),
      track.exitX,
    ];
    const products = this.world.objects.filter((o) => o.def.product);
    const moves: { product: WorkObjectState; to: number }[] = [];
    if (ins.op === 'convey') {
      const product = products.find((p) => p.def.id === ins.product)!;
      const to = xs[track.stops.indexOf(ins.station)];
      const inWay = products.find(
        (p) => p !== product && !p.hidden && Math.abs(getPosition(p.pose)[0] - to) < 2,
      );
      if (inWay)
        return { error: `${inWay.def.name} is already at ${this.stationName(ins.station)}.` };
      if (product.hidden) this.enter(track, product);
      moves.push({ product, to });
    } else {
      for (const p of products) {
        if (p.hidden) continue;
        const x = getPosition(p.pose)[0];
        if (x > track.exitX - 1) {
          // The product that was waiting at the end is taken away.
          p.hidden = true;
          for (const o of this.world.objects) if (o.fitted?.product === p.def.id) o.hidden = true;
          continue;
        }
        moves.push({ product: p, to: xs.find((k) => k > x + 1) ?? track.exitX });
      }
      const waiting = products.find((p) => p.hidden && !this.wasShipped(p));
      if (waiting) {
        this.enter(track, waiting);
        moves.push({ product: waiting, to: xs[0] });
      }
    }
    if (!moves.length) return 'done';
    r.transports = moves.map(({ product, to }) => {
      const from = getPosition(product.pose)[0];
      if (to === track.exitX) {
        this.shipped++;
        this.log(`${product.def.name} finished.`);
      }
      return {
        product,
        from,
        to,
        start: this.time,
        duration: Math.max(0.2, (1.5 * Math.abs(to - from)) / track.speedMmS),
      };
    });
    return 'busy';
  }

  /** Hidden at the exit end: it has already been through the line. */
  private wasShipped(p: WorkObjectState): boolean {
    return getPosition(p.pose)[0] > this.layout.track!.exitX - 1;
  }

  private enter(track: TrackDefinition, p: WorkObjectState): void {
    p.hidden = false;
    for (const o of this.world.objects) if (o.fitted?.product === p.def.id) o.hidden = false;
    this.setProductX(track, p, track.entryX);
    this.log(`${p.def.name} enters the line.`);
  }

  private setProductX(track: TrackDefinition, p: WorkObjectState, x: number): void {
    const top = this.layout.workcell.stations.find((s) => s.id === track.stops[0])!.size[2];
    moveProduct(this.world.objects, p, translation(x, track.y, top + dimsOf(p.def)[2] / 2));
  }

  snapshot(): ScriptSnapshot {
    const total = this.layout.track ? this.world.objects.filter((o) => o.def.product).length : 0;
    return {
      title: this.title,
      custom: this.custom,
      running: this.running,
      paused: this.paused,
      continuous: this.continuous,
      interrupted: this.interrupted,
      cycles: this.cycles,
      cycleSeconds: this.running ? this.time - this.cycleStart : (this.lastCycleSeconds ?? 0),
      lastCycleSeconds: this.lastCycleSeconds,
      error: this.error,
      programs: this.runs.map((r) => {
        const ins = r.instructions[r.pc];
        return {
          id: r.id,
          name: r.name,
          status: r.status,
          line: ins?.line ?? 0,
          text: r.clearing ? 'Clear the station' : (ins?.text ?? ''),
          waitingFor: r.waitingFor,
          done: r.done,
        };
      }),
      products: total ? { done: this.shipped, total } : null,
      machines: Object.fromEntries(this.machines),
    };
  }
}
