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
  /** How it is drawn and used (default stand). */
  kind?: 'stand' | 'table' | 'pallet' | 'bin' | 'conveyor' | 'rack' | 'machine' | 'stop';
  /** Pallet or bin: where parts are put down, row by row, then layer by layer. */
  slots?: { cols: number; rows: number; pitchMm: number; layers: number };
}

/** A straight belt conveyor along X or Y. Parts ride on top and stop at its end. */
export interface ConveyorDefinition {
  id: string;
  name: string;
  /** Start and end of the belt centre line on the floor, world mm (axis-aligned). */
  from: [number, number];
  to: [number, number];
  widthMm: number;
  /** Height of the belt surface. */
  heightMm: number;
  speedMmS: number;
  /** Optional stop gate: holds each part this far from the start until it is inspected. */
  gateMm?: number;
}

export type PartKind = 'good' | 'reject';

/** Puts new parts on a conveyor at a fixed interval, in a repeating pattern of kinds. */
export interface FeederDefinition {
  conveyor: string;
  intervalS: number;
  pattern: PartKind[];
  sizeMm: number;
  massKg: number;
}

/** What a robot does on a production line. */
export type RobotRole =
  | {
      kind: 'sort';
      /** Conveyor it picks from (at its end). */
      pick: string;
      /** Good parts go onto this conveyor's start, or onto this pallet. */
      good: { conveyor: string } | { pallet: string };
      /** Rejected parts go into this bin. */
      reject: string;
    }
  | { kind: 'palletize'; pick: string; pallet: string }
  | { kind: 'inspect'; conveyor: string };

export interface WorkObjectDefinition {
  id: string;
  name: string;
  /** Edge length of the cube in mm; with `dims`, the width the gripper closes on. */
  sizeMm: number;
  massKg: number;
  color: number;
  /** Station the part starts on (and returns to on a workcell reset). Fed parts have none. */
  startStation: string;
  kind?: PartKind;
  /** Axis of the part the fingers close along (default y). */
  gripAcross?: 'x' | 'y';
  /** Starts on top of this many equal parts. */
  startLayer?: number;
  /** Starts fitted to a product instead of on a station. */
  startFitted?: { product: string; point: string };
  /** Size along x, y, z in mm for parts that are not cubes. */
  dims?: [number, number, number];
  /** What it is, e.g. "wheel": instructions can ask for the nearest part of a type. */
  type?: string;
  /** How it is drawn (default box). */
  shape?: PartShape;
  /** Start position relative to the start station's centre, mm. */
  startOffset?: [number, number];
  /** The coat of a PAINT instruction also covers this part when it is fitted to a product. */
  paintable?: boolean;
  /** Products: named places where parts are fitted, welded or screwed. */
  product?: ProductDefinition;
}

export type PartShape =
  | 'box'
  | 'cylinder'
  | 'wheel'
  | 'panel'
  | 'door'
  | 'cabin'
  | 'seat'
  | 'engine'
  | 'chip'
  | 'light'
  | 'chassis'
  | 'crate'
  | 'board'
  | 'frame';

/** A named place on a product, relative to the product's centre. */
export interface ProductPoint {
  /** Fitted parts: where the part's centre goes. Seams: where the seam starts. */
  pos: [number, number, number];
  /** Seams: where the seam ends. */
  to?: [number, number, number];
  /** Type of part that is fitted here; the product is complete when every one is filled. */
  accepts?: string;
}

/** A product that is built up from parts and carried along the line from stop to stop. */
export interface ProductDefinition {
  points: Record<string, ProductPoint>;
}

/** Straight line that carries products: they enter at one end and are indexed stop by stop. */
export interface TrackDefinition {
  /** Stop station ids in travel order. */
  stops: string[];
  entryX: number;
  exitX: number;
  y: number;
  speedMmS: number;
}

export type ToolKind = 'gripper' | 'vacuum' | 'welder' | 'sprayer' | 'screwdriver' | 'camera';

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
  /** Tool on the flange (default two-finger gripper). */
  tool?: ToolKind;
  /** Home joint angles in this cell, degrees (default: the robot's own Home). */
  home?: number[];
  /** What the robot does in this cell, for the panels. */
  role?: string;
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
  job: 'pick-place' | 'handover' | 'line' | 'script';
  conveyors?: ConveyorDefinition[];
  feeder?: FeederDefinition;
  /** Line jobs: the role of each robot, by robot id. */
  roles?: Record<string, RobotRole>;
  /** The activity, written in the instruction language (see simulation/script). */
  script?: string;
  track?: TrackDefinition;
}
