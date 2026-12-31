import { ACTIVITIES } from '../activities';
import type { CellLayout } from '../../types/workcell';
import { conveyorLineLayout, sortingLayout } from './line-cells';
import { pickPlaceCell } from './pick-place-cell';

/** Single robot with two stands: the Milestone 4 pick-and-place cell. */
export const singleRobotLayout: CellLayout = {
  id: 'single',
  name: 'Pick and place',
  description: 'One robot moves a cube between two stands.',
  workcell: pickPlaceCell,
  robots: [{ id: 'A', name: 'Robot A', position: [0, 0], yawDeg: 0 }],
  sharedStations: [],
  job: 'pick-place',
};

/**
 * Two robots facing each other 1100 mm apart. Robot A feeds a cube from Stand A to the shared
 * handover table in the middle; Robot B takes it from there to Stand B. Each stand is 400 mm
 * in front of and 260 mm to the right of its robot, the same as in the single-robot cell.
 */
export const handoverLayout: CellLayout = {
  id: 'handover',
  name: 'Handover',
  description: 'Robot A passes a cube to Robot B through a shared handover table.',
  workcell: {
    id: 'handover',
    name: 'Two-robot handover cell',
    stations: [
      { id: 'stand-a', name: 'Stand A', center: [400, -260], size: [170, 170, 120] },
      { id: 'handover', name: 'Handover table', center: [550, 0], size: [170, 170, 120] },
      { id: 'stand-b', name: 'Stand B', center: [700, 260], size: [170, 170, 120] },
    ],
    objects: [
      {
        id: 'cube',
        name: 'Cube',
        sizeMm: 40,
        massKg: 0.2,
        color: 0x3aa0ff,
        startStation: 'stand-a',
      },
    ],
    approachHeightMm: 120,
    graspToleranceMm: 15,
  },
  robots: [
    { id: 'A', name: 'Robot A', position: [0, 0], yawDeg: 0 },
    { id: 'B', name: 'Robot B', position: [1100, 0], yawDeg: 180 },
  ],
  sharedStations: ['handover'],
  job: 'handover',
};

/** Every cell, in the order of the top-bar menu (by number of arms). */
export const CELL_LAYOUTS: CellLayout[] = [
  singleRobotLayout,
  sortingLayout,
  handoverLayout,
  conveyorLineLayout,
  ...ACTIVITIES,
].sort((a, b) => a.robots.length - b.robots.length);
