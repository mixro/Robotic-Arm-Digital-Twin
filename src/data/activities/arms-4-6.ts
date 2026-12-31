import type { CellLayout } from '../../types/workcell';
import { bayCell, lineCell, relayCell } from './build';
import * as job from './jobs';
import { BATTERY, BOARD, CAR, ENGINE, FRAME } from './parts';

const four: CellLayout[] = [
  bayCell({
    id: 'pallet-4',
    name: 'Two pallet bays',
    description: 'Two pairs of arms stack boxes and cartons, one pallet per pair.',
    bays: 2,
    kind: 'pallet',
    parts: ['box', 'carton'],
    count: 5,
  }),
  bayCell({
    id: 'machines-4',
    name: 'Machine shop',
    description: 'Two CNC machines, each with an arm that loads and an arm that unloads.',
    bays: 2,
    kind: 'machine',
    parts: ['box'],
    count: 3,
  }),
  lineCell({
    id: 'board-4',
    name: 'Circuit board',
    description: 'Processor, memory and capacitors are placed and soldered on two boards.',
    product: BOARD,
    count: 2,
    stops: [
      [job.processor, job.memory],
      [
        { role: 'Capacitors and cooler', work: `${job.CAPACITORS}; fit cooler cooler; signal set` },
        { role: 'Solders', tool: 'welder', work: 'wait set; weld solder-1; weld solder-2' },
      ],
    ],
  }),
  lineCell({
    id: 'car-4',
    name: 'Car assembly',
    description: 'Four arms at two stops: engine, seats and doors, then cabin, hood and wheels.',
    product: CAR,
    bodyColor: 0xf2b705,
    count: 2,
    prefitted: ['trunk'],
    stops: [
      [job.engineAndDoor, job.seatsAndDoor],
      [job.cabinAndHood, { role: 'All four wheels', work: job.ALL_WHEELS }],
    ],
  }),
];

const five: CellLayout[] = [
  relayCell({
    id: 'relay-5',
    name: 'Bottle relay',
    description: 'Five arms hand bottles down the line; the third one checks each bottle.',
    arms: 5,
    part: 'bottle',
    count: 4,
    extra: { 3: { role: 'Passes and checks', line: 'INSPECT @' } },
  }),
  lineCell({
    id: 'frame-5',
    name: 'Frame welding',
    description: 'Posts, welds, beams and a top plate make a steel frame at three stops.',
    product: FRAME,
    count: 2,
    stops: [
      [job.postsRight, job.postsLeft],
      [
        {
          role: 'Welds feet and joints',
          tool: 'welder',
          work: `${job.FEET}; wait beams-set; ${job.JOINTS}`,
        },
        { role: 'Sets the beams', work: 'fit beam beam-1; fit beam beam-2; signal beams-set' },
      ],
      [job.plate],
    ],
  }),
  lineCell({
    id: 'engine-5',
    name: 'Engine assembly',
    description: 'Pistons, gasket, cylinder head, bolts and pulleys go into two engines.',
    product: ENGINE,
    count: 2,
    stops: [
      [
        { role: 'Four pistons', work: `${job.PISTONS}; signal pistons-in` },
        { role: 'Gasket glue', tool: 'sprayer', work: 'wait pistons-in; glue gasket' },
      ],
      [
        {
          role: 'Head and cam cover',
          tool: 'vacuum',
          work: 'fit head head; signal head-on; wait bolted; fit camcover camcover',
        },
        {
          role: 'Bolts the head',
          tool: 'screwdriver',
          work: `wait head-on; ${job.BOLTS}; signal bolted`,
        },
      ],
      [job.pulleys],
    ],
  }),
  lineCell({
    id: 'car-5',
    name: 'Car assembly',
    description: 'Five arms at three stops, with a pair of wheels fitted from each side.',
    product: CAR,
    bodyColor: 0xf26a1b,
    count: 2,
    prefitted: ['trunk'],
    stops: [
      [job.engineAndDoor, job.seatsAndDoor],
      [job.cabinAndHood, job.wheelsLeft],
      [job.wheelsRight],
    ],
  }),
];

const six: CellLayout[] = [
  bayCell({
    id: 'pallet-6',
    name: 'Three pallet bays',
    description: 'Three pairs of arms stack boxes, cans and cartons.',
    bays: 3,
    kind: 'pallet',
    parts: ['box', 'can', 'carton'],
    count: 5,
  }),
  lineCell({
    id: 'battery-6',
    name: 'Battery pack',
    description: 'Modules, busbars, glue, covers and screws make two electric-car batteries.',
    product: BATTERY,
    count: 2,
    stops: [
      [job.modulesRight, job.modulesLeft],
      [job.busbars, job.sealant],
      [
        job.covers,
        { role: 'Four screws', tool: 'screwdriver', work: `wait covered; ${job.SCREWS}` },
      ],
    ],
  }),
  lineCell({
    id: 'body-6',
    name: 'Body shop',
    description: 'Doors and cabin are set and welded: two welders and a third for the windscreen.',
    product: CAR,
    count: 2,
    prefitted: ['trunk', 'hood'],
    stops: [
      [job.doorRight, job.doorLeft],
      [job.weldRight, job.weldLeft],
      [job.cabin, job.weldScreen],
    ],
  }),
  lineCell({
    id: 'car-6',
    name: 'Car assembly',
    description: 'Six arms at three stops: inside first, then the shell, then the wheels.',
    product: CAR,
    bodyColor: 0x2f6fd6,
    count: 2,
    prefitted: ['trunk'],
    stops: [
      [job.engineAndDoor, job.seatsAndDoor],
      [job.cabinAndHood, job.bumpers],
      [job.wheelsRight, job.wheelsLeft],
    ],
  }),
];

export const fourToSix: CellLayout[] = [...four, ...five, ...six];
