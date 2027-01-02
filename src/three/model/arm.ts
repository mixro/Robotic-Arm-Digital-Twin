import type { PartId, Vec3 } from '../../types/robot';
import type { ToolKind } from '../../types/workcell';
import { rodOutline, Solid, type Point } from './solid';

/**
 * Shapes of the illustrative arm, each in the frame of the joint that carries it (mm). The
 * pivots come from the robot definition: J2 at (25, 0, 400), J3 335 up the arm, J4 25 above J3,
 * J5 365 along the forearm, J6 80 further.
 */
function base(): Solid {
  const s = new Solid()
    .box('cast', [300, 300, 22], [0, 0, 11], 7)
    .lathe(
      'paint',
      [
        [132, 22],
        [132, 34],
        [116, 50],
        [106, 84],
        [104, 124],
        [0, 124],
      ],
      'z',
    )
    .cyl('black', 99, 10, 'z', [0, 0, 128])
    // Connector panel at the back: motor power and encoder signals come in here.
    .box('cast', [64, 104, 74], [-116, 0, 62], 7)
    .box('steel', [3, 92, 58], [-148, 0, 64], 1);
  for (const y of [-24, 24])
    s.ring('dark', 15, 10, 12, 'x', [-154, y, 68])
      .cyl('black', 11, 34, 'x', [-166, y, 68])
      .tube(
        'rubber',
        [
          [-180, y, 68],
          [-212, y, 60],
          [-236, y * 1.1, 26],
          [-280, y * 1.2, 9],
          [-340, y * 1.2, 8],
        ],
        8,
      );
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      s.cyl('steel', 15, 3, 'z', [x * 126, y * 126, 23.5]).cyl(
        'dark',
        10,
        11,
        'z',
        [x * 126, y * 126, 30],
        { seg: 6 },
      );
  // Stiffening ribs of the casting.
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    if (Math.abs(Math.cos(a) + 1) < 0.2) continue;
    s.box('paint', [30, 9, 62], [112 * Math.cos(a), 112 * Math.sin(a), 52], 2, [0, 0, a]);
  }
  return s;
}

function carousel(): Solid {
  const cheek: Point[] = [
    [-58, 205],
    [96, 205],
    [100, 300],
    ...rodOutline([25, 400], 62, [25, 330], 75).filter(([, z]) => z > 345),
    [-66, 300],
  ];
  const s = new Solid()
    .lathe(
      'paint',
      [
        [0, 133],
        [102, 133],
        [102, 158],
        [95, 166],
        [95, 186],
        [88, 196],
        [0, 196],
      ],
      'z',
    )
    .bolts(12, 90, 4.5, 'z', [0, 0, 194])
    .box('paint', [168, 148, 124], [18, 0, 254], 18);
  for (const y of [-1, 1]) {
    s.plate('paint', cheek, 22, 'y', [0, y * 66, 0], { bevel: 5 });
    s.cyl('cast', 47, 8, 'y', [25, y * 80, 400]).bolts(8, 39, 4, 'y', [25, y * 84, 400], {
      height: y * 4,
    });
  }
  // J2 motor on the side, J1 motor behind the column.
  s.cyl('cast', 44, 14, 'y', [25, -90, 400]).motor(38, -74, 'y', [25, -96, 400]);
  s.box('cast', [64, 84, 16], [-84, 0, 214], 5).motor(33, 112, 'z', [-90, 0, 220]);
  // Junction box for the cables that run up the arm.
  s.box('cast', [40, 30, 52], [-62, 78, 262], 4).cyl('black', 10, 20, 'z', [-62, 80, 296]);
  return s;
}

function upperArm(): Solid {
  const outline = rodOutline([0, 0], 62, [0, 335], 50, 24);
  const pocket = rodOutline([0, 92], 31, [0, 258], 25, 12).reverse();
  const s = new Solid().plate('paint', outline, 52, 'y', [0, 0, 0], { bevel: 1 });
  for (const y of [-1, 1]) {
    s.plate('paint', outline, 13, 'y', [0, y * 32, 0], { bevel: 4, holes: [pocket] });
    s.cyl('steel', 50, 14, 'y', [0, y * 45, 0]);
    s.cyl('dark', 30, 6, 'y', [0, y * 41, 335]);
    for (const z of [108, 242]) s.cyl('dark', 4, 3, 'y', [0, y * 27, z], { seg: 8 });
  }
  // Cable clips on the back edge.
  for (const z of [96, 236]) s.box('black', [14, 34, 16], [-58 + (z > 200 ? 6 : 0), 0, z], 3);
  s.tube(
    'rubber',
    [
      [-66, 0, 90],
      [-66, 0, 160],
      [-60, 0, 242],
    ],
    8,
  );
  return s;
}

