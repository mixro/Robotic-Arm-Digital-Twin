import type { CommandResult, OperatingMode } from '../../simulation/motion/types';
import type { RobotStore } from '../../store/robotStore';
import { degArrayToRad, fmt, radToDeg } from '../../utils/units';
import { LINE_RUN_S, type LabTracker } from './tracker';

/** Which controls the student gets for an experiment. */
export type LabControl = 'joints' | 'pose' | 'speed' | 'profile' | 'job' | 'faults';

export interface LabContext {
  s: RobotStore;
  /** What the student has done so far. */
  seen: LabTracker;
  rows: Row[];
}

export type Row = (string | number)[];

export type LabStep = {
  text: string;
} & (
  | { done: (c: LabContext) => boolean }
  /** The student writes down a number before seeing the result. */
  | { predict: { label: string; unit: string; answer: number; tolerance: number; hint: string } }
);

export interface LabAction {
  label: string;
  run: (s: RobotStore) => CommandResult;
  /** Result-table row, from the state just before the command. */
  record?: (s: RobotStore, result: CommandResult) => Row;
}

export interface LabQuestion {
  text: string;
  options: { text: string; right?: boolean; why: string }[];
}

export interface Experiment {
  id: string;
  title: string;
  minutes: number;
  goal: string;
  /** What to know before starting. */
  theory: string[];
  layout: string;
  mode: OperatingMode;
  speed: number;
  /** Joint angles to start from, degrees; home when left out. */
  start?: number[];
  controls: LabControl[];
  actions?: LabAction[];
  steps: LabStep[];
  live: { label: string; value: (s: RobotStore) => string }[];
  /** Keep the live values hidden until the predictions are made. */
  hideUntilPredicted?: boolean;
  /** Draw joint speed and acceleration under the 3D view. */
  graph?: boolean;
  table?: {
    columns: string[];
    /** Column drawn with a bar, to compare the rows at a glance. */
    bar?: number;
    /** Rows that follow from finished moves and jobs. */
    from?: (seen: LabTracker) => Row[];
  };
  question: LabQuestion;
  conclusion: string;
  /** Chapter of the Learn page and department of the System explorer on the same subject. */
  learn: string;
  department: string;
}

const deg = (v: number, d = 1) => `${fmt(v, d)}°`;
const mm = (v: number) => `${fmt(v, 0)} mm`;
const pct = (v: number | null) => (v === null ? 'changed' : `${Math.round(v * 100)}%`);

const POSITION: Experiment['live'] = (['X', 'Y', 'Z'] as const).map((label, i) => ({
  label: `Tool ${label}`,
  value: (s) => mm(s.tcp.position[i]),
}));
const JOINTS: Experiment['live'] = Array.from({ length: 6 }, (_, i) => ({
  label: `J${i + 1}`,
  value: (s) => deg(radToDeg(s.q[i])),
}));
const SPEED: Experiment['live'][number] = {
  label: 'Speed',
  value: (s) => pct(s.speedOverride),
};

const near = (s: RobotStore, x: number, y: number, z: number, tol = 2) =>
  s.state === 'ready' &&
  Math.hypot(s.tcp.position[0] - x, s.tcp.position[1] - y, s.tcp.position[2] - z) < tol;

const joints = (deg: number[], label: string) => (s: RobotStore) =>
  s.dispatch({ type: 'MOVE_J', target: degArrayToRad(deg), label });

/** Tool pointing straight down. */
const DOWN: [number, number, number] = [0, Math.PI / 2, 0];
const moveTo =
  (motion: 'PTP' | 'LIN', p: [number, number, number], label: string) => (s: RobotStore) =>
    s.dispatch({ type: 'MOVE_TO_POSE', position: p, orientation: DOWN, motion, label });

const LEFT: [number, number, number] = [420, 300, 420];
const RIGHT: [number, number, number] = [420, -300, 420];

