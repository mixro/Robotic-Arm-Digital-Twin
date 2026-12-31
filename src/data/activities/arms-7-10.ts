import type { CellLayout } from '../../types/workcell';
import { bayCell, lineCell, relayCell, type Job } from './build';
import * as job from './jobs';
import { BATTERY, BOARD, CAR, crateFor, ENGINE, FRAME } from './parts';

const bolts = (role: string, which: [number, number]): Job => ({
  role,
  tool: 'screwdriver',
  work: which.map((n) => `screw bolt-${n}`).join('; '),
});

const seven: CellLayout[] = [
  relayCell({
    id: 'relay-7',
    name: 'Carton relay',
    description: 'Seven arms pass cartons down a zigzag of tables, with two checks on the way.',
    arms: 7,
    part: 'carton',
    count: 4,
    extra: {
      2: { role: 'Passes and checks', line: 'INSPECT @' },
      5: { role: 'Passes and checks', line: 'INSPECT @' },
    },
  }),
  lineCell({
    id: 'pack-7',
    name: 'Order packing',
    description: 'Six arms each put one item in every crate, and a camera checks the order.',
    product: crateFor(['bottle', 'can', 'carton', 'jar', 'box', 'bottle']),
    count: 2,
    stops: [
      [
        { role: 'Bottles', work: 'fit bottle bottle-1' },
        { role: 'Jars', work: 'fit jar jar-1' },
      ],
      [
        { role: 'Cans', work: 'fit can can-1' },
        { role: 'Boxes', work: 'fit box box-1' },
      ],
      [
        { role: 'Cartons', work: 'fit carton carton-1' },
        { role: 'More bottles', work: 'fit bottle bottle-2' },
      ],
      [job.inspect],
    ],
  }),
  lineCell({
    id: 'board-7',
    name: 'Circuit board',
    description: 'Four arms place the parts, two solder them, and a camera tests each board.',
    product: BOARD,
    count: 2,
    stops: [
      [job.processor, job.memory],
      [
        { role: 'Capacitors', work: job.CAPACITORS },
        { role: 'Cooler and connector', work: 'fit cooler cooler; fit connector connector' },
      ],
      [
        { role: 'Solders the connector', tool: 'welder', work: 'weld solder-3; weld solder-2' },
        { role: 'Solders the capacitors', tool: 'welder', work: 'weld solder-1' },
      ],
      [job.inspect],
    ],
  }),
  lineCell({
    id: 'car-7',
    name: 'Car assembly',
    description: 'Seven arms at four stops, ending with a camera check of the finished car.',
    product: CAR,
    bodyColor: 0xd0312d,
    count: 2,
    prefitted: ['trunk'],
    stops: [
      [job.engineAndDoor, job.seatsAndDoor],
      [job.cabinAndHood, job.bumpers],
      [job.wheelsRight, job.wheelsLeft],
      [job.inspect],
    ],
  }),
];

const eight: CellLayout[] = [
  bayCell({
    id: 'machines-8',
    name: 'Machine shop',
    description: 'Four CNC machines, each with an arm that loads and an arm that unloads.',
    bays: 4,
    kind: 'machine',
    parts: ['box', 'jar'],
    count: 3,
  }),
  lineCell({
    id: 'battery-8',
    name: 'Battery pack',
    description: 'Welded busbars, sealant, covers and screws, with a final camera check.',
    product: BATTERY,
    count: 2,
    stops: [
      [job.modulesRight, job.modulesLeft],
      [
        job.busbars,
        {
          role: 'Welds the busbars',
          tool: 'welder',
          work: 'wait busbars-on; weld busbar-1; weld busbar-2',
        },
      ],
      [{ ...job.covers, work: `wait sealed; ${job.covers.work}` }, job.sealant],
      [
        { role: 'Four screws', tool: 'screwdriver', work: `${job.SCREWS}; signal screwed` },
        { role: 'Inspects', tool: 'camera', work: 'wait screwed; inspect' },
      ],
    ],
  }),
  lineCell({
    id: 'body-8',
    name: 'Body and paint shop',
    description: 'Doors, welding, cabin and paint: two bodies leave in two colours.',
    product: CAR,
    count: 2,
    colors: ['blue', 'yellow'],
    prefitted: ['trunk', 'hood'],
    stops: [
      [job.doorRight, job.doorLeft],
      [job.weldRight, job.weldLeft],
      [job.cabin, job.weldScreen],
      [job.paint, job.inspectPaint],
    ],
  }),
  lineCell({
    id: 'car-8',
    name: 'Car assembly',
    description: 'Eight arms at four stops: inside, doors, shell and wheels.',
    product: CAR,
    bodyColor: 0x2e9e5b,
    count: 2,
    prefitted: ['trunk'],
    stops: [
      [job.engine, job.seats],
      [job.doorRight, job.doorLeft],
      [job.cabinAndHood, job.bumpers],
      [job.wheelsRight, job.wheelsLeft],
    ],
  }),
];

