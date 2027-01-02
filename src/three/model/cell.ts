import type { Vec3 } from '../../types/robot';
import { Solid } from './solid';

/**
 * Stations and hall equipment, in mm with the origin on the floor at the station's centre.
 * Every station keeps the top height of its definition, where the simulation rests the parts.
 */

/** Aluminium profile legs with levelling feet under the four corners. */
function legs(s: Solid, w: number, d: number, h: number, size = 20): Solid {
  const x = w / 2 - size / 2 - 2;
  const y = d / 2 - size / 2 - 2;
  for (const i of [-1, 1])
    for (const k of [-1, 1]) {
      s.box('profile', [size, size, h - 12], [i * x, k * y, 12 + (h - 12) / 2], 1.5)
        .box('dark', [3, size + 0.6, h - 16], [i * x, k * y, 12 + (h - 12) / 2], 0)
        .cyl('black', size * 0.55, 6, 'z', [i * x, k * y, 3], { seg: 16 })
        .cyl('steel', 4, 10, 'z', [i * x, k * y, 9], { seg: 8 });
    }
  return s;
}

/** Work stand: profile frame, side panels and a machined top plate with threaded holes. */
export function standSolid(w: number, d: number, h: number): Solid {
  const s = legs(new Solid(), w, d, h - 14)
    .box('cast', [w - 30, d - 30, h - 48], [0, 0, 16 + (h - 48) / 2], 2)
    .box('profile', [w - 8, d - 8, 12], [0, 0, h - 20], 1)
    .box('dark', [w, d, 14], [0, 0, h - 7], 2);
  for (let x = -w / 2 + 20; x < w / 2; x += 30)
    for (let y = -d / 2 + 20; y < d / 2; y += 30)
      if (Math.hypot(x, y) > 36) s.cyl('black', 2.6, 0.5, 'z', [x, y, h + 0.1], { seg: 8 });
  return s;
}

export function rackSolid(w: number, d: number, h: number): Solid {
  return legs(new Solid(), w, d, h - 8, 16)
    .box('grey', [w, d, 8], [0, 0, h - 4], 1.5)
    .box('profile', [w - 6, 12, 12], [0, d / 2 - 9, h * 0.34], 1)
    .box('profile', [w - 6, 12, 12], [0, -d / 2 + 9, h * 0.34], 1)
    .box('cast', [w - 14, d - 14, 4], [0, 0, h * 0.34 + 8], 0.5);
}

export function palletSolid(w: number, d: number, h: number): Solid {
  const deck = 12;
  const s = new Solid().box('cast', [w - 12, d - 12, h - 58], [0, 0, (h - 58) / 2], 3);
  for (const i of [-1, 0, 1]) {
    for (const k of [-1, 0, 1])
      s.box('wood', [30, 24, 26], [(k * (w - 30)) / 2, (i * (d - 24)) / 2, h - deck - 13], 1);
    s.box('wood', [w, 24, 8], [0, (i * (d - 24)) / 2, h - deck - 30], 1);
    s.box('wood', [w, 24, 8], [0, (i * (d - 24)) / 2, h - deck - 4], 1);
  }
  const boards = Math.max(5, Math.round(w / 34));
  for (let i = 0; i < boards; i++) {
    const x = -w / 2 + (w / boards) * (i + 0.5);
    s.box('wood', [w / boards - 5, d, deck], [x, 0, h - deck / 2], 1);
    for (const k of [-1, 1])
      s.cyl('dark', 1.8, 0.5, 'z', [x, k * (d / 2 - 12), h + 0.1], { seg: 8 });
  }
  return s;
}

export function binSolid(w: number, d: number, h: number): Solid {
  const wall = 5;
  const rim = 46;
  const s = new Solid().box('cast', [w - 20, d - 20, h - 8], [0, 0, (h - 8) / 2], 3);
  s.box('black', [w - 8, d - 8, 8], [0, 0, h - 4], 1);
  for (const k of [-1, 1]) {
    s.box('red', [w, wall, rim + 10], [0, (k * (d - wall)) / 2, h - 10 + (rim + 10) / 2], 1);
    s.box('red', [wall, d, rim + 10], [(k * (w - wall)) / 2, 0, h - 10 + (rim + 10) / 2], 1);
    s.box('red', [w + 8, 10, 6], [0, (k * (d + 2)) / 2, h + rim - 3], 2);
    s.box('red', [10, d + 8, 6], [(k * (w + 2)) / 2, 0, h + rim - 3], 2);
  }
  return s;
}

