import type { WorkcellDefinition } from '../../types/workcell';

/**
 * Pick-and-place cell: two stands either side of the robot and one 40 mm cube. The parts are
 * illustrative and sized for the arm's reach (tool pointing down, grasp at the cube centre).
 */
export const pickPlaceCell: WorkcellDefinition = {
  id: 'pick-place',
  name: 'Pick-and-place cell',
  stations: [
    { id: 'stand-a', name: 'Stand A', center: [400, -260], size: [170, 170, 120] },
    { id: 'stand-b', name: 'Stand B', center: [400, 260], size: [170, 170, 120] },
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
};