function elbow(): Solid {
  const cheek: Point[] = [
    [-112, -14],
    [-52, -30],
    ...rodOutline([0, 0], 55, [1, 0.01], 55).filter(([x, z]) => z < -22 && Math.abs(x) < 52),
    [62, -22],
    [80, -18],
    [80, 72],
    [60, 84],
    [-100, 84],
    [-116, 70],
  ];
  const s = new Solid()
    .box('paint', [188, 96, 34], [-20, 0, 71], 12)
    .box('paint', [62, 104, 96], [-86, 0, 34], 12)
    .lathe(
      'paint',
      [
        [0, 54],
        [50, 54],
        [56, 60],
        [56, 84],
        [50, 90],
        [0, 90],
      ],
      'x',
      [0, 0, 25],
    );
  for (const y of [-1, 1]) {
    s.plate('paint', cheek, 18, 'y', [0, y * 50, 0], { bevel: 5 });
    s.cyl('cast', 38, 8, 'y', [0, y * 62, 0]).bolts(8, 31, 3.6, 'y', [0, y * 66, 0], {
      height: y * 3.5,
    });
  }
  // The three wrist motors sit behind the elbow and balance the forearm.
  s.box('cast', [12, 100, 88], [-120, 0, 34], 4);
  for (const [y, z] of [
    [-26, 54],
    [26, 54],
    [0, 12],
  ])
    s.motor(21, -44, 'x', [-124, y, z]);
  s.cyl('black', 10, 14, 'x', [46, 0, 94], { seg: 20 }).box('black', [26, 34, 12], [40, 0, 90], 3);
  return s;
}

function forearm(): Solid {
  const fork = rodOutline([365, 0], 33, [300, 0], 40, 18);
  const s = new Solid()
    .cyl('black', 47, 8, 'x', [93, 0, 0])
    .lathe(
      'paint',
      [
        [0, 97],
        [50, 97],
        [50, 112],
        [45, 120],
        [41, 180],
        [36, 262],
        [38, 276],
        [0, 276],
      ],
      'x',
    )
    .bolts(8, 45, 3, 'x', [111, 0, 0], { height: 4 })
    .box('paint', [34, 92, 78], [286, 0, 0], 12);
  for (const y of [-1, 1]) {
    s.plate('paint', fork, 13, 'y', [0, y * 38.5, 0], { bevel: 3.5 });
    s.cyl('cast', 23, 5, 'y', [365, y * 46, 0]).bolts(6, 18, 2.6, 'y', [365, y * 48.5, 0], {
      height: y * 2.5,
    });
  }
  // Clamp that carries the tool cable.
  s.box('black', [22, 26, 20], [225, 0, 46], 4);
  return s;
}

function wrist(): Solid {
  return new Solid()
    .cyl('paint', 30, 62, 'y')
    .lathe(
      'paint',
      [
        [0, 0],
        [27, 0],
        [30, 26],
        [30, 56],
        [26, 64],
        [0, 64],
      ],
      'x',
    )
    .lathe(
      'cast',
      [
        [0, 64],
        [28, 64],
        [28, 78],
        [0, 78],
      ],
      'x',
    )
    .box('black', [16, 16, 10], [46, 0, 33], 3);
}

function flange(): Solid {
  return new Solid()
    .lathe(
      'steel',
      [
        [0, 0],
        [31, 0],
        [31, 9],
        [30, 10],
        [16, 10],
        [16, 12],
        [0, 12],
      ],
      'x',
    )
    .bolts(7, 24, 2.6, 'x', [10, 0, 0], { height: 2, phase: Math.PI / 8 })
    .cyl('black', 2.5, 1, 'x', [10.2, 24, 0], { seg: 10 });
}

