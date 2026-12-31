import type { CellLayout } from '../../types/workcell';
import { bayCell, lineCell, relayCell, TUCKED_HOME } from './build';
import { CAR, FRAME, makePart } from './parts';

const COLORS = [0xd0312d, 0xf2b705, 0x2e9e5b, 0x2f6fd6];

/** One arm builds a tower, colour by colour. */
const tower: CellLayout = {
  id: 'tower',
  name: 'Stack a tower',
  description: 'One arm stacks four coloured cubes on top of each other.',
  workcell: {
    id: 'tower',
    name: 'Stack a tower',
    stations: [
      { id: 'tray', name: 'Tray', kind: 'rack', center: [400, -260], size: [190, 190, 100] },
      {
        id: 'tower-base',
        name: 'Tower base',
        kind: 'table',
        center: [420, 220],
        size: [150, 150, 60],
      },
    ],
    objects: COLORS.map((color, i) => ({
      id: ['red', 'yellow', 'green', 'blue'][i],
      name: `${['Red', 'Yellow', 'Green', 'Blue'][i]} cube`,
      sizeMm: 40,
      massKg: 0.2,
      color,
      type: 'cube',
      startStation: 'tray',
      startOffset: [(i % 2 ? 1 : -1) * 45, (i < 2 ? -1 : 1) * 45] as [number, number],
    })),
    approachHeightMm: 100,
    graspToleranceMm: 15,
  },
  robots: [
    { id: 'A', name: 'Robot A', position: [0, 0], yawDeg: 0, home: TUCKED_HOME, role: 'Stacks' },
  ],
  sharedStations: [],
  job: 'script',
  script: `# Stack a tower: each PLACE lands on top of what is already there.
ROBOT A
  HOME
  PICK red
  PLACE tower-base
  PICK yellow
  PLACE tower-base
  PICK green
  PLACE tower-base
  PICK blue
  PLACE tower-base
  SAY The tower stands.
  HOME
`,
};

/** One arm looks after a machine tool. */
const tending: CellLayout = {
  id: 'tending',
  name: 'Machine tending',
  description: 'One arm loads blanks into a CNC machine, waits, and takes the finished parts out.',
  workcell: {
    id: 'tending',
    name: 'Machine tending',
    stations: [
      { id: 'blanks', name: 'Blanks', kind: 'rack', center: [120, -430], size: [210, 150, 90] },
      { id: 'cnc', name: 'CNC machine', kind: 'machine', center: [500, 0], size: [170, 170, 110] },
      {
        id: 'finished',
        name: 'Finished parts',
        kind: 'pallet',
        center: [120, 430],
        size: [210, 150, 90],
        slots: { cols: 3, rows: 1, pitchMm: 64, layers: 1 },
      },
    ],
    objects: [0, 1, 2].map((i) => ({
      ...makePart('box', i + 1, 'blanks', { startOffset: [(i - 1) * 64, 0] }),
      id: `blank-${i + 1}`,
      name: `Blank ${i + 1}`,
      type: 'blank',
      color: 0x6b5a4a,
    })),
    approachHeightMm: 100,
    graspToleranceMm: 15,
  },
  robots: [
    { id: 'A', name: 'Robot A', position: [0, 0], yawDeg: 0, home: TUCKED_HOME, role: 'Tends' },
  ],
  sharedStations: [],
  job: 'script',
  script: `# Machine tending: START runs the machine, WAIT cnc waits until it is finished.
ROBOT A
  HOME
  REPEAT 3
    PICK blank
    PLACE cnc
    HOME
    START cnc FOR 4
    WAIT cnc
    PICK cnc
    PLACE finished
  END
  HOME
`,
};

export const oneToThree: CellLayout[] = [
  tower,
  tending,
  lineCell({
    id: 'car-1',
    name: 'Car assembly',
    description: 'One arm fits the engine, both doors and four wheels to a car.',
    product: CAR,
    bodyColor: 0x2f6fd6,
    count: 1,
    prefitted: ['seat-l', 'seat-r', 'cabin', 'trunk'],
    stops: [
      [
        {
          role: 'Builds the car',
          work: 'fit engine engine; fit door door-r; fit door door-l; fit wheel wheel-fr; fit wheel wheel-rr; fit wheel wheel-fl; fit wheel wheel-rl',
        },
      ],
    ],
  }),
  bayCell({
    id: 'pallet-2',
    name: 'Shared pallet',
    description: 'Two arms stack boxes on one pallet and take turns over it.',
    bays: 1,
    kind: 'pallet',
    parts: ['box'],
    count: 6,
  }),
  lineCell({
    id: 'weld-2',
    name: 'Frame welding',
    description: 'One arm sets the posts of a steel frame, the other welds their feet.',
    product: FRAME,
    count: 1,
    stops: [
      [
        {
          role: 'Sets the posts',
          work: 'fit post post-1; fit post post-2; signal near-set; fit post post-3; fit post post-4; signal far-set',
        },
        {
          role: 'Welds',
          tool: 'welder',
          work: 'wait near-set; weld foot-1; weld foot-2; wait far-set; weld foot-3; weld foot-4',
        },
      ],
    ],
  }),
  lineCell({
    id: 'car-2',
    name: 'Car assembly',
    description: 'Two arms, one on each side, fit doors and wheels to two cars.',
    product: CAR,
    bodyColor: 0xd0312d,
    count: 2,
    prefitted: ['engine', 'seat-l', 'seat-r', 'cabin', 'hood', 'trunk'],
    stops: [
      [
        { role: 'Right side', work: 'fit door door-r; fit wheel wheel-fr; fit wheel wheel-rr' },
        { role: 'Left side', work: 'fit door door-l; fit wheel wheel-fl; fit wheel wheel-rl' },
      ],
    ],
  }),
  relayCell({
    id: 'relay-3',
    name: 'Relay',
    description: 'Three arms pass cans from table to table and check each one on the way.',
    arms: 3,
    part: 'can',
    count: 4,
    extra: { 2: { role: 'Passes and checks', line: 'INSPECT @' } },
  }),
  lineCell({
    id: 'paint-3',
    name: 'Paint shop',
    description: 'One arm closes the body, one sprays it, one inspects the coat.',
    product: CAR,
    count: 2,
    colors: ['red', 'blue'],
    prefitted: ['engine', 'seat-l', 'seat-r', 'door-l', 'door-r', 'trunk'],
    stops: [
      [
        {
          role: 'Closes the body',
          tool: 'vacuum',
          work: 'fit cabin cabin; fit hood hood; signal closed',
        },
        { role: 'Paints', tool: 'sprayer', work: 'wait closed; paint *' },
      ],
      [{ role: 'Inspects', tool: 'camera', work: 'inspect' }],
    ],
  }),
  lineCell({
    id: 'car-3',
    name: 'Car assembly',
    description: 'Three arms at two stops: engine and seats, then doors, then wheels.',
    product: CAR,
    bodyColor: 0x2e9e5b,
    count: 2,
    prefitted: ['cabin', 'trunk'],
    stops: [
      [
        { role: 'Engine and right door', work: 'fit engine engine; fit door door-r' },
        { role: 'Seats and left door', work: 'fit seat seat-l; fit seat seat-r; fit door door-l' },
      ],
      [
        {
          role: 'Wheels',
          work: 'fit wheel wheel-fr; fit wheel wheel-rr; fit wheel wheel-fl; fit wheel wheel-rl',
        },
      ],
    ],
  }),
];
