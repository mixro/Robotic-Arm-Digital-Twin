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
      visuals: [
        {
          shape: 'box',
          size: [300, 300, 20],
          radius: 6,
          position: [0, 0, 10],
          material: 'graphite',
        },
        {
          shape: 'cylinder',
          size: [110, 118, 110],
          axis: 'z',
          position: [0, 0, 75],
          material: 'orange',
        },
        {
          shape: 'box',
          size: [90, 70, 60],
          radius: 10,
          position: [-110, 0, 60],
          material: 'graphite',
        },
      ],
      collision: [{ shape: 'box', size: [300, 300, 130], position: [0, 0, 65] }],
    },
    {
      id: 'j1',
      name: 'Carousel · J1',
      description:
        'Turns the whole arm about the vertical axis. The servo motor, gear reducer, encoder and brake sit inside the column.',
      attachedTo: 0,
      visuals: [
        {
          shape: 'cylinder',
          size: [100, 100, 70],
          axis: 'z',
          position: [0, 0, 165],
          material: 'orange',
        },
        {
          shape: 'box',
          size: [170, 150, 190],
          radius: 24,
          position: [15, 0, 280],
          material: 'orange',
        },
        {
          shape: 'cylinder',
          size: [52, 52, 46],
          axis: 'y',
          position: [25, -98, 400],
          material: 'graphite',
        },
        {
          shape: 'cylinder',
          size: [40, 40, 70],
          axis: 'x',
          position: [-80, 0, 250],
          material: 'graphite',
        },
      ],
      collision: [{ shape: 'capsule', size: [100, 100, 260], position: [10, 0, 280] }],
    },
    {
      id: 'j2',
      name: 'Upper arm · J2 shoulder',
      description:
        'Raises and lowers the arm. It carries the largest gravity load, so J2 has the biggest motor and gearbox.',
      attachedTo: 1,
      visuals: [
        {
          shape: 'cylinder',
          size: [68, 68, 130],
          axis: 'y',
          position: [0, 0, 0],
          material: 'orange',
        },
        {
          shape: 'box',
          size: [95, 96, 300],
          radius: 22,
          position: [0, 0, 165],
          material: 'orange',
        },
        {
          shape: 'cylinder',
          size: [56, 56, 118],
          axis: 'y',
          position: [0, 0, 335],
          material: 'orange',
        },
        {
          shape: 'cylinder',
          size: [36, 36, 134],
          axis: 'y',
          position: [0, 0, 0],
          material: 'steel',
        },
      ],
      collision: [{ shape: 'capsule', size: [60, 60, 335], position: [0, 0, 168] }],
    },
    {
      id: 'j3',
      name: 'Elbow housing · J3',
      description:
        'Folds and extends the forearm. The wrist motors are mounted here, behind the elbow, to keep moving mass close to the shoulder.',
      attachedTo: 2,
      visuals: [
        {
          shape: 'box',
          size: [150, 112, 120],
          radius: 26,
          position: [-15, 0, 20],
          material: 'orange',
        },
        {
          shape: 'cylinder',
          size: [30, 30, 124],
          axis: 'y',
          position: [0, 0, 0],
          material: 'steel',
        },
        {
          shape: 'box',
          size: [70, 90, 80],
          radius: 14,
          position: [-110, 0, 25],
          material: 'graphite',
        },
      ],
      collision: [{ shape: 'box', size: [220, 112, 120], position: [-40, 0, 20] }],
    },
    {
      id: 'j4',
      name: 'Forearm · J4',
      description:
        'Rolls the wrist about the forearm axis. Together with J6 it sets the tool orientation.',
      attachedTo: 3,
      visuals: [
        {
          shape: 'cylinder',
          size: [42, 36, 240],
          axis: 'x',
          position: [180, 0, 0],
          material: 'orange',
        },
        { shape: 'box', size: [60, 24, 92], radius: 8, position: [335, 40, 0], material: 'orange' },
        {
          shape: 'box',
          size: [60, 24, 92],
          radius: 8,
          position: [335, -40, 0],
          material: 'orange',
        },
        {
          shape: 'cylinder',
          size: [44, 44, 40],
          axis: 'x',
          position: [70, 0, 0],
          material: 'graphite',
        },
      ],
      collision: [{ shape: 'capsule', size: [45, 45, 320], position: [200, 0, 0], axis: 'x' }],
    },
    {
      id: 'j5',
      name: 'Wrist · J5',
      description:
        'Bends the tool. When J5 is near 0° the J4 and J6 axes line up: a wrist singularity, where inverse kinematics has infinitely many solutions.',
      attachedTo: 4,
      visuals: [
        {
          shape: 'cylinder',
          size: [34, 34, 56],
          axis: 'y',
          position: [0, 0, 0],
          material: 'orange',
        },
        {
          shape: 'cylinder',
          size: [30, 32, 56],
          axis: 'x',
          position: [36, 0, 0],
          material: 'orange',
        },
      ],
      collision: [{ shape: 'capsule', size: [35, 35, 70], position: [30, 0, 0], axis: 'x' }],
    },
    {
      id: 'j6',
      name: 'Tool flange · J6',
      description:
        'Standard mounting flange that rotates the tool. Tools are interchangeable here.',
      attachedTo: 5,
      visuals: [
        {
          shape: 'cylinder',
          size: [31, 31, 12],
          axis: 'x',
          position: [6, 0, 0],
          material: 'steel',
        },
      ],
      collision: [{ shape: 'capsule', size: [31, 31, 12], position: [6, 0, 0], axis: 'x' }],
    },
    {
      id: 'gripper',
      name: 'Two-finger gripper',
      description:
        'Electric parallel gripper with a 0–60 mm stroke. The TCP sits between the fingertips, 130 mm from the flange face.',
      attachedTo: 5,
      visuals: [
        { shape: 'box', size: [70, 96, 54], radius: 8, position: [47, 0, 0], material: 'graphite' },
        { shape: 'box', size: [8, 70, 30], radius: 3, position: [84, 0, 0], material: 'steel' },
      ],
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