/** Belt conveyor along X, without the rollers and the belt marks, which move. */
export function conveyorSolid(length: number, width: number, h: number): Solid {
  const s = new Solid()
    .box('rubber', [length - 8, width - 18, 3], [0, 0, h - 1.5], 1)
    .box('rubber', [length - 8, width - 18, 3], [0, 0, h - 29], 1)
    .box('cast', [length - 50, width - 20, 18], [0, 0, h - 15], 1);
  for (const k of [-1, 1]) {
    const y = k * (width / 2 - 4);
    s.box('profile', [length + 20, 8, 42], [0, y, h - 20], 1.5)
      .box('dark', [length + 20.5, 2, 6], [0, y + k * 3.6, h - 12], 0)
      .box('dark', [length + 20.5, 2, 6], [0, y + k * 3.6, h - 28], 0);
    // Guide rail that keeps the parts in line.
    s.box('steel', [length - 60, 2.5, 5], [0, k * (width / 2 + 1), h + 16], 1);
    for (let x = -length / 2 + 60; x <= length / 2 - 60; x += 170)
      s.box('dark', [6, 3, 26], [x, k * (width / 2 + 2), h + 6], 0.5);
  }
  const count = Math.max(2, Math.round(length / 450) + 1);
  for (let i = 0; i < count; i++) {
    const x = -length / 2 + 40 + ((length - 80) * i) / (count - 1);
    for (const k of [-1, 1])
      s.box('profile', [20, 20, h - 48], [x, k * (width / 2 - 12), 8 + (h - 48) / 2], 1.5).cyl(
        'black',
        12,
        8,
        'z',
        [x, k * (width / 2 - 12), 4],
        { seg: 16 },
      );
    s.box('profile', [12, width - 40, 12], [x, 0, h * 0.3], 1);
  }
  // Geared motor at the drive end, on the side.
  s.box('cast', [38, 30, 38], [length / 2, -width / 2 - 17, h - 15], 5).motor(16, -58, 'y', [
    length / 2,
    -width / 2 - 32,
    h - 15,
  ]);
  return s;
}

export const rollerSolid = (width: number): Solid => {
  const s = new Solid().cyl('steel', 13, width - 18, 'y');
  for (const k of [-1, 1]) {
    s.cyl('dark', 5, 14, 'y', [0, k * (width / 2 - 3), 0], { seg: 6 });
    s.cyl('dark', 2.4, 1, 'y', [7, k * (width / 2 - 8.8), 0], { seg: 8 });
  }
  return s;
};

/** Light barrier across a belt end: two posts, one with a lens. */
export function sensorSolid(width: number, h: number): Solid {
  const s = new Solid();
  for (const k of [-1, 1])
    s.box('dark', [4, 12, 56], [0, k * (width / 2 + 9), h + 6], 0.5).box(
      'yellow',
      [14, 12, 20],
      [0, k * (width / 2 + 9), h + 24],
      2,
    );
  return s.cyl('red', 3.5, 2, 'y', [0, -width / 2 - 2, h + 24], { seg: 14 });
}

/** Line for products on skids: steel base, two rails and cross beams, along X. */
export function trackSolid(w: number, d: number, h: number): Solid {
  const s = new Solid().box('cast', [w, d - 30, 20], [0, 0, h - 22], 2);
  for (const y of [-38, 38])
    s.box('steel', [w, 18, 5], [0, y, h - 2.5], 1)
      .box('dark', [w, 8, 8], [0, y, h - 9], 0)
      .box('rubber', [w - 20, 6, 4], [0, y * 0.45, h - 11], 0.5);
  const n = Math.max(2, Math.round(w / 400) + 1);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 40 + ((w - 80) * i) / (n - 1);
    s.box('profile', [30, d - 54, h - 44], [x, 0, 12 + (h - 44) / 2], 2);
    for (const k of [-1, 1]) s.cyl('black', 14, 12, 'z', [x, k * (d / 2 - 46), 6], { seg: 16 });
  }
  for (const e of [-1, 1])
    s.box('yellow', [10, d - 24, 34], [e * (w / 2 + 2), 0, h - 20], 2).box(
      'rubber',
      [14, 30, 22],
      [e * (w / 2 - 8), 0, h + 4],
      3,
    );
  s.box('cast', [60, 40, 44], [-w / 2 + 120, -d / 2 + 2, h - 34], 4).motor(20, -70, 'y', [
    -w / 2 + 120,
    -d / 2 - 18,
    h - 34,
  ]);
  return s;
}