const nine: CellLayout[] = [
  relayCell({
    id: 'relay-9',
    name: 'Box relay',
    description: 'Nine arms pass boxes from one end of the hall to the other.',
    arms: 9,
    part: 'box',
    count: 4,
    extra: { 5: { role: 'Passes and checks', line: 'INSPECT @' } },
  }),
  lineCell({
    id: 'frame-9',
    name: 'Frame welding',
    description: 'Four welding steps, a top plate, paint and a check make two steel frames.',
    product: FRAME,
    count: 2,
    colors: ['blue', 'orange'],
    stops: [
      [job.postsRight, job.postsLeft],
      [
        { role: 'Welds the right feet', tool: 'welder', work: 'weld foot-1; weld foot-2' },
        { role: 'Welds the left feet', tool: 'welder', work: 'weld foot-3; weld foot-4' },
      ],
      [
        { role: 'Sets the beams', work: 'fit beam beam-1; fit beam beam-2; signal beams-set' },
        { role: 'Welds the joints', tool: 'welder', work: `wait beams-set; ${job.JOINTS}` },
      ],
      [job.plate, { role: 'Paints', tool: 'sprayer', work: 'wait closed; paint *' }],
      [job.inspect],
    ],
  }),
  lineCell({
    id: 'engine-9',
    name: 'Engine assembly',
    description: 'Nine arms build two engines, from the pistons to the final check.',
    product: ENGINE,
    count: 2,
    stops: [
      [
        { role: 'Front pistons', work: 'fit piston piston-1; fit piston piston-2' },
        { role: 'Rear pistons', work: 'fit piston piston-3; fit piston piston-4' },
      ],
      [
        { role: 'Cylinder head', tool: 'vacuum', work: 'wait gasket-on; fit head head' },
        { role: 'Gasket glue', tool: 'sprayer', work: 'glue gasket; signal gasket-on' },
      ],
      [bolts('Right bolts', [1, 2]), bolts('Left bolts', [3, 4])],
      [job.pulleys, { role: 'Cam cover', tool: 'vacuum', work: 'fit camcover camcover' }],
      [job.inspect],
    ],
  }),
  lineCell({
    id: 'car-9',
    name: 'Car assembly',
    description: 'Nine arms at five stops, with a paint stop before bumpers and wheels.',
    product: CAR,
    count: 2,
    colors: ['red', 'silver'],
    prefitted: ['trunk'],
    stops: [
      [job.engine, job.seats],
      [job.doorRight, job.doorLeft],
      [job.cabinAndHood, job.weldScreen],
      [job.paint, { ...job.bumpers, work: `wait painted; ${job.bumpers.work}` }],
      [{ role: 'All four wheels', work: job.ALL_WHEELS }],
    ],
  }),
];

const ten: CellLayout[] = [
  bayCell({
    id: 'pallet-10',
    name: 'Distribution centre',
    description: 'Five pairs of arms fill five pallets with five kinds of goods.',
    bays: 5,
    kind: 'pallet',
    parts: ['box', 'can', 'carton', 'jar', 'bottle'],
    count: 4,
  }),
  lineCell({
    id: 'battery-10',
    name: 'Battery factory',
    description: 'The complete battery pack: modules, busbars, covers, screws, paint and check.',
    product: BATTERY,
    count: 2,
    colors: ['green', 'blue'],
    stops: [
      [job.modulesRight, job.modulesLeft],
      [
        job.busbars,
        {
          role: 'Welds the busbars',
          tool: 'welder',
          work: 'wait busbars-on; weld busbar-1; weld busbar-2',
        },
      ],
      [{ ...job.covers, work: `wait sealed; ${job.covers.work}` }, job.sealant],
      [
        { role: 'Right screws', tool: 'screwdriver', work: 'screw screw-1; screw screw-2' },
        { role: 'Left screws', tool: 'screwdriver', work: 'screw screw-3; screw screw-4' },
      ],
      [job.paint, job.inspectPaint],
    ],
  }),
  lineCell({
    id: 'body-10',
    name: 'Body and paint shop',
    description: 'Ten arms weld, close, paint and check two car bodies.',
    product: CAR,
    count: 2,
    colors: ['orange', 'blue'],
    prefitted: ['trunk'],
    stops: [
      [job.doorRight, job.doorLeft],
      [job.weldRight, job.weldLeft],
      [
        { role: 'Welds the front', tool: 'welder', work: 'weld seam-front' },
        { role: 'Welds the rear', tool: 'welder', work: 'weld seam-rear' },
      ],
      [job.cabinAndHood, job.weldScreen],
      [job.paint, job.inspectPaint],
    ],
  }),
  lineCell({
    id: 'car-10',
    name: 'Car assembly',
    description:
      'The full factory: ten arms build three cars in three colours, from engine to wheels.',
    product: CAR,
    count: 3,
    colors: ['red', 'blue', 'yellow'],
    prefitted: ['trunk'],
    stops: [
      [job.engine, job.seats],
      [job.doorRight, job.doorLeft],
      [job.cabinAndHood, job.weldScreen],
      [job.paint, { ...job.bumpers, work: `wait painted; ${job.bumpers.work}` }],
      [job.wheelsRight, job.wheelsLeft],
    ],
  }),
];

export const sevenToTen: CellLayout[] = [...seven, ...eight, ...nine, ...ten];
