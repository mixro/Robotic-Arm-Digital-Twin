import { cabinetSolid } from './cell';
import { rodOutline, Solid, type Point } from './solid';

/**
 * Parts of the System explorer, in mm. The joint drive runs along x, the gripper points along x,
 * and the controller cabinet opens towards +x.
 */

// ------------------------------------------------------------------ joint drive

/** Ring gear shape: teeth inside (sign -1) or outside (sign 1) of a circle, in the y-z plane. */
function toothed(radius: number, depth: number, teeth: number, steps = 4): Point[] {
  const n = teeth * steps;
  return Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n;
    const k = i % steps;
    const r = radius + (k === 1 || k === 2 ? depth : 0);
    return [r * Math.cos(a), r * Math.sin(a)];
  });
}

const circle = (r: number, n = 64): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (-i * 2 * Math.PI) / n;
    return [r * Math.cos(a), r * Math.sin(a)];
  });

export const motorHousing = () => {
  const s = new Solid();
  s.ring('black', 58, 50, 120, 'x');
  for (let i = 0; i < 10; i++) s.ring('black', 64, 57, 5, 'x', [-49 + i * 11, 0, 0]);
  s.box('black', [44, 36, 20], [-34, 0, 66], 4)
    .cyl('steel', 10, 20, 'x', [-64, 0, 68])
    .box('steel', [34, 1, 16], [20, -64.5, 0], 0);
  return s.ring('cast', 62, 50, 8, 'x', [62, 0, 0]).bolts(6, 56, 3, 'x', [66, 0, 0]);
};

/** Laminated ring with twelve copper windings. */
export const stator = () => {
  const s = new Solid().ring('dark', 49.5, 42, 70, 'x');
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const at = (r: number, x = 0): [number, number, number] => [
      x,
      r * Math.cos(a),
      r * Math.sin(a),
    ];
    s.box('dark', [70, 13, 7], at(36), 0, [a, 0, 0]);
    s.box('copper', [84, 9, 15], at(38), 3.5, [a, 0, 0]);
  }
  return s;
};

export const rotor = () => {
  const s = new Solid()
    .cyl('steel', 7, 214, 'x', [4, 0, 0])
    .cyl('dark', 25, 72, 'x')
    .cyl('steel', 11, 8, 'x', [48, 0, 0])
    .cyl('steel', 11, 8, 'x', [-48, 0, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    s.box(i % 2 ? 'red' : 'blue', [70, 4, 17], [0, 26.5 * Math.cos(a), 26.5 * Math.sin(a)], 1, [
      a,
      0,
      0,
    ]);
  }
  return s;
};

export const ballBearing = () => {
  const s = new Solid()
    .ring('steel', 26, 22, 11, 'x')
    .ring('steel', 16, 11, 11, 'x')
    .ring('brass', 20, 18, 3, 'x');
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * Math.PI) / 9;
    s.ball('steel', 3.6, [0, 19 * Math.cos(a), 19 * Math.sin(a)]);
  }
  return s;
};

/** Glass disc with two tracks of dark lines. */
export const encoderDisc = () => {
  const s = new Solid().cyl('glass', 30, 2, 'x').cyl('steel', 11, 10, 'x');
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30;
    s.box('black', [2.3, 7, 1.3], [0, 25 * Math.cos(a), 25 * Math.sin(a)], 0, [a, 0, 0]);
    if (i % 4 < 2)
      s.box('black', [2.3, 4, 1.9], [0, 17 * Math.cos(a), 17 * Math.sin(a)], 0, [a, 0, 0]);
  }
  return s;
};

export const encoderReader = () =>
  new Solid()
    .box('pcb', [3, 62, 62], [-14, 0, 0], 1)
    .box('black', [10, 14, 18], [-8, 0, 22], 1)
    .box('lampRed', [1, 8, 10], [-2.8, 0, 22], 0)
    .box('black', [3, 12, 12], [-16.5, -14, -12], 0.5)
    .box('black', [3, 8, 16], [-16.5, 12, -8], 0.5)
    .box('white', [8, 20, 7], [-18, 0, -26], 1)
    .cyl('steel', 2, 1, 'x', [-12, 26, 26], { seg: 8 });

