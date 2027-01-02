import { forwardKinematics } from '../../simulation/kinematics/fk';
import type { ActiveMotion } from '../../simulation/motion/controller';
import { sampleJointMove, type ProfileKind } from '../../simulation/trajectory/profiles';
import type { RobotStore } from '../../store/robotStore';
import type { Vec3 } from '../../types/robot';
import { cross, norm, sub } from '../../utils/math';
import { radToDeg } from '../../utils/units';

/** One finished move, measured on its planned path so the result does not depend on frame rate. */
export interface MoveRecord {
  kind: 'PTP' | 'LIN';
  from: Vec3;
  to: Vec3;
  /** Speed override when it started, 0..1. */
  speed: number;
  profile: ProfileKind;
  seconds: number;
  pathMm: number;
  /** Largest distance between the tool and the straight line from start to end. */
  deviationMm: number;
  /** Highest joint acceleration on the way, degrees per second squared. */
  peakAccelDegS2: number;
  /** Turn of each joint, degrees. */
  turnDeg: number[];
}

/** One completed job: a pick-and-place cycle, a handover cycle or a minute of the line. */
export interface JobRecord {
  kind: 'cycle' | 'handover' | 'line';
  /** Speed override during the job; null if it was changed on the way. */
  speed: number | null;
  seconds: number;
  pathMm?: number;
  /** Handover: how long a robot stood waiting for the shared table. */
  waitedS?: number;
  /** Line: parts finished, and parts still waiting on the belt. */
  parts?: number;
  waiting?: number;
}

export const LINE_RUN_S = 60;
const SAMPLES = 120;

export function measureMove(
  def: RobotStore['definition'],
  motion: ActiveMotion,
  speed: number,
): MoveRecord {
  if (motion.kind === 'linear') {
    const p = motion.plan;
    return {
      kind: 'LIN',
      from: p.startPos,
      to: p.endPos,
      speed,
      profile: p.profile,
      seconds: p.duration,
      pathMm: p.lengthMm,
      deviationMm: 0,
      peakAccelDegS2: 0,
      turnDeg: [],
    };
  }
  const p = motion.plan;
  const dt = p.duration / SAMPLES;
  const points: Vec3[] = [];
  let peak = 0;
  let before = p.from.map(() => 0);
  for (let i = 0; i <= SAMPLES; i++) {
    const s = sampleJointMove(p, i * dt);
    points.push(forwardKinematics(def, s.q).position);
    if (i) s.qd.forEach((v, j) => (peak = Math.max(peak, Math.abs(v - before[j]) / dt)));
    before = s.qd;
  }
  const from = points[0];
  const to = points[SAMPLES];
  const chord = sub(to, from);
  const length = norm(chord);
  let pathMm = 0;
  let deviationMm = 0;
  points.forEach((q, i) => {
    if (i) pathMm += norm(sub(q, points[i - 1]));
    if (length > 1) deviationMm = Math.max(deviationMm, norm(cross(chord, sub(q, from))) / length);
  });
  return {
    kind: 'PTP',
    from,
    to,
    speed,
    profile: p.profile,
    seconds: p.duration,
    pathMm,
    deviationMm,
    peakAccelDegS2: radToDeg(peak),
    turnDeg: p.to.map((v, i) => radToDeg(v - p.from[i])),
  };
}

/**
 * Watches the live simulation during an experiment and remembers what the student has done:
 * moves and jobs completed, emergency stops, faults and refusals. Feed it every store update.
 */
export class LabTracker {
  moves: MoveRecord[] = [];
  jobs: JobRecord[] = [];
  /** Largest turn of each joint since the experiment was ready, degrees. */
  turned: number[] = [];
  estops = { whileMoving: 0, refused: false, reset: false };
  faultsSeen = new Set<string>();
  faultsCleared = new Set<string>();
  unreachable = false;
  /** The arm has reached the start pose of the experiment. */
  ready = false;
  private startQ: number[] = [];
  private estopTime = 0;
  private waitedS = 0;
  private jobSpeed: number | null = null;
  private lineCounted = false;

  update(s: RobotStore, prev: RobotStore): void {
    if (!this.ready) {
      if (s.state !== 'ready') return;
      this.ready = true;
      this.startQ = [...s.q];
      this.turned = s.q.map(() => 0);
      return;
    }
    s.q.forEach((v, i) => {
      this.turned[i] = Math.max(this.turned[i], Math.abs(radToDeg(v - this.startQ[i])));
    });

    const was = prev.activeMotion;
    if (was && was !== s.activeMotion && !prev.scenario.running && !s.scenario.running) {
      const end =
        was.kind === 'joint'
          ? forwardKinematics(s.definition, was.plan.to).position
          : was.plan.endPos;
      if (s.state === 'ready' && norm(sub(end, s.tcp.position)) < 1 && was.plan.duration > 0)
        this.moves.push(measureMove(s.definition, was, prev.speedOverride));
    }
    if (s.lastIk && s.lastIk !== prev.lastIk && !s.lastIk.ok) this.unreachable = true;

    this.watchSafety(s, prev);
    this.watchJobs(s, prev);
  }

  private watchSafety(s: RobotStore, prev: RobotStore): void {
    if (s.state === 'estop') {
      if (prev.state !== 'estop') {
        this.estopTime = s.simTime;
        this.estops = { ...this.estops, refused: false, reset: false };
        if (prev.state === 'moving') this.estops.whileMoving++;
      }
      if (s.events.some((e) => e.time >= this.estopTime && e.message.includes('Refused: E-stop')))
        this.estops.refused = true;
    } else if (prev.state === 'estop') this.estops.reset = true;
    for (const f of s.faults) this.faultsSeen.add(f.code);
    for (const f of prev.faults)
      if (!s.faults.some((k) => k.id === f.id)) this.faultsCleared.add(f.code);
  }

  private watchJobs(s: RobotStore, prev: RobotStore): void {
    const running = (v: RobotStore) => v.scenario.running || !!v.job?.running || !!v.line?.running;
    if (running(s) && !running(prev)) {
      this.jobSpeed = s.speedOverride;
      this.waitedS = 0;
    }
    if (running(s) && s.speedOverride !== this.jobSpeed) this.jobSpeed = null;

    const cycle = s.scenario.lastCycle;
    if (s.layout.job === 'pick-place' && cycle && cycle !== prev.scenario.lastCycle)
      this.jobs.push({
        kind: 'cycle',
        speed: this.jobSpeed,
        seconds: cycle.seconds,
        pathMm: cycle.pathLengthMm,
      });

    if (s.job && prev.job) {
      if (s.robots.some((r) => r.scenario.waitingFor)) this.waitedS += s.simTime - prev.simTime;
      if (s.job.cycles > prev.job.cycles) {
        this.jobs.push({
          kind: 'handover',
          speed: this.jobSpeed,
          seconds: s.job.lastCycleSeconds ?? 0,
          waitedS: this.waitedS,
        });
        this.waitedS = 0;
      }
    }

    if (s.line) {
      if (s.line.elapsedS < LINE_RUN_S) this.lineCounted = false;
      else if (!this.lineCounted) {
        this.lineCounted = true;
        this.jobs.push({
          kind: 'line',
          speed: this.jobSpeed,
          seconds: LINE_RUN_S,
          parts: s.line.good + s.line.rejected,
          waiting: s.line.conveyors.reduce((n, c) => n + c.parts, 0),
        });
      }
    }
  }
}
