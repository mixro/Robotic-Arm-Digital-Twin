/**
 * Robot description types.
 *
 * Conventions (see docs/architecture.md):
 * - Robot base frame is Z-up, X forward (robotics convention).
 * - Lengths in the definition are millimetres, angles are degrees (datasheet units).
 * - The engine converts angles to radians internally.
 */
export type Vec3 = [number, number, number];
export type JointAxis = 'x' | 'y' | 'z';
export type MaterialKey = 'orange' | 'graphite' | 'steel' | 'darkSteel';
export type PartId = 'base' | 'j1' | 'j2' | 'j3' | 'j4' | 'j5' | 'j6' | 'gripper';

/** A primitive shape used for the visual model (replaced by GLB meshes later). */
export type VisualPrimitive =
  | {
      shape: 'box';
      /** Size along local x, y, z in mm. */
      size: Vec3;
      /** Corner radius in mm (rounded box). */
      radius?: number;
      position?: Vec3;
      rotation?: Vec3;
      material: MaterialKey;
    }
  | {
      shape: 'cylinder';
      /** Top radius, bottom radius, height in mm. The cylinder runs along `axis`. */
      size: [number, number, number];
      axis: JointAxis;
      position?: Vec3;
      material: MaterialKey;
    };

/** Simplified collision shape, covered by spheres for collision checking. */
export interface CollisionShape {
  shape: 'capsule' | 'box';
  /** Capsule: [radius, radius, segment length]. Box: [x, y, z] edge lengths. mm. */
  size: Vec3;
  position?: Vec3;
  /** Capsule axis in the link frame (default z). */
  axis?: JointAxis;
}

export interface JointDefinition {
  id: string;
  name: string;
  /** Translation from the parent joint frame to this joint's pivot, mm. */
  parentOffset: Vec3;
  /** Rotation axis in this joint's local frame. */
  axis: JointAxis;
  minDeg: number;
  maxDeg: number;
  /** Demonstration limits, to be verified against the manufacturer datasheet. */
  maxVelDegS: number;
  maxAccDegS2: number;
}

export interface LinkDefinition {
  id: PartId;
  name: string;
  description: string;
  /** Joint frame the link is rigidly attached to: -1 for the fixed base, 0..5 for J1..J6. */
  attachedTo: number;
  visuals: VisualPrimitive[];
  collision: CollisionShape[];
}

export interface GripperDefinition {
  /** Tool centre point offset from the J6 flange frame, mm. */
  tcpOffset: Vec3;
  strokeMm: number;
  speedMmS: number;
  fingerSize: Vec3;
  /** Finger centre along the flange x axis, mm. */
  fingerX: number;
}

export interface RobotDefinition {
  id: string;
  name: string;
  /** Plain statement of what the model is (and is not). */
  disclaimer: string;
  reachMm: number;
  payloadKg: number;
  joints: JointDefinition[];
  links: LinkDefinition[];
  gripper: GripperDefinition;
  poses: Record<'home' | 'ready' | 'zero', number[]>;
}
