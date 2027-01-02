/** Text of the Learn page: the path of a command, what each axis does, and the glossary. */

export interface Stage {
  id: string;
  name: string;
  does: string;
  here: string;
}

/** From an instruction to a moving tool, in the order it happens. */
export const STAGES: Stage[] = [
  {
    id: 'program',
    name: 'Program',
    does: 'Says what should happen, for example "pick the cube". A person writes it, or teaches it by moving the arm.',
    here: 'The Instructions and Program pages.',
  },
  {
    id: 'planner',
    name: 'Path planner',
    does: 'Turns a target into a path and a speed for every moment, within the limits of every joint.',
    here: 'The dashed line in the 3D view is the planned path. It is checked for collisions before the arm moves.',
  },
  {
    id: 'ik',
    name: 'Inverse kinematics',
    does: 'Works out the six joint angles that put the tool at each point of the path.',
    here: 'The Monitor shows the last solution: how many steps it took and how exact it is.',
  },
  {
    id: 'drive',
    name: 'Servo drives',
    does: 'Six power amplifiers, one per motor. Each pushes current through its motor until the joint is at the angle it was told.',
    here: 'Simplified: the joints follow their set angles exactly. Fault E-220 shows what happens when one cannot.',
  },
  {
    id: 'motor',
    name: 'Motor and gearbox',
    does: 'The motor spins fast with little force. The gearbox makes it about 100 times slower and about 100 times stronger.',
    here: 'Simplified: you see the joint turn. Each joint has a real top speed and acceleration.',
  },
  {
    id: 'joint',
    name: 'Joint',
    does: 'Turns one link of the arm. Six joints together place the tool anywhere in reach, at any angle.',
    here: 'The Jog page moves each joint on its own.',
  },
  {
    id: 'encoder',
    name: 'Encoder',
    does: 'Measures the real angle of the motor thousands of times per turn and reports it to the drive, which corrects any error. This closes the loop.',
    here: 'Fault E-210 is a lost encoder signal. The robot stops at once, because it no longer knows where it is.',
  },
];

export const AXES: { id: string; moves: string; like: string }[] = [
  { id: 'J1', moves: 'Turns the whole arm left and right', like: 'Your waist' },
  { id: 'J2', moves: 'Leans the upper arm forward and back', like: 'Your shoulder' },
  { id: 'J3', moves: 'Folds and stretches the forearm', like: 'Your elbow' },
  { id: 'J4', moves: 'Rolls the forearm', like: 'Turning your palm up' },
  { id: 'J5', moves: 'Bends the wrist', like: 'Your wrist nodding' },
  { id: 'J6', moves: 'Spins the tool', like: 'Turning a screwdriver' },
];

export const GLOSSARY: [string, string][] = [
  ['TCP', 'Tool centre point: the working tip of the tool, the point you program.'],
  ['Base frame', 'Coordinates fixed to the robot base. X is forward, Y is left, Z is up.'],
  ['Tool frame', 'Coordinates fixed to the tool, which turn with it.'],
  ['PTP', 'Point to point: every joint takes its shortest way. Fast, but the tool path is curved.'],
  ['LIN', 'Linear: the tool moves in a straight line at a controlled speed.'],
  [
    'Singularity',
    'A pose where two joint axes line up and the tool loses a direction of movement.',
  ],
  ['Payload', 'The mass the robot carries, including the tool.'],
  ['Interlock', 'A rule that lets only one robot into a shared space at a time.'],
  ['Override', 'A percentage that slows every movement down, used when testing.'],
  ['Cycle time', 'How long one complete round of the job takes.'],
];