/** Manipulability at the start pose of the singularity experiment, used as 100%. */
const FREE = 0.0337;
const freedom = (s: RobotStore) => `${Math.round((100 * s.manipulability) / FREE)}%`;
const wrist = (j5: number) => [0, 0, 30, 0, j5, 0];
const tried = (c: LabContext, lo: number, hi: number, result: string) =>
  c.rows.some((r) => Number(r[0]) >= lo && Number(r[0]) <= hi && r[2] === result);

const SWING = [60, 10, 20, 0, 60, 0];
const swing = (s: RobotStore) => {
  const to = [...SWING];
  if (s.q[0] > 0) to[0] = -60;
  return joints(to, 'other side')(s);
};
const swings = (seen: LabTracker) => seen.moves.filter((m) => Math.abs(m.turnDeg[0] ?? 0) > 100);

const cycles = (c: LabContext, speed: number, kind = 'cycle') =>
  c.seen.jobs.some((j) => j.kind === kind && j.speed !== null && Math.abs(j.speed - speed) < 0.011);

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'joints',
    title: 'Meet the six joints',
    minutes: 5,
    goal: 'Find out what each joint does to the tool.',
    theory: [
      'J1, J2 and J3 carry the wrist to a place. J4, J5 and J6 turn the tool.',
      'The tool position is measured at the tool centre point, between the finger tips. X is forward, Y is to the left and Z is up.',
    ],
    layout: 'single',
    mode: 'manual',
    speed: 0.5,
    controls: ['joints'],
    steps: [
      {
        text: 'Turn J1 by at least 30°. X and Y change, Z does not.',
        done: (c) => c.seen.turned[0] >= 29.5,
      },
      {
        text: 'Move J2 by at least 10°. The whole arm leans.',
        done: (c) => c.seen.turned[1] >= 9.5,
      },
      {
        text: 'Move J3 by at least 10°. Only the forearm folds.',
        done: (c) => c.seen.turned[2] >= 9.5,
      },
      {
        text: 'Bend J5 by at least 15°. The tool tips over.',
        done: (c) => c.seen.turned[4] >= 14.5,
      },
      {
        text: 'Turn J6 by at least 45° and watch the three numbers.',
        done: (c) => c.seen.turned[5] >= 44.5,
      },
    ],
    live: [...POSITION, ...JOINTS],
    question: {
      text: 'Which joint turned the tool without moving its tip?',
      options: [
        { text: 'J4', why: 'J4 rolls the forearm. With J5 bent, the tip swings around with it.' },
        { text: 'J5', why: 'J5 bends the wrist, so the tip moves along an arc.' },
        {
          text: 'J6',
          right: true,
          why: 'The tip lies on the axis of J6, so it spins in place.',
        },
      ],
    },
    conclusion:
      'The first three joints mostly decide where the tool is, and the last three how it is turned.',
    learn: 'axes',
    department: 'arm',
  },
  {
    id: 'forward',
    title: 'Predict where the tool is',
    minutes: 6,
    goal: 'Work out the tool position from the joint angles, then check it on the arm.',
    theory: [
      'This is forward kinematics. With every joint at 0°, the upper arm stands straight up and the forearm points straight forward, so you only need to add lengths.',
      'Upwards: 400 mm from the floor to J2, 335 mm of upper arm, 25 mm up to the forearm.',
      'Forwards: 25 mm from J1 to J2, 365 mm of forearm, 80 mm of wrist, 130 mm of tool.',
    ],
    layout: 'single',
    mode: 'manual',
    speed: 0.5,
    start: [0, 0, 0, 0, 0, 0],
    controls: ['joints'],
    actions: [{ label: 'All joints to 0°', run: joints([0, 0, 0, 0, 0, 0], 'Zero') }],
    hideUntilPredicted: true,
    steps: [
      {
        text: 'The arm is at zero. How far forward is the tool?',
        predict: {
          label: 'X',
          unit: 'mm',
          answer: 600,
          tolerance: 5,
          hint: 'Add the four forward lengths.',
        },
      },
      {
        text: 'How high is the tool?',
        predict: {
          label: 'Z',
          unit: 'mm',
          answer: 760,
          tolerance: 5,
          hint: 'Add the three upward lengths.',
        },
      },
      {
        text: 'Now imagine J1 turned to +90°. What does Y become?',
        predict: {
          label: 'Y',
          unit: 'mm',
          answer: 600,
          tolerance: 5,
          hint: 'The same reach now points to the left instead of forward.',
        },
      },
      {
        text: 'Check it: turn J1 to 90° and compare the tool position with your answers.',
        done: (c) => near(c.s, 0, 600, 760, 12),
      },
    ],
    live: [...POSITION, JOINTS[0]],
    question: {
      text: 'From one set of joint angles, how many tool positions can follow?',
      options: [
        {
          text: 'Exactly one',
          right: true,
          why: 'The links are rigid, so the angles leave only one place for the tool.',
        },
        {
          text: 'Two or more',
          why: 'That is the other way round: one position can be reached with several sets of angles.',
        },
      ],
    },
    conclusion: 'Forward kinematics is adding up links and turns, and it always has one answer.',
    learn: 'kinematics',
    department: 'arm',
  },
  {
    id: 'inverse',
    title: 'Send the tool to a point',
    minutes: 6,
    goal: 'Give the controller a position and let it find the joint angles.',
    theory: [
      'This is inverse kinematics. The controller starts from the present angles and corrects them step by step until the tool is on the target.',
      'Keep the angles A 0, B 90 and C 0, so that the tool points straight down.',
    ],
    layout: 'single',
    mode: 'manual',
    speed: 0.5,
    controls: ['pose'],
    steps: [
      {
        text: 'Go to X 400, Y 0, Z 300 with Move PTP.',
        done: (c) => near(c.s, 400, 0, 300),
      },
      {
        text: 'Go to X 300, Y 300, Z 500 and read the six angles it found.',
        done: (c) => near(c.s, 300, 300, 500),
      },
      {
        text: 'Ask for X 1000, Y 0, Z 400. Read why it is refused.',
        done: (c) => c.seen.unreachable,
      },
    ],
    live: [
      ...POSITION,
      ...JOINTS,
      { label: 'Last solution', value: (s) => s.lastIk?.message ?? 'None yet' },
    ],
    question: {
      text: 'At X 300, Y 300, why is J1 at 45°?',
      options: [
        {
          text: 'The point lies halfway between forward and left',
          right: true,
          why: 'X and Y are equal, so the arm must turn to 45° to face the point.',
        },
        { text: 'The solver always starts at 45°', why: 'It starts from the present angles.' },
        { text: 'J1 cannot turn any further', why: 'J1 can turn far beyond 45° both ways.' },
      ],
    },
    conclusion:
      'Inverse kinematics can have several answers, or none. A controller must refuse a point it cannot reach before it moves.',
    learn: 'kinematics',
    department: 'controller',
  },
  {
    id: 'singularity',
    title: 'Find the singularity',
    minutes: 5,
    goal: 'See why a robot cannot always move in a straight line, even inside its reach.',
    theory: [
      'When J5 is at 0°, the axes of J4 and J6 lie on one line. They then do the same thing, and the tool has lost one way to move.',
      'The freedom value compares how well the tool can move in every direction. It falls to zero at a singularity.',
    ],
    layout: 'single',
    mode: 'manual',
    speed: 1,
    start: wrist(60),
    controls: ['joints'],
    actions: [
      { label: 'J5 to 60°', run: joints(wrist(60), 'J5 60°') },
      { label: 'J5 to 10°', run: joints(wrist(10), 'J5 10°') },
      { label: 'J5 to 0°', run: joints(wrist(0), 'J5 0°') },
      {
        label: 'Slide 50 mm sideways',
        run: (s) => s.dispatch({ type: 'JOG_CARTESIAN', axis: 'y', delta: 50, frame: 'base' }),
        record: (s, r) => [Math.round(radToDeg(s.q[4])), freedom(s), r.ok ? 'Moved' : 'Refused'],
      },
    ],
    steps: [
      {
        text: 'With J5 at 60°, slide the tool 50 mm sideways.',
        done: (c) => tried(c, 40, 80, 'Moved'),
      },
      {
        text: 'Set J5 to 10° and slide again. Look at the freedom value.',
        done: (c) => tried(c, 5, 15, 'Moved'),
      },
      {
        text: 'Set J5 to 0° and try once more.',
        done: (c) => tried(c, -2, 2, 'Refused'),
      },
      {
        text: 'Get out of it: bend J5 to at least 20° with the joint buttons.',
        done: (c) => Math.abs(radToDeg(c.s.q[4])) >= 19.5,
      },
    ],
    live: [
      { label: 'J5', value: JOINTS[4].value },
      { label: 'Freedom', value: freedom },
      ...POSITION,
    ],
    table: { columns: ['J5 (°)', 'Freedom', 'Slide 50 mm'] },
    question: {
      text: 'What is a good way to keep a program away from this singularity?',
      options: [
        {
          text: 'Mount the part or the tool so the wrist stays bent',
          right: true,
          why: 'Cell designers place the work so that J5 stays well away from 0°.',
        },
        {
          text: 'Run the program faster',
          why: 'Near a singularity the joints already need too much speed. Faster makes it worse.',
        },
        { text: 'Use a longer arm', why: 'A longer arm still has J4 and J6 in line at J5 = 0°.' },
      ],
    },
    conclusion:
      'Near a singularity a small tool movement needs a very large joint movement. Joint moves still work, which is how you get out.',
    learn: 'kinematics',
    department: 'arm',
  },
  {
    id: 'paths',
    title: 'Curve or straight line',
    minutes: 5,
    goal: 'Compare a PTP and a LIN movement between the same two points.',
    theory: [
      'PTP moves every joint directly to its end angle. LIN keeps the tool on a straight line and works out the joints at every moment.',
      'Turn on Trace in the 3D view to see the paths. The speed stays at 50% so the comparison is fair.',
    ],
    layout: 'single',
    mode: 'manual',
    speed: 0.5,
    start: [-36, 23, -7, 0, 74, -36],
    controls: [],
    actions: [
      { label: 'PTP to the left', run: moveTo('PTP', LEFT, 'the left point') },
      { label: 'PTP to the right', run: moveTo('PTP', RIGHT, 'the right point') },
      { label: 'LIN to the left', run: moveTo('LIN', LEFT, 'the left point') },
      { label: 'LIN to the right', run: moveTo('LIN', RIGHT, 'the right point') },
    ],
    steps: [
      {
        text: 'Cross from one side to the other with PTP.',
        done: (c) => c.rows.some((r) => r[0] === 'PTP'),
      },
      {
        text: 'Cross back with LIN.',
        done: (c) => c.rows.some((r) => r[0] === 'LIN'),
      },
      {
        text: 'Look at the side and top views, then compare the two rows below.',
        done: (c) => c.rows.length >= 2,
      },
    ],
    live: [...POSITION, SPEED],
    table: {
      columns: ['Move', 'Path (mm)', 'Off the line (mm)', 'Time (s)'],
      bar: 3,
      from: (seen) =>
        seen.moves
          .filter((m) => Math.abs(m.to[1] - m.from[1]) > 500)
          .map((m) => [
            m.kind,
            Math.round(m.pathMm),
            Math.round(m.deviationMm),
            Number(m.seconds.toFixed(2)),
          ]),
    },
    question: {
      text: 'The PTP path is longer. Why is it still faster?',
      options: [
        {
          text: 'Each joint turns directly to its end angle at its own best speed',
          right: true,
          why: 'Nothing holds the tool to a line, so the joints can run near their limits.',
        },
        { text: 'PTP ignores the speed override', why: 'Both moves ran at 50%.' },
        { text: 'The tool weighs less on a curve', why: 'The weight is the same on both paths.' },
      ],
    },
    conclusion:
      'Use PTP to cross free space quickly and LIN where the path itself matters, such as approaching a part or welding.',
    learn: 'motion',
    department: 'controller',
  },
  {
    id: 'profiles',
    title: 'Smooth or sudden',
    minutes: 5,
    goal: 'See what the velocity profile does to the same swing of J1.',
    theory: [
      'A trapezoid profile switches its acceleration on and off at once. An S-curve builds it up and lets it fade.',
      'Choose Acceleration in the graph to see the difference.',
    ],
    layout: 'single',
    mode: 'manual',
    speed: 0.5,
    start: [-60, 10, 20, 0, 60, 0],
    controls: ['profile', 'speed'],
    actions: [{ label: 'Swing J1 by 120°', run: swing }],
    graph: true,
    steps: [
      {
        text: 'Swing once with the S-curve profile.',
        done: (c) => swings(c.seen).some((m) => m.profile === 'scurve'),
      },
      {
        text: 'Choose Trapezoid and swing again at the same speed.',
        done: (c) => {
          const all = swings(c.seen);
          return all.some(
            (m) =>
              m.profile === 'trapezoid' &&
              all.some((k) => k.profile === 'scurve' && k.speed === m.speed),
          );
        },
      },
      {
        text: 'Set the speed to 100% and swing once more.',
        done: (c) => swings(c.seen).some((m) => m.speed > 0.99),
      },
    ],
    live: [
      JOINTS[0],
      { label: 'J1 speed', value: (s) => `${fmt(radToDeg(s.qd[0]), 0)} °/s` },
      SPEED,
    ],
    table: {
      columns: ['Profile', 'Speed', 'Peak acceleration (°/s²)', 'Time (s)'],
      bar: 3,
      from: (seen) =>
        swings(seen).map((m) => [
          m.profile === 'scurve' ? 'S-curve' : 'Trapezoid',
          pct(m.speed),
          Math.round(m.peakAccelDegS2),
          Number(m.seconds.toFixed(2)),
        ]),
    },
    question: {
      text: 'The S-curve takes a little longer. What do you get for it?',
      options: [
        {
          text: 'Less shaking and less wear',
          right: true,
          why: 'Force builds up gradually, so the arm and the gearboxes are not knocked.',
        },
        {
          text: 'A higher top speed',
          why: 'Top speed comes from the motor and gearbox, not from the profile.',
        },
        { text: 'A shorter path', why: 'Both swings follow exactly the same path.' },
      ],
    },
    conclusion:
      'A profile trades a little time for smoothness. Robots that carry fragile or heavy parts use the smooth one.',
    learn: 'motion',
    department: 'drive',
  },
  {
    id: 'cycle',
    title: 'Speed and cycle time',
    minutes: 6,
    goal: 'Measure how much time higher speed really saves in a pick-and-place job.',
    theory: [
      'Cycle time is the time for one complete round: approach, grip, lift, carry, lower, release and return.',
      'Change only the speed between runs. Everything else must stay the same for a fair test.',
    ],
    layout: 'single',
    mode: 'simulation',
    speed: 0.25,
    controls: ['job', 'speed'],
    steps: [
      { text: 'Run one cycle at 25%.', done: (c) => cycles(c, 0.25) },
      { text: 'Set the speed to 50% and run again.', done: (c) => cycles(c, 0.5) },
      { text: 'Set the speed to 100% and run again.', done: (c) => cycles(c, 1) },
    ],
    live: [
      SPEED,
      {
        label: 'Step',
        value: (s) =>
          s.scenario.running ? (s.scenario.steps[s.scenario.index]?.label ?? '') : 'Idle',
      },
      { label: 'This cycle', value: (s) => `${fmt(s.scenario.cycleSeconds, 1)} s` },
    ],
    table: {
      columns: ['Speed', 'Path (mm)', 'Cycle time (s)'],
      bar: 2,
      from: (seen) =>
        seen.jobs
          .filter((j) => j.kind === 'cycle')
          .map((j) => [pct(j.speed), Math.round(j.pathMm ?? 0), Number(j.seconds.toFixed(2))]),
    },
    question: {
      text: 'From 50% to 100% the cycle time did not halve. Why?',
      options: [
        {
          text: 'The gripper and the speeding up and slowing down still take time',
          right: true,
          why: 'Short moves never reach top speed, and the fingers close at their own pace.',
        },
        { text: 'The path got longer', why: 'Compare the path column: it stayed the same.' },
        {
          text: 'The controller refuses to go above 50%',
          why: 'It ran at 100%. The time did fall, only by less than half.',
        },
      ],
    },
    conclusion:
      'Speed helps less and less. Shorter moves and less waiting often save more than a faster robot.',
    learn: 'simulate',
    department: 'gripper',
  },
  {
    id: 'safety',
    title: 'Stop, fault and recovery',
    minutes: 6,
    goal: 'Practise the right order after an emergency stop and after a fault.',
    theory: [
      'An emergency stop is latched: the robot stays stopped until a person has checked the cell and pressed Reset.',
      'A fault stops the robot by itself. Its code tells you what to repair first.',
    ],
    layout: 'single',
    mode: 'simulation',
    speed: 0.3,
    controls: ['job', 'faults'],
    steps: [
      {
        text: 'Press Run, then press the red STOP at the top while the arm moves.',
        done: (c) => c.seen.estops.whileMoving > 0,
      },
      {
        text: 'Try to press Run again. Read why it is refused.',
        done: (c) => c.seen.estops.refused,
      },
      {
        text: 'The cell is clear. Press Reset, then Run to continue.',
        done: (c) => c.seen.estops.reset && c.s.scenario.running,
      },
      {
        text: 'Cause a lost encoder signal (E-210) on J2.',
        done: (c) => c.seen.faultsSeen.has('E-210'),
      },
      {
        text: 'Read the message on the 3D view, then press Reset.',
        done: (c) => c.seen.faultsCleared.has('E-210'),
      },
      {
        text: 'Press Run and let the cycle finish.',
        done: (c) => c.seen.faultsCleared.has('E-210') && c.seen.jobs.length > 0,
      },
    ],
    live: [
      {
        label: 'State',
        value: (s) =>
          ({
            ready: 'Ready',
            moving: 'Moving',
            paused: 'Paused',
            estop: 'Emergency stop',
            fault: 'Fault',
          })[s.state],
      },
      { label: 'Active faults', value: (s) => s.faults.map((f) => f.code).join(', ') || 'None' },
      {
        label: 'Cube',
        value: (s) => (s.payload ? 'In the gripper' : 'On a stand'),
      },
    ],
    question: {
      text: 'Why does the robot not continue by itself when STOP is released?',
      options: [
        {
          text: 'Someone could still be inside the cell',
          right: true,
          why: 'A person must check first and then decide to restart.',
        },
        { text: 'The motors need time to cool', why: 'Cooling has nothing to do with the stop.' },
        {
          text: 'It has forgotten its program',
          why: 'It remembers the step it was on. You saw it continue from there.',
        },
      ],
    },
    conclusion: 'Stop, look, remove the cause, reset, restart. Always in that order.',
    learn: 'safety',
    department: 'safety',
  },
  {
    id: 'handover',
    title: 'Two robots, one table',
    minutes: 5,
    goal: 'See how two robots share a space without touching each other.',
    theory: [
      'Robot A puts the cube on the table in the middle, and Robot B takes it from there.',
      'The table is a shared zone. A robot must own the zone before it enters, and gives it back once it has left.',
    ],
    layout: 'handover',
    mode: 'simulation',
    speed: 0.5,
    controls: ['job', 'speed'],
    steps: [
      {
        text: 'Run one handover and watch Robot B while A is at the table.',
        done: (c) => c.seen.jobs.some((j) => j.kind === 'handover'),
      },
      {
        text: 'Set the speed to 100% and run another one.',
        done: (c) => cycles(c, 1, 'handover'),
      },
    ],
    live: [
      ...['A', 'B'].map((id) => ({
        label: `Robot ${id}`,
        value: (s: RobotStore) => {
          const sc = s.robots.find((r) => r.id === id)?.scenario;
          if (sc?.waitingFor) return 'Waiting for the table';
          return sc?.running ? (sc.steps[sc.index]?.label ?? 'Working') : 'Idle';
        },
      })),
      {
        label: 'Table owned by',
        value: (s) => Object.values(s.job?.zones ?? {})[0] ?? 'Nobody',
      },
      { label: 'This cycle', value: (s) => `${fmt(s.job?.cycleSeconds ?? 0, 1)} s` },
    ],
    table: {
      columns: ['Speed', 'Robot waited (s)', 'Cycle time (s)'],
      bar: 2,
      from: (seen) =>
        seen.jobs
          .filter((j) => j.kind === 'handover')
          .map((j) => [
            pct(j.speed),
            Number((j.waitedS ?? 0).toFixed(1)),
            Number(j.seconds.toFixed(1)),
          ]),
    },
    question: {
      text: 'What would happen without the interlock?',
      options: [
        {
          text: 'Both arms could be over the table at once and collide',
          right: true,
          why: 'B starts as soon as the cube is down, while A is still leaving.',
        },
        {
          text: 'The cube would be painted twice',
          why: 'Nothing is painted here. The danger is two arms in one space.',
        },
        {
          text: 'Nothing, because the robots can see each other',
          why: 'They cannot. They only know what the signals tell them.',
        },
      ],
    },
    conclusion:
      'An interlock costs a short wait and prevents a crash. Every shared space needs one.',
    learn: 'cell',
    department: 'system',
  },
  {
    id: 'conveyor',
    title: 'Find the bottleneck',
    minutes: 6,
    goal: 'Measure how many parts per minute a sorting line finishes, and what holds it back.',
    theory: [
      'The feeder puts a new part on the belt every 5 seconds, so at most 12 parts can arrive each minute.',
      `Each run is counted after ${LINE_RUN_S} seconds of simulated time. Choose 4× to get there sooner.`,
    ],
    layout: 'sorting',
    mode: 'simulation',
    speed: 0.3,
    controls: ['job', 'speed'],
    steps: [
      {
        text: `Start the line at 30% and let it run for ${LINE_RUN_S} seconds.`,
        done: (c) => cycles(c, 0.3, 'line'),
      },
      {
        text: 'Stop, clear the line, set 100% and measure again.',
        done: (c) => cycles(c, 1, 'line'),
      },
    ],
    live: [
      { label: 'Run time', value: (s) => `${fmt(s.line?.elapsedS ?? 0, 0)} s` },
      { label: 'Parts fed', value: (s) => String(s.line?.fed ?? 0) },
      {
        label: 'Parts finished',
        value: (s) => String((s.line?.good ?? 0) + (s.line?.rejected ?? 0)),
      },
      {
        label: 'Waiting on the belt',
        value: (s) => String(s.line?.conveyors[0]?.parts ?? 0),
      },
    ],
    table: {
      columns: ['Speed', 'On the belt', 'Finished per minute'],
      bar: 2,
      from: (seen) =>
        seen.jobs
          .filter((j) => j.kind === 'line')
          .map((j) => [pct(j.speed), j.waiting ?? 0, j.parts ?? 0]),
    },
    question: {
      text: 'At 100%, 12 parts arrive each minute. What limits the line?',
      options: [
        {
          text: 'The robot',
          right: true,
          why: 'It finishes fewer parts than arrive, so parts pile up on the belt.',
        },
        {
          text: 'The feeder',
          why: 'If the feeder were the limit, the belt would be empty and the robot would wait.',
        },
        {
          text: 'The pallet',
          why: 'A full pallet is changed at once in this model, so it holds nothing back.',
        },
      ],
    },
    conclusion:
      'A line is only as fast as its slowest station. Improve that one first, for example with a second robot.',
    learn: 'cell',
    department: 'conveyor',
  },
];

export const experiment = (id: string | null) => EXPERIMENTS.find((e) => e.id === id) ?? null;
