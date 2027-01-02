import type { RobotDefinition } from '../../types/robot';

/**
 * Illustrative six-axis arm with approximate KR 6 R700-2-class dimensions.
 *
 * This is an original model, not a replica of any manufacturer's robot. Link offsets give
 * a wrist-centre reach of 25 + 335 + 365 = 725 mm (reference robot: 726 mm). Joint limits,
 * speeds and accelerations are demonstration values and must be verified against the
 * manufacturer datasheet before the model is described as accurate.
 *
 * Zero pose: upper arm vertical, forearm horizontal along +X.
 */
export const illustrativeArm: RobotDefinition = {
  id: 'a6-700-illustrative',
  name: 'A6-700',
  disclaimer: 'Illustrative model with approximate KR 6-class dimensions. Not an exact replica.',
  reachMm: 725,
  payloadKg: 6,
  joints: [
    {
      id: 'J1',
      name: 'Base rotation',
      parentOffset: [0, 0, 0],
      axis: 'z',
      minDeg: -170,
      maxDeg: 170,
      maxVelDegS: 360,
      maxAccDegS2: 1200,
    },
    {
      id: 'J2',
      name: 'Shoulder',
      parentOffset: [25, 0, 400],
      axis: 'y',
      minDeg: -100,
      maxDeg: 140,
      maxVelDegS: 300,
      maxAccDegS2: 1000,
    },
    {
      id: 'J3',
      name: 'Elbow',
      parentOffset: [0, 0, 335],
      axis: 'y',
      minDeg: -120,
      maxDeg: 155,
      maxVelDegS: 360,
      maxAccDegS2: 1200,
    },
    {
      id: 'J4',
      name: 'Wrist 1 · roll',
      parentOffset: [0, 0, 25],
      axis: 'x',
      minDeg: -185,
      maxDeg: 185,
      maxVelDegS: 380,
      maxAccDegS2: 1500,
    },
    {
      id: 'J5',
      name: 'Wrist 2 · bend',
      parentOffset: [365, 0, 0],
      axis: 'y',
      minDeg: -120,
      maxDeg: 120,
      maxVelDegS: 390,
      maxAccDegS2: 1500,
    },
    {
      id: 'J6',
      name: 'Wrist 3 · flange',
      parentOffset: [80, 0, 0],
      axis: 'x',
      minDeg: -350,
      maxDeg: 350,
      maxVelDegS: 615,
      maxAccDegS2: 2000,
    },
  ],
  links: [
    {
      id: 'base',
      name: 'Base and pedestal',
      description:
        'Fixed foundation bolted to the floor or a pedestal. Carries the J1 motor, the cable inlet and the robot base frame, the origin of all TCP coordinates.',
      attachedTo: -1,
      collision: [{ shape: 'box', size: [300, 300, 130], position: [0, 0, 65] }],
    },
    {
      id: 'j1',
      name: 'Carousel · J1',
      description:
        'Turns the whole arm about the vertical axis. The servo motor, gear reducer, encoder and brake sit inside the column.',
      attachedTo: 0,
      collision: [{ shape: 'capsule', size: [100, 100, 260], position: [10, 0, 280] }],
    },
    {
      id: 'j2',
      name: 'Upper arm · J2 shoulder',
      description:
        'Raises and lowers the arm. It carries the largest gravity load, so J2 has the biggest motor and gearbox.',
      attachedTo: 1,
      collision: [{ shape: 'capsule', size: [60, 60, 335], position: [0, 0, 168] }],
    },
    {
      id: 'j3',
      name: 'Elbow housing · J3',
      description:
        'Folds and extends the forearm. The wrist motors are mounted here, behind the elbow, to keep moving mass close to the shoulder.',
      attachedTo: 2,
      collision: [{ shape: 'box', size: [220, 112, 120], position: [-40, 0, 20] }],
    },
    {
      id: 'j4',
      name: 'Forearm · J4',
      description:
        'Rolls the wrist about the forearm axis. Together with J6 it sets the tool orientation.',
      attachedTo: 3,
      collision: [{ shape: 'capsule', size: [45, 45, 320], position: [200, 0, 0], axis: 'x' }],
    },
    {
      id: 'j5',
      name: 'Wrist · J5',
      description:
        'Bends the tool. When J5 is near 0° the J4 and J6 axes line up: a wrist singularity, where inverse kinematics has infinitely many solutions.',
      attachedTo: 4,
      collision: [{ shape: 'capsule', size: [35, 35, 70], position: [30, 0, 0], axis: 'x' }],
    },
    {
      id: 'j6',
      name: 'Tool flange · J6',
      description:
        'Standard mounting flange that rotates the tool. Tools are interchangeable here.',
      attachedTo: 5,
      collision: [{ shape: 'capsule', size: [31, 31, 12], position: [6, 0, 0], axis: 'x' }],
    },
    {
      id: 'gripper',
      name: 'Two-finger gripper',
      description:
        'Electric parallel gripper with a 0–60 mm stroke. The TCP sits between the fingertips, 130 mm from the flange face.',
      attachedTo: 5,
      collision: [{ shape: 'box', size: [130, 96, 54], position: [75, 0, 0] }],
    },
  ],
  gripper: {
    tcpOffset: [130, 0, 0],
    strokeMm: 60,
    speedMmS: 150,
    fingerSize: [60, 12, 30],
    fingerX: 110,
  },
  poses: {
    home: [0, 10, 20, 0, 60, 0],
    ready: [0, -20, 60, 0, 50, 0],
    zero: [0, 0, 0, 0, 0, 0],
  },
};