/** Gripper body; the fingers are separate because they move. */
function gripperBody(): Solid {
  const s = new Solid()
    .cyl('dark', 31, 8, 'x', [16, 0, 0])
    .box('black', [50, 92, 50], [45, 0, 0], 7)
    .box('dark', [10, 96, 40], [74, 0, 0], 2)
    // Guide rail the finger carriers slide on.
    .box('steel', [7, 92, 11], [81, 0, 0], 1)
    .box('lampBlue', [12, 2, 3], [40, 46.5, 12], 0.5)
    .box('steel', [30, 1.5, 16], [46, 46.2, -8], 0.5)
    .cyl('black', 7, 14, 'z', [38, 0, 30], { seg: 20 })
    .tube(
      'rubber',
      [
        [38, 0, 36],
        [26, 2, 48],
        [0, 2, 50],
        [-18, 0, 42],
      ],
      4.5,
    );
  for (const y of [-1, 1]) s.bolts(4, 20, 2.4, 'y', [45, y * 46, 0], { height: y * 2 });
  return s;
}

/** One finger. Its gripping face is at y = 0 and the finger lies on the +y side. */
export function finger(): Solid {
  return new Solid()
    .box('dark', [12, 24, 30], [85, 12, 0], 2)
    .plate(
      'steel',
      [
        [88, 3],
        [140, 3],
        [140, 8],
        [120, 11],
        [102, 18],
        [88, 20],
      ],
      24,
      'z',
      [0, 0, 0],
      { bevel: 1 },
    )
    .box('rubber', [24, 3, 22], [127, 1.5, 0], 0.5)
    .bolts(2, 8, 2.4, 'x', [91, 12, 0], { height: 2, phase: Math.PI / 2 });
}

const LINKS: Record<PartId, () => Solid> = {
  base,
  j1: carousel,
  j2: upperArm,
  j3: elbow,
  j4: forearm,
  j5: wrist,
  j6: flange,
  gripper: gripperBody,
};

export const linkSolid = (id: PartId): Solid => LINKS[id]();

/** Tools that end at the tool centre point, 130 mm out of the flange. */
export function toolSolid(tool: ToolKind): Solid {
  const s = new Solid().cyl('dark', 31, 8, 'x', [16, 0, 0]);
  switch (tool) {
    case 'vacuum':
      return s
        .cyl('black', 20, 34, 'x', [37, 0, 0])
        .box('black', [28, 24, 20], [38, 0, 26], 3)
        .cyl('brass', 5, 12, 'z', [32, 0, 40], { seg: 12 })
        .tube(
          'blue',
          [
            [32, 0, 44],
            [24, 0, 56],
            [0, 0, 54],
            [-18, 0, 42],
          ],
          3.5,
        )
        .cyl('steel', 9, 42, 'x', [75, 0, 0])
        .cyl('brass', 12, 8, 'x', [98, 0, 0], { seg: 6 })
        .lathe(
          'blue',
          [
            [0, 102],
            [12, 102],
            [18, 108],
            [13, 113],
            [20, 118],
            [15, 122],
            [28, 130],
            [25, 130],
            [0, 124],
          ],
          'x',
        );
    case 'welder':
      return s
        .box('black', [34, 30, 46], [37, 0, 0], 6)
        .cyl('rubber', 13, 26, 'x', [65, 0, 0])
        .lathe(
          'copper',
          [
            [0, 78],
            [13, 78],
            [13, 104],
            [10, 116],
            [8, 116],
            [0, 112],
          ],
          'x',
        )
        .cyl('brass', 3.5, 14, 'x', [117, 0, 0], { seg: 12 })
        .cyl('copper', 1, 12, 'x', [124, 0, 0], { seg: 8 })
        .tube(
          'rubber',
          [
            [34, 0, 22],
            [26, 0, 48],
            [0, 0, 56],
            [-18, 0, 42],
          ],
          8,
        );
    case 'sprayer':
      return s
        .box('steel', [46, 30, 30], [43, 0, 0], 5)
        .cyl('dark', 14, 20, 'x', [76, 0, 0])
        .lathe(
          'brass',
          [
            [0, 86],
            [16, 86],
            [16, 92],
            [9, 100],
            [4, 106],
            [0, 106],
          ],
          'x',
        )
        .box('brass', [12, 7, 7], [103, 14, 0], 1)
        .box('brass', [12, 7, 7], [103, -14, 0], 1)
        .cyl('white', 19, 40, 'z', [42, 0, 38])
        .cyl('black', 20, 6, 'z', [42, 0, 60])
        .tube(
          'blue',
          [
            [24, 0, 12],
            [14, 0, 40],
            [-4, 0, 48],
            [-18, 0, 42],
          ],
          4,
        );
    case 'screwdriver':
      return s
        .cyl('yellow', 24, 40, 'x', [40, 0, 0])
        .cyl('black', 25, 8, 'x', [46, 0, 0])
        .lathe(
          'dark',
          [
            [0, 60],
            [19, 60],
            [14, 84],
            [10, 98],
            [0, 98],
          ],
          'x',
        )
        .cyl('steel', 4.5, 30, 'x', [112, 0, 0], { seg: 6 })
        .cyl('steel', 2.6, 6, 'x', [127, 0, 0], { seg: 6 })
        .tube(
          'rubber',
          [
            [30, 0, 22],
            [22, 0, 46],
            [0, 0, 52],
            [-18, 0, 42],
          ],
          5,
        );
    case 'camera':
      return s
        .box('black', [46, 44, 44], [43, 0, 0], 4)
        .cyl('dark', 17, 24, 'x', [76, 0, 0])
        .cyl('glass', 14, 2, 'x', [89, 0, 0])
        .ring('black', 34, 20, 8, 'x', [84, 0, 0])
        .ring('lampWhite', 32, 22, 2, 'x', [88.5, 0, 0])
        .tube(
          'rubber',
          [
            [30, 0, 20],
            [22, 0, 46],
            [0, 0, 52],
            [-18, 0, 42],
          ],
          4,
        );
    default:
      return new Solid();
  }
}

