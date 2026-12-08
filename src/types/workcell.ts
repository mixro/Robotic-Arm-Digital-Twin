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

/** Where a robot's base stands in the cell. Yaw is limited to quarter turns. */
export interface RobotPlacement {
  id: string;
  name: string;
  /** Base origin on the floor, world mm. */
  position: [number, number];
  yawDeg: 0 | 90 | 180 | 270;
}

/** A complete cell: stations and parts, the robots in it, and the job it runs. */
export interface CellLayout {
  id: string;
  name: string;
  description: string;
  workcell: WorkcellDefinition;
  robots: RobotPlacement[];
  /** Stations more than one robot works at; entering them needs the zone interlock. */
  sharedStations: string[];
  job: 'pick-place' | 'handover';
}
