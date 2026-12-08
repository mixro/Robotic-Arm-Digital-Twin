/**
 * Static description of a workcell: fixed stations (stands, tables) and the parts the robot
 * handles. Robot frame: mm, Z up, X forward, origin at the robot base on the floor.
 */
export interface StationDefinition {
  id: string;
  name: string;
  /** Centre of the footprint on the floor. */
  center: [number, number];
  /** Width (x), depth (y) and height (z) in mm. The top surface is at z = height. */
  size: [number, number, number];
}

export interface WorkObjectDefinition {
  id: string;
  name: string;
  /** Edge length of the cube in mm. */
  sizeMm: number;
  massKg: number;
  color: number;
  /** Station the part starts on (and returns to on a workcell reset). */
  startStation: string;
}

export interface WorkcellDefinition {
  id: string;
  name: string;
  stations: StationDefinition[];
  objects: WorkObjectDefinition[];
  /** Height above the part from which the gripper approaches and lifts, in mm. */
  approachHeightMm: number;
  /** How close the TCP must be to a part's centre for the closing gripper to grasp it. */
  graspToleranceMm: number;
}