export const brake = () =>
  new Solid()
    .ring('red', 44, 12, 9, 'x', [-10, 0, 0])
    .ring('dark', 40, 12, 5, 'x')
    .ring('copper', 34, 20, 9, 'x', [9, 0, 0])
    .ring('cast', 44, 35, 12, 'x', [9, 0, 0]);

/** Oval cam with its thin bearing. The explorer draws the oval; this is a round blank. */
export const waveGenerator = () => {
  const s = new Solid()
    .plate('steel', circle(32).reverse(), 14, 'x', [0, 0, 0], {
      bevel: 1,
      holes: [circle(7.2, 24)],
    })
    .ring('dark', 38, 36, 13, 'x')
    .ring('dark', 33.5, 32, 13, 'x');
  for (let i = 0; i < 22; i++) {
    const a = (i * 2 * Math.PI) / 22;
    s.ball('brass', 2.1, [0, 34.8 * Math.cos(a), 34.8 * Math.sin(a)]);
  }
  for (const k of [-1, 1]) s.cyl('black', 3, 1, 'x', [7.2, 0, k * 20], { seg: 10 });
  return s;
};

/** Thin steel cup with teeth around its open end. */
export const flexspline = () =>
  new Solid()
    .plate('steel', toothed(39.5, 1.7, 60), 14, 'x', [0, 0, 0], { bevel: 0, holes: [circle(38.2)] })
    .ring('steel', 39.5, 38.2, 32, 'x', [22, 0, 0])
    .ring('steel', 39.5, 14, 4, 'x', [39, 0, 0])
    .bolts(8, 20, 2.6, 'x', [41, 0, 0]);

export const circularSpline = () =>
  new Solid()
    .plate('dark', circle(58).reverse(), 15, 'x', [0, 0, 0], {
      bevel: 1,
      holes: [toothed(41.6, 1.7, 61).reverse()],
    })
    .bolts(10, 51, 2.8, 'x', [7.5, 0, 0], { height: 1.5 });

export const outputBearing = () => {
  const s = new Solid().ring('cast', 62, 52, 20, 'x').ring('steel', 48, 30, 20, 'x');
  for (let i = 0; i < 26; i++) {
    const a = (i * 2 * Math.PI) / 26;
    s.cyl('brass', 3, 9, 'x', [0, 50 * Math.cos(a), 50 * Math.sin(a)], { seg: 12 });
  }
  return s;
};

export const outputFlange = () =>
  new Solid()
    .lathe(
      'paint',
      [
        [12, 0],
        [47, 0],
        [47, 10],
        [56, 14],
        [56, 26],
        [12, 26],
        [12, 0],
      ],
      'x',
    )
    .bolts(8, 40, 4, 'x', [26, 0, 0], { height: 4 })
    .box('yellow', [1, 5, 16], [26.4, 0, 20], 0);

// ------------------------------------------------------------------ gripper

export const gripperCover = () =>
  new Solid()
    .plate(
      'black',
      [
        [-48, -50],
        [48, -50],
        [48, 50],
        [-48, 50],
      ],
      56,
      'z',
      [0, 0, 0],
      {
        bevel: 3,
        holes: [
          [
            [-42, -44],
            [-42, 44],
            [50, 44],
            [50, -44],
          ].map(([x, y]): Point => [Math.min(x, 44), y]),
        ],
      },
    )
    .box('lampBlue', [18, 1.5, 4], [-10, 50.4, 14], 0);

export const gripperMotor = () =>
  new Solid()
    .motor(17, -52, 'z', [0, 0, -4])
    .cyl('cast', 19, 8, 'z')
    .cyl('steel', 4, 16, 'z', [0, 0, 11], { seg: 16 });

export const pinion = () =>
  new Solid()
    .plate('brass', toothed(11, 3.4, 16, 4), 12, 'z', [0, 0, 0], {
      bevel: 0,
      holes: [circle(4, 20)],
    })
    .box('dark', [3, 3, 12.5], [6.5, 0, 0], 0);