/** Where each joint's drive sits, in the frame of the joint it turns. */
export const DRIVES: { at: Vec3; axis: 'x' | 'y' | 'z'; r: number; length: number }[] = [
  { at: [0, 0, 92], axis: 'z', r: 66, length: 96 },
  { at: [0, 0, 0], axis: 'y', r: 46, length: 104 },
  { at: [0, 0, 0], axis: 'y', r: 38, length: 92 },
  { at: [72, 0, 0], axis: 'x', r: 36, length: 50 },
  { at: [0, 0, 0], axis: 'y', r: 23, length: 62 },
  { at: [-40, 0, 0], axis: 'x', r: 22, length: 42 },
];

/** Fixed half of a joint drive: the ring of copper coils and the toothed outer ring. */
export function driveStator(r: number, length: number): Solid {
  const s = new Solid().ring('dark', r, r * 0.9, length, 'y');
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    s.box(
      'copper',
      [r * 0.26, length * 0.34, r * 0.3],
      [r * 0.74 * Math.cos(a), length * 0.24, -r * 0.74 * Math.sin(a)],
      r * 0.07,
      [0, a, 0],
    );
  }
  return s;
}

/** Turning half: shaft, magnets, the gear that drives the joint and the encoder disc. */
export function driveRotor(r: number, length: number): Solid {
  const s = new Solid()
    .cyl('steel', r * 0.16, length * 1.04, 'y')
    .cyl('dark', r * 0.52, length * 0.34, 'y', [0, length * 0.24, 0])
    .cyl('brass', r * 0.44, 2, 'y', [0, length * 0.49, 0])
    .cyl('steel', r * 0.62, length * 0.26, 'y', [0, -length * 0.22, 0]);
  const teeth = 20;
  for (let i = 0; i < teeth; i++) {
    const a = (i * 2 * Math.PI) / teeth;
    s.box(
      'steel',
      [r * 0.12, length * 0.26, r * 0.1],
      [r * 0.67 * Math.cos(a), -length * 0.22, -r * 0.67 * Math.sin(a)],
      0,
      [0, a, 0],
    );
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    s.box(
      i % 2 ? 'red' : 'blue',
      [r * 0.06, length * 0.32, r * 0.3],
      [r * 0.53 * Math.cos(a), length * 0.24, -r * 0.53 * Math.sin(a)],
      0,
      [0, a, 0],
    );
  }
  return s;
}
