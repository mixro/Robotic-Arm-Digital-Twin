import type { CellLayout } from '../../types/workcell';

export interface ExampleScript {
  name: string;
  text: string;
}

const SINGLE: ExampleScript[] = [
  {
    name: 'Pick and place',
    text: `# Move the cube to Stand B and come home.
ROBOT A
  PICK cube
  PLACE stand-b
  HOME
`,
  },
  {
    name: 'Back and forth, three times',
    text: `# A loop: everything between REPEAT and END runs three times.
ROBOT A
  REPEAT 3
    PICK cube
    PLACE stand-b
    WAIT 0.5
    PICK cube
    PLACE stand-a
  END
  HOME
`,
  },
  {
    name: 'Move to coordinates',
    text: `# X, Y, Z in mm from the robot's base. SHIFT moves in a straight line.
ROBOT A
  SPEED 50
  MOVE 450 0 400
  SHIFT 0 150 0
  SHIFT 0 -300 0
  SPEED 100
  MOVE TO stand-a ABOVE 150
  JOINT 1 45
  HOME
`,
  },
];

const HANDOVER: ExampleScript[] = [
  {
    name: 'Handover with a signal',
    text: `# Two programs run side by side. Robot B waits until Robot A says the cube is there.
ROBOT A
  PICK cube
  PLACE handover
  SIGNAL cube-ready
  HOME

ROBOT B
  WAIT cube-ready
  PICK cube
  PLACE stand-b
  HOME
`,
  },
  {
    name: 'There and back again',
    text: `ROBOT A
  PICK cube
  PLACE handover
  SIGNAL to-b
  WAIT to-a
  PICK cube
  PLACE stand-a
  HOME

ROBOT B
  WAIT to-b
  PICK cube
  PLACE stand-b
  WAIT 1
  PICK cube
  PLACE handover
  SIGNAL to-a
  HOME
`,
  },
];

/** Movement only: fits every cell, since each robot just moves in its own free space. */
const wave = (layout: CellLayout): ExampleScript => ({
  name: layout.robots.length > 1 ? 'Every robot waves in turn' : 'Wave',
  text: layout.robots
    .map((r, i) => {
      const next = layout.robots[i + 1];
      return [
        `ROBOT ${r.id}`,
        ...(i ? [`  WAIT go-${r.id.toLowerCase()}`] : []),
        '  JOINT 5 20',
        '  JOINT 5 80',
        ...(next ? [`  SIGNAL go-${next.id.toLowerCase()}`] : []),
        '  HOME',
        '',
      ].join('\n');
    })
    .join('\n'),
});

/** Ready-made texts to start from: the cell's own activity first, then small examples. */
export function examplesFor(layout: CellLayout): ExampleScript[] {
  const own = layout.script ? [{ name: `Activity: ${layout.name}`, text: layout.script }] : [];
  const extra = layout.id === 'single' ? SINGLE : layout.id === 'handover' ? HANDOVER : [];
  return [...own, ...extra, wave(layout)];
}