/** Toothed bar. Teeth face -x; it lies along y. */
export const rack = () => {
  const s = new Solid().box('steel', [9, 62, 11], [5, 0, 0], 0.5);
  for (let i = 0; i < 11; i++) s.box('steel', [4, 2.8, 11], [-1.5, -27 + i * 5.4, 0], 0.4);
  return s;
};

export const linearGuide = () => {
  const s = new Solid().box('steel', [8, 112, 14], [0, 0, 0], 1);
  s.box('dark', [8.4, 112, 2], [0, 0, 3.5], 0).box('dark', [8.4, 112, 2], [0, 0, -3.5], 0);
  for (const y of [-44, -22, 0, 22, 44]) s.cyl('black', 2.6, 1, 'x', [4.1, y, 0], { seg: 10 });
  return s;
};

export const jaw = () =>
  new Solid().box('dark', [18, 30, 34], [0, 17, 0], 2).plate(
    'steel',
    [
      [6, 4],
      [72, 4],
      [72, 10],
      [46, 14],
      [24, 24],
      [6, 30],
    ],
    26,
    'z',
    [0, 0, 0],
    { bevel: 1 },
  );

export const fingerPad = () => {
  const s = new Solid().box('blue', [32, 4, 24], [54, 2, 0], 0.8);
  for (let i = 0; i < 6; i++) s.box('black', [2, 1, 24], [42 + i * 5, 0, 0], 0);
  return s;
};

export const toolFlange = () =>
  new Solid()
    .cyl('dark', 40, 10, 'x')
    .ring('steel', 40.5, 38, 4, 'x')
    .bolts(4, 30, 3.5, 'x', [5, 0, 0], { phase: Math.PI / 4 })
    .cyl('steel', 2.5, 8, 'x', [-7, 0, 30], { seg: 12 });

// ------------------------------------------------------------------ controller cabinet

const CAB_W = 480;
const CAB_H = 620;

export const cabinetShell = () =>
  new Solid()
    .box('white', [6, CAB_W, CAB_H], [-110, 0, 0], 1)
    .box('white', [220, 6, CAB_H], [0, -CAB_W / 2, 0], 1)
    .box('white', [220, 6, CAB_H], [0, CAB_W / 2, 0], 1)
    .box('white', [220, CAB_W, 6], [0, 0, CAB_H / 2], 1)
    .box('cast', [220, CAB_W, 40], [0, 0, -CAB_H / 2 - 16], 3);

export const cabinetDoor = () => {
  const s = new Solid()
    .box('white', [8, CAB_W, CAB_H - 8], [0, CAB_W / 2, 0], 3)
    .box('black', [8, 14, 80], [8, CAB_W - 30, 0], 3)
    .box('yellow', [3, 54, 54], [5, CAB_W - 90, 200], 1)
    .cyl('red', 18, 14, 'x', [13, CAB_W - 90, 200]);
  for (let i = 0; i < 12; i++) s.box('black', [1, 180, 6], [4.4, CAB_W / 2, -230 + i * 14], 0);
  return s;
};

export const mountingPlate = () => {
  const s = new Solid().box('profile', [4, CAB_W - 30, CAB_H - 40], [0, 0, 0], 0.5);
  for (const z of [196, 32, -148])
    for (let i = 0; i < 30; i++) s.box('grey', [26, 4, 26], [15, -218 + i * 15, z], 0);
  for (const z of [196, 32, -148]) s.box('grey', [3, CAB_W - 40, 28], [29, 0, z], 0.5);
  return s;
};

/** One of the six motor amplifiers. */
export const servoDrive = () => {
  const s = new Solid()
    .box('black', [110, 52, 124], [56, 0, 0], 2)
    .box('grey', [3, 46, 118], [112, 0, 0], 1)
    .box('black', [3, 30, 14], [114, 0, 40], 0.5)
    .box('lampGreen', [1.5, 5, 5], [114, -14, 22], 0);
  return s;
};