/** Milling machine: cast bed, chuck table and a column for the spindle head on the +x side. */
export function machineSolid(w: number, d: number, h: number): Solid {
  const s = new Solid()
    .box('white', [w, d, h - 16], [0, 0, (h - 16) / 2 + 4], 5)
    .box('cast', [w + 6, d + 6, 10], [0, 0, 5], 2)
    .box('dark', [w - 8, d - 8, 12], [0, 0, h - 8], 2)
    .box('blue', [w - 30, 1.5, 20], [0, -d / 2 - 0.4, h * 0.55], 0);
  for (const y of [-54, -18, 18, 54]) s.box('black', [w - 20, 5, 0.6], [0, y, h - 1.8], 0);
  s.box('white', [56, 96, h + 210], [w / 2 + 32, 0, (h + 210) / 2], 7)
    .box('cast', [60, 100, 14], [w / 2 + 32, 0, 7], 2)
    .box('blue', [57, 97, 18], [w / 2 + 32, 0, h + 176], 7);
  for (const k of [-1, 1]) s.box('steel', [6, 10, 150], [w / 2 + 3, k * 34, h + 110], 1);
  return s;
}

/** Chuck that carries the part; it turns while the machine works. Top face at z = 0. */
export function chuckSolid(): Solid {
  const s = new Solid().cyl('steel', 50, 9, 'z', [0, 0, -4.3]);
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3;
    s.box('dark', [18, 12, 1], [39 * Math.cos(a), 39 * Math.sin(a), 0.3], 0, [0, 0, a]);
  }
  return s;
}

/** Spindle head with its cutter; z = 0 is the cutter tip. Slides on the column. */
export function spindleSolid(): Solid {
  return new Solid()
    .box('white', [86, 62, 64], [26, 0, 76], 7)
    .box('dark', [24, 76, 50], [70, 0, 76], 3)
    .cyl('steel', 20, 18, 'z', [0, 0, 36])
    .lathe(
      'dark',
      [
        [0, 16],
        [9, 16],
        [13, 28],
        [0, 28],
      ],
      'z',
    )
    .motor(20, 46, 'z', [20, 0, 108]);
}

export const cutterSolid = (): Solid =>
  new Solid()
    .cyl('steel', 4, 18, 'z', [0, 0, 9], { seg: 8 })
    .box('brass', [11, 2.5, 6], [0, 0, 3], 0)
    .box('brass', [2.5, 11, 6], [0, 0, 3], 0);

/** Size of the controller cabinet. */
export const CABINET: Vec3 = [250, 330, 330];

/** Robot controller cabinet; the door with its switches faces -x. */
export function cabinetSolid(): Solid {
  const [w, d, h] = CABINET;
  const s = new Solid()
    .box('cast', [w - 10, d - 10, 36], [0, 0, 24], 3)
    .box('white', [w, d, h - 40], [0, 0, 40 + (h - 40) / 2], 6)
    .box('grey', [4, d - 24, h - 64], [-w / 2 - 1, 0, 40 + (h - 40) / 2], 2)
    .cyl('red', 13, 8, 'x', [-w / 2 - 7, -d / 2 + 50, h - 60])
    .box('yellow', [3, 40, 40], [-w / 2 - 3, -d / 2 + 50, h - 60], 1)
    .box('black', [3, 84, 52], [-w / 2 - 3, 34, h - 66], 2)
    .box('lampBlue', [1, 74, 42], [-w / 2 - 4.6, 34, h - 66], 0)
    .box('black', [8, 10, 54], [-w / 2 - 6, d / 2 - 34, h * 0.5], 2);
  for (let i = 0; i < 9; i++) s.box('black', [2, 130, 4], [-w / 2 - 3, 0, 92 + i * 11], 0);
  // Air grilles on the sides and the back.
  for (const k of [-1, 1])
    for (let i = 0; i < 7; i++)
      s.box('black', [120, 2, 5], [20, k * (d / 2 + 0.4), h - 110 + i * 11], 0);
  for (let i = 0; i < 7; i++) s.box('black', [2, 150, 5], [w / 2 + 0.4, 0, h - 110 + i * 11], 0);
  for (const i of [-1, 1])
    for (const k of [-1, 1])
      s.cyl('black', 14, 14, 'y', [i * (w / 2 - 30), k * (d / 2 - 40), 10], { seg: 16 });
  return s;
}

/** Pole of a stack light; the three lamps are separate because they switch. */
export const lightPoleSolid = (): Solid =>
  new Solid()
    .cyl('steel', 5, 60, 'z', [0, 0, 30], { seg: 14 })
    .cyl('black', 15, 8, 'z', [0, 0, 62])
    .cyl('black', 15, 5, 'z', [0, 0, 142]);

/** Fence post with a foot, and its top rail length along x. */
export const postSolid = (h: number): Solid =>
  new Solid()
    .box('yellow', [36, 36, h], [0, 0, h / 2], 3)
    .box('yellow', [90, 90, 8], [0, 0, 4], 2)
    .bolts(4, 50, 6, 'z', [0, 0, 8], { phase: Math.PI / 4 });
