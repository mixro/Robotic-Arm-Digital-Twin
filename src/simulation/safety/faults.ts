/**
 * Fault catalogue. Faults stop the robot and latch the controller in the Fault state until the
 * operator acknowledges them with Reset; warnings only limit operation. Every entry carries a
 * code, an operator-facing explanation and a remedy, as a real controller's message list would.
 */
export type FaultKind = 'collision' | 'encoder' | 'following-error' | 'overtemp' | 'part-slip';
export type InjectableFault = Exclude<FaultKind, 'collision'>;

export interface FaultSpec {
  code: string;
  severity: 'fault' | 'warning';
  title: string;
  remedy: string;
  /** Whether the fault belongs to one joint. */
  perJoint: boolean;
  /** Armed faults wait for a trigger condition instead of raising immediately. */
  trigger: 'immediate' | 'joint-moves' | 'while-carrying';
  /** Shown next to the inject button. */
  description: string;
}

export const FAULTS: Record<FaultKind, FaultSpec> = {
  collision: {
    code: 'E-101',
    severity: 'fault',
    title: 'Collision detected',
    remedy: 'Reset, then jog away from the obstacle in Manual mode.',
    perJoint: false,
    trigger: 'immediate',
    description: 'Raised by collision checking, not injected.',
  },
  encoder: {
    code: 'E-210',
    severity: 'fault',
    title: 'Encoder signal lost',
    remedy: 'Check the encoder cable of the joint, then Reset.',
    perJoint: true,
    trigger: 'immediate',
    description: 'Position feedback of a joint drops out. Stops at once.',
  },
  'following-error': {
    code: 'E-220',
    severity: 'fault',
    title: 'Following error exceeded',
    remedy: 'Check the joint for a mechanical obstruction or brake, then Reset.',
    perJoint: true,
    trigger: 'joint-moves',
    description: 'The joint lags its setpoint. Triggers the next time it moves.',
  },
  overtemp: {
    code: 'W-310',
    severity: 'warning',
    title: 'Motor over-temperature',
    remedy: 'Let the motor cool down. Speed is limited to 25% until Reset.',
    perJoint: true,
    trigger: 'immediate',
    description: 'Warning: speed is derated to 25% while it is active.',
  },
  'part-slip': {
    code: 'E-410',
    severity: 'fault',
    title: 'Part lost from gripper',
    remedy: 'Pick the part up again or Reset the cell, then Reset the fault.',
    perJoint: false,
    trigger: 'while-carrying',
    description: 'The held part slips out. Triggers while the robot carries a part.',
  },
};

/** Speed override ceiling while an over-temperature warning is active. */
export const DERATED_OVERRIDE = 0.25;

export interface Fault {
  id: number;
  kind: FaultKind;
  code: string;
  severity: 'fault' | 'warning';
  title: string;
  detail: string;
  remedy: string;
  time: number;
  joint?: number;
}

export interface ArmedFault {
  id: number;
  kind: InjectableFault;
  joint?: number;
}