export const computer = () => {
  const s = new Solid()
    .box('cast', [18, 150, 124], [10, 0, 0], 2)
    .box('pcb', [3, 140, 114], [26, 0, 0], 0.5)
    .box('black', [6, 34, 34], [31, -30, 20], 1)
    .box('black', [4, 12, 30], [30, 12, 30], 0.5)
    .box('black', [4, 12, 30], [30, 28, 30], 0.5)
    .box('white', [10, 16, 22], [33, 56, 34], 1)
    .box('steel', [14, 18, 16], [34, 56, -2], 1)
    .box('steel', [14, 18, 16], [34, 56, -24], 1)
    .box('lampGreen', [2, 4, 4], [28, -60, -44], 0)
    .box('lampAmber', [2, 4, 4], [28, -52, -44], 0);
  for (let i = 0; i < 7; i++) s.box('profile', [16, 2, 32], [41, -43 + i * 4.4, 20], 0);
  for (let i = 0; i < 6; i++) s.cyl('dark', 5, 12, 'x', [33, -50 + i * 14, -28], { seg: 16 });
  return s;
};

export const powerSupply = () => {
  const s = new Solid()
    .box('profile', [100, 92, 124], [52, 0, 0], 2)
    .box('green', [10, 70, 12], [104, 0, -50], 1)
    .box('yellow', [1, 24, 20], [102.5, 26, 10], 0)
    .box('lampGreen', [2, 5, 5], [103, -34, 46], 0);
  for (let i = 0; i < 9; i++) s.box('black', [1, 50, 3], [102.3, -8, 44 - i * 8], 0);
  return s;
};

export const breaker = () =>
  new Solid()
    .box('white', [64, 54, 88], [34, 0, 0], 2)
    .box('black', [14, 34, 20], [68, 0, 4], 2)
    .box('red', [16, 30, 7], [72, 0, 9], 2);

export const safetyController = () => {
  const s = new Solid()
    .box('yellow', [90, 56, 112], [46, 0, 0], 2)
    .box('black', [3, 44, 30], [91, 0, 34], 0.5);
  for (let i = 0; i < 4; i++)
    s.box(i ? 'lampGreen' : 'lampRed', [1.5, 4, 4], [93, -14 + i * 9, 38], 0);
  for (const z of [-46, 50])
    for (let i = 0; i < 6; i++) s.cyl('steel', 2.4, 2, 'x', [92, -20 + i * 8, z], { seg: 8 });
  return s;
};

export const contactor = () =>
  new Solid()
    .box('black', [74, 46, 80], [38, 0, 0], 3)
    .box('grey', [20, 24, 34], [80, 0, 0], 2)
    .box('copper', [4, 36, 8], [70, 0, 34], 0)
    .box('copper', [4, 36, 8], [70, 0, -34], 0);

export const terminals = () => {
  const s = new Solid().box('steel', [4, 400, 24], [2, 0, 0], 0);
  for (let i = 0; i < 44; i++) {
    const y = -194 + i * 9;
    const c = i % 11 === 10 ? 'green' : i % 11 > 6 ? 'blue' : 'grey';
    s.box(c, [34, 8, 44], [20, y, 0], 0.5).cyl('steel', 2, 1, 'x', [37.3, y, 12], { seg: 8 });
  }
  return s;
};

export const fanFrame = () =>
  new Solid()
    .plate(
      'black',
      [
        [-44, -44],
        [44, -44],
        [44, 44],
        [-44, 44],
      ],
      24,
      'z',
      [0, 0, 0],
      { bevel: 1, holes: [circle(40)] },
    )
    .cyl('black', 13, 20, 'z')
    .box('black', [86, 5, 4], [0, 0, -9], 0)
    .box('black', [5, 86, 4], [0, 0, -9], 0);

export const fanBlades = () => {
  const s = new Solid().cyl('dark', 14, 14, 'z');
  for (let i = 0; i < 7; i++) {
    const a = (i * 2 * Math.PI) / 7;
    s.box('dark', [25, 15, 1.6], [25 * Math.cos(a), 25 * Math.sin(a), 0], 0, [0.6, 0, a]);
  }
  return s;
};

/** Hand-held operating panel. Its screen faces +x and it stands upright. */
export const pendant = () => {
  const s = new Solid()
    .box('black', [26, 210, 148], [0, 0, 0], 12)
    .box('lampBlue', [1.5, 126, 92], [13.2, 20, 6], 0)
    .box('yellow', [14, 44, 44], [12, -78, 42], 5)
    .cyl('red', 15, 14, 'x', [24, -78, 42])
    .box('grey', [10, 24, 62], [-14, 88, -8], 4);
  for (let i = 0; i < 6; i++)
    for (const k of [0, 1]) s.box('grey', [3, 12, 8], [14, -88 + k * 16, 8 - i * 13], 1);
  return s;
};

// ------------------------------------------------------------------ sensors and safety

export const stopHousing = () =>
  new Solid().box('yellow', [84, 84, 62], [0, 0, 31], 8).cyl('steel', 22, 4, 'z', [0, 0, 63]);

export const stopButton = () =>
  new Solid().cyl('dark', 9, 26, 'z', [0, 0, 8], { seg: 20 }).lathe(
    'red',
    [
      [0, 20],
      [26, 20],
      [30, 26],
      [30, 34],
      [22, 41],
      [0, 43],
    ],
    'z',
  );

export const stopContacts = () =>
  new Solid()
    .box('black', [42, 40, 26], [0, 0, 0], 2)
    .box('copper', [30, 6, 3], [0, -11, 14], 0)
    .box('copper', [30, 6, 3], [0, 11, 14], 0)
    .cyl('steel', 4, 14, 'z', [0, 0, 18], { seg: 12 });

export const curtainPost = () => {
  const s = new Solid()
    .box('yellow', [34, 30, 420], [0, 0, 226], 4)
    .box('cast', [90, 90, 16], [0, 0, 8], 3);
  s.box('black', [12, 2, 380], [0, 15.4, 226], 0);
  return s;
};

export const gateSwitch = () =>
  new Solid()
    .box('profile', [40, 40, 440], [0, 0, 220], 2)
    .box('cast', [90, 90, 14], [0, 0, 7], 3)
    .box('yellow', [44, 38, 120], [0, 40, 300], 4)
    .box('black', [10, 20, 30], [0, 60, 300], 1)
    .box('lampGreen', [6, 2, 6], [12, 59.4, 340], 0);

export const gateDoor = () =>
  new Solid()
    .box('profile', [30, 30, 400], [0, 15, 232], 2)
    .box('profile', [30, 200, 30], [0, 115, 417], 2)
    .box('profile', [30, 200, 30], [0, 115, 47], 2)
    .box('profile', [30, 30, 400], [0, 215, 232], 2)
    .box('glass', [6, 170, 340], [0, 115, 232], 0)
    .box('steel', [12, 26, 14], [0, -6, 300], 1)
    .box('red', [20, 14, 90], [22, 30, 230], 4);

export const scannerBody = () =>
  new Solid()
    .box('yellow', [90, 104, 70], [0, 0, 35], 8)
    .cyl('black', 42, 26, 'z', [0, 0, 84])
    .box('yellow', [90, 104, 22], [0, 0, 108], 8)
    .box('lampGreen', [2, 10, 6], [45.5, 20, 108], 0);

export const scannerMirror = () =>
  new Solid().cyl('steel', 20, 20, 'z').box('glass', [30, 2, 18], [14, 0, 0], 0);

export const photoEye = () =>
  new Solid()
    .box('blue', [24, 44, 62], [0, 0, 60], 4)
    .cyl('glass', 11, 3, 'x', [13, 0, 66])
    .cyl('red', 7, 2, 'x', [12, 0, 66])
    .box('lampAmber', [8, 6, 4], [0, 10, 92], 0)
    .box('profile', [14, 40, 40], [0, 0, 20], 1)
    .box('cast', [70, 70, 10], [0, 0, 5], 2);

export const reflector = () => {
  const s = new Solid()
    .box('profile', [10, 30, 50], [0, 0, 26], 1)
    .box('cast', [60, 60, 10], [0, 0, 5], 2)
    .box('red', [6, 56, 56], [-2, 0, 66], 3);
  for (let i = -2; i <= 2; i++)
    for (let k = -2; k <= 2; k++) s.box('white', [1, 8, 8], [-5.4, i * 10, 66 + k * 10], 0);
  return s;
};

export const testPart = () => new Solid().box('blue', [46, 46, 46], [0, 0, 23], 3);

// ------------------------------------------------------------------ conveyor

export const CONVEYOR = { length: 760, width: 190, height: 300, roller: 30 };
const { length: CL, width: CW, height: CH, roller: CR } = CONVEYOR;

export const conveyorFrame = () => {
  const s = new Solid();
  for (const k of [-1, 1]) {
    const y = k * (CW / 2 + 14);
    s.box('profile', [CL + 90, 14, 70], [0, y, CH - CR], 2)
      .box('dark', [CL + 90.6, 2, 9], [0, y + k * 6.6, CH - CR + 16], 0)
      .box('dark', [CL + 90.6, 2, 9], [0, y + k * 6.6, CH - CR - 16], 0);
    for (const e of [-1, 1])
      s.box('profile', [36, 30, CH - 80], [e * (CL / 2 - 70), y, (CH - 80) / 2 + 14], 2).cyl(
        'black',
        22,
        14,
        'z',
        [e * (CL / 2 - 70), y, 7],
      );
  }
  for (const e of [-1, 1]) s.box('profile', [24, CW + 20, 24], [e * (CL / 2 - 70), 0, 90], 2);
  return s;
};

export const conveyorBelt = () => {
  const loop = (r: number) => rodOutline([-CL / 2, 0], r, [CL / 2, 0], r + 0.001, 20);
  return new Solid().plate('rubber', loop(CR + 4), CW, 'y', [0, 0, 0], {
    bevel: 0,
    holes: [loop(CR + 0.5).reverse()],
  });
};

export const beltBed = () =>
  new Solid()
    .box('steel', [CL - 90, CW - 8, 6], [0, 0, CR - 4], 1)
    .box('cast', [CL - 120, CW - 30, 16], [0, 0, CR - 16], 1);

export const conveyorRoller = () => {
  const s = new Solid().cyl('steel', CR, CW, 'y').cyl('dark', 9, CW + 66, 'y');
  for (const k of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      s.cyl('black', 4, 1.5, 'y', [18 * Math.cos(a), k * (CW / 2 + 0.6), 18 * Math.sin(a)], {
        seg: 12,
      });
    }
  return s;
};

export const gearMotor = () =>
  new Solid()
    .box('cast', [84, 62, 84], [0, 0, 0], 9)
    .cyl('dark', 34, 8, 'y', [0, 34, 0])
    .bolts(4, 27, 4, 'y', [0, 38, 0], { phase: Math.PI / 4 })
    .motor(33, 120, 'x', [40, 0, 0])
    .box('black', [44, 30, 28], [96, 0, 42], 4);

export const guideRails = () => {
  const s = new Solid();
  for (const k of [-1, 1]) {
    s.box('steel', [CL - 40, 4, 16], [0, k * (CW / 2 - 24), 36], 2);
    for (const x of [-240, 0, 240])
      s.cyl('steel', 4, 48, 'y', [x, k * (CW / 2 - 2), 36], { seg: 12 }).box(
        'black',
        [16, 12, 60],
        [x, k * (CW / 2 + 16), 22],
        2,
      );
  }
  return s;
};

export const beltSensor = () => {
  const s = new Solid();
  for (const k of [-1, 1])
    s.box('dark', [8, 8, 90], [0, k * (CW / 2 + 30), 20], 1)
      .box('blue', [22, 22, 40], [0, k * (CW / 2 + 30), 62], 3)
      .cyl('red', 5, 2, 'y', [0, k * (CW / 2 + 18.6), 66], { seg: 16 });
  return s;
};

export const stopGate = () =>
  new Solid()
    .box('yellow', [14, CW - 60, 44], [0, 0, 22], 3)
    .cyl('steel', 7, 70, 'z', [0, 0, -30], { seg: 20 })
    .box('cast', [44, 60, 60], [0, 0, -90], 4);

/** The cabinet of the work cell with its door turned to +x. */
export const cellCabinet = () => cabinetSolid();
