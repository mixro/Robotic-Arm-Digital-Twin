import type { PartId, Vec3 } from '../../types/robot';
import { conveyorSolid, lightPoleSolid, palletSolid, postSolid } from '../../three/model/cell';
import { Solid } from '../../three/model/solid';
import * as m from '../../three/model/systems';
import { BELT, cubePosition, PALLET } from './cycle';

/** Movement of a part at time t (seconds of the scene's clock). */
export interface Motion {
  turn?: Vec3;
  shift?: Vec3;
  /** Oval shape that turns around x without turning the part: a strain wave gear. */
  wave?: { angle: number; amount: number };
}

export interface ExplorerPart {
  id: string;
  name: string;
  /** What it does, in one or two sentences. */
  what: string;
  /** A fact worth remembering. */
  fact?: string;
  model?: () => Solid;
  /** Drawn by the robot figure: the whole arm, or one of its links. */
  arm?: PartId | 'all';
  at?: Vec3;
  turn?: Vec3;
  /** How far it moves when the department is taken fully apart. */
  apart?: Vec3;
  /** Outer shell: see-through in the X-ray view. */
  shell?: boolean;
  motion?: (t: number) => Motion;
  /** Part of another part: drawn, but not listed or selectable on its own. */
  detailOf?: string;
  /** Department that shows the inside of this part. */
  opens?: string;
}

/** Signal or power that travels along a cable while the scene plays. */
export interface Flow {
  label: string;
  color: string;
  points: Vec3[];
}

export interface Department {
  id: string;
  name: string;
  summary: string;
  /** How it works, step by step. */
  how: string[];
  /** Camera position and target (also when taken apart), in mm with z up. */
  camera: { from: Vec3; look: Vec3; apart?: Vec3 };
  /** How much further away the camera moves when the parts are apart. */
  spread?: number;
  parts: ExplorerPart[];
  flows?: Flow[];
}

const TAU = 2 * Math.PI;
const Q = Math.PI / 2;
/** Shown motor speed: one turn per second of the scene's clock. */
const spin = (t: number) => t * TAU;
export const GEAR_RATIO = 100;

const system: Department = {
  id: 'system',
  name: 'Whole system',
  summary:
    'A robot never works alone. The controller reads the sensors, decides, and drives the arm, while the safety devices can stop everything at any time.',
  how: [
    'The conveyor brings a part, and the light barrier reports that it has arrived.',
    'The controller calculates the path and sends power to the six motors.',
    'The encoders in the arm report the real angles back, many times per second.',
    'The gripper closes, the arm carries the part to the pallet, and the cycle starts again.',
  ],
  camera: { from: [1650, -1900, 1300], look: [-60, -60, 290] },
  parts: [
    {
      id: 'arm',
      name: 'Robot arm',
      what: 'Six joints in a row that place the tool anywhere within reach, at any angle.',
      arm: 'all',
      opens: 'arm',
    },
    {
      id: 'controller',
      name: 'Controller cabinet',
      what: 'Holds the computer that plans every movement and the six amplifiers that power the motors.',
      model: m.cellCabinet,
      at: [-620, -330, 0],
      turn: [0, 0, Math.PI],
      opens: 'controller',
    },
    {
      id: 'pendant',
      name: 'Teach pendant',
      what: 'Hand-held panel to jog the robot, teach points and start programs. It has its own emergency stop.',
      fact: 'In this platform, the Jog and Program pages do its job.',
      model: () =>
        m
          .pendant()
          .box('profile', [14, 30, 400], [-20, 0, -250], 2)
          .box('cast', [120, 120, 12], [-20, 0, -452], 3),
      at: [-120, -640, 458],
      turn: [0, 0, -Q],
      opens: 'controller',
    },
    {
      id: 'conveyor',
      name: 'Conveyor',
      what: 'Brings parts one by one and stops them at a known place, so the robot can pick without looking.',
      model: () => conveyorSolid(900, 120, BELT.top),
      at: [BELT.x, -40, 0],
      turn: [0, 0, Q],
      opens: 'conveyor',
    },
    {
      id: 'part',
      name: 'Workpiece',
      what: 'The part being moved: a 40 mm cube of 0.2 kg.',
      model: () => new Solid().box('blue', [40, 40, 40], [0, 0, 0], 2.5),
      motion: (t) => ({ shift: cubePosition(t) }),
    },
    {
      id: 'pallet',
      name: 'Pallet',
      what: 'The place for finished parts. Its rows and columns are written in the program.',
      model: () => palletSolid(200, 150, PALLET.top),
      at: [0, PALLET.r, 0],
    },
    {
      id: 'sensor',
      name: 'Light barrier',
      what: 'A beam of light across the belt. When a part breaks it, the controller knows it has arrived.',
      model: m.photoEye,
      at: [BELT.x - 120, 60, 0],
      opens: 'safety',
    },
    {
      id: 'fence',
      name: 'Fence and gate',
      what: 'Keeps people out while the robot runs. A switch in the gate stops the robot when it opens.',
      model: () => {
        const s = new Solid();
        for (const y of [-700, -100, 500]) s.place(postSolid(900), [0, y, 0]);
        for (const y of [-400, 200])
          s.box('glass', [6, 560, 780], [0, y, 450], 0)
            .box('profile', [20, 564, 20], [0, y, 850], 1)
            .box('profile', [20, 564, 20], [0, y, 60], 1);
        return s;
      },
      at: [-900, 0, 0],
      opens: 'safety',
    },
    {
      id: 'light',
      name: 'Stack light',
      what: 'Shows the state from far away: green for running, amber for waiting, red for a fault.',
      model: () =>
        lightPoleSolid()
          .cyl('lampGreen', 14, 23, 'z', [0, 0, 77])
          .cyl('yellow', 14, 23, 'z', [0, 0, 102])
          .cyl('red', 14, 23, 'z', [0, 0, 127]),
      at: [-690, -230, 330],
    },
  ],
  flows: [
    {
      label: 'Motor power',
      color: '#ff8a3a',
      points: [
        [-500, -300, 40],
        [-380, -200, 12],
        [-270, -60, 12],
        [-160, -24, 66],
      ],
    },
    {
      label: 'Encoder signal',
      color: '#4ea1ff',
      points: [
        [-160, 24, 66],
        [-280, 40, 12],
        [-430, -180, 12],
        [-500, -360, 40],
      ],
    },
    {
      label: 'Sensor signal',
      color: '#58d68d',
      points: [
        [BELT.x - 120, 60, 12],
        [200, -240, 12],
        [-250, -400, 12],
        [-500, -400, 40],
      ],
    },
    {
      label: 'Pendant',
      color: '#f5d76e',
      points: [
        [-120, -640, 380],
        [-200, -640, 30],
        [-380, -560, 12],
        [-500, -420, 40],
      ],
    },
  ],
};

const arm: Department = {
  id: 'arm',
  name: 'Arm mechanics',
  summary:
    'The arm is a chain. Each link is a stiff, light casting, and each joint turns everything that comes after it.',
  how: [
    'J1, J2 and J3 are large. They carry the arm and bring the wrist to the right place.',
    'J4, J5 and J6 are small. They turn the tool to the right angle.',
    'The motors of the wrist sit behind the elbow, where their mass balances the forearm.',
    'A small play in J1 becomes a large error at the tool, so every joint needs a gear without play.',
  ],
  camera: { from: [900, -1150, 850], look: [180, 0, 420], apart: [420, 0, 720] },
  spread: 0.85,
  parts: [
    {
      id: 'base',
      name: 'Base',
      what: 'Bolted to the floor. It holds the J1 drive and the sockets for the power and signal cables.',
      arm: 'base',
    },
    {
      id: 'j1',
      name: 'Carousel, J1',
      what: 'Turns the whole arm about the vertical axis and carries the shoulder.',
      arm: 'j1',
      opens: 'drive',
    },
    {
      id: 'j2',
      name: 'Upper arm, J2',
      what: 'Leans forward and back. J2 carries the largest load of all joints, so it has the strongest motor.',
      fact: 'The recess in the side saves mass where it is not needed for strength.',
      arm: 'j2',
      opens: 'drive',
    },
    {
      id: 'j3',
      name: 'Elbow, J3',
      what: 'Folds the arm. The three black cylinders at the back are the motors of the wrist.',
      arm: 'j3',
      opens: 'drive',
    },
    {
      id: 'j4',
      name: 'Forearm, J4',
      what: 'Rolls about its own length. The shafts for J5 and J6 run through its hollow inside.',
      arm: 'j4',
    },
    {
      id: 'j5',
      name: 'Wrist, J5',
      what: 'Bends the tool up and down.',
      fact: 'Near 0°, J4 and J6 line up: a singularity.',
      arm: 'j5',
    },
    {
      id: 'j6',
      name: 'Flange, J6',
      what: 'Spins the tool. Its bolt circle follows a standard, so tools can be exchanged.',
      arm: 'j6',
    },
    {
      id: 'gripper',
      name: 'Gripper',
      what: 'The tool on this arm. It could also be a suction cup, a torch or a camera.',
      arm: 'gripper',
      opens: 'gripper',
    },
  ],
};

const drive: Department = {
  id: 'drive',
  name: 'Joint drive',
  summary:
    'What turns a joint: an electric motor that is fast but weak, and a gear that makes it slow, strong and exact.',
  how: [
    'Current in the copper coils pulls the magnets of the rotor around.',
    'The rotor turns an oval cam inside a thin, flexible steel cup.',
    `The cup has two teeth fewer than the ring around it, so one motor turn moves it by only 1/${GEAR_RATIO} of a turn, the other way.`,
    'The output flange turns the next link of the arm.',
    'The encoder measures the motor angle, and the drive corrects any error.',
  ],
  camera: { from: [320, -360, 205], look: [30, 0, 0], apart: [110, 0, 30] },
  spread: 1.45,
  parts: [
    {
      id: 'cover',
      name: 'Encoder cover',
      what: 'Keeps dust and oil away from the encoder.',
      model: () =>
        new Solid().lathe(
          'black',
          [
            [0, -66],
            [52, -66],
            [58, -60],
            [58, 0],
            [54, 0],
            [54, -58],
            [0, -58],
          ],
          'x',
        ),
      at: [-62, 0, 0],
      apart: [-330, 0, 0],
      shell: true,
    },
    {
      id: 'encoder-reader',
      name: 'Encoder electronics',
      what: 'Shines light through the disc, counts the lines that pass and sends the angle to the drive.',
      fact: 'Without this signal the robot must stop. That is fault E-210.',
      model: m.encoderReader,
      at: [-94, 0, 0],
      apart: [-235, 0, 0],
    },
    {
      id: 'encoder-disc',
      name: 'Encoder disc',
      what: 'A glass disc with fine lines, fixed to the motor shaft.',
      fact: 'Real discs separate more than a million positions per turn.',
      model: m.encoderDisc,
      at: [-98, 0, 0],
      apart: [-170, 0, 0],
      motion: (t) => ({ turn: [spin(t), 0, 0] }),
    },
    {
      id: 'brake',
      name: 'Holding brake',
      what: 'Springs press it closed when the power is off, so the arm cannot fall. Current opens it.',
      model: m.brake,
      at: [-76, 0, 0],
      apart: [-115, 0, 0],
    },
    {
      id: 'motor-housing',
      name: 'Motor housing',
      what: 'Holds the coils. Its fins give the heat of the motor to the air.',
      model: m.motorHousing,
      apart: [0, 0, 165],
      shell: true,
    },
    {
      id: 'stator',
      name: 'Stator',
      what: 'Twelve copper coils on an iron ring. The drive switches them in turn to make a rotating magnetic field.',
      model: m.stator,
      apart: [-30, 0, 0],
    },
    {
      id: 'rotor',
      name: 'Rotor and shaft',
      what: 'Carries strong magnets that follow the rotating field. It is the only moving part of the motor.',
      fact: 'J1 can turn at 360° per second. Its motor then makes 6000 turns per minute.',
      model: m.rotor,
      apart: [80, 0, 0],
      motion: (t) => ({ turn: [spin(t), 0, 0] }),
    },
    {
      id: 'gear-housing',
      name: 'Gear housing',
      what: 'Joins the motor to the link and keeps the grease in.',
      model: () => new Solid().ring('paint', 66, 58.5, 64, 'x').bolts(8, 62, 2.6, 'x', [32, 0, 0]),
      at: [102, 0, 0],
      apart: [110, 0, 165],
      shell: true,
    },
    {
      id: 'wave',
      name: 'Wave generator',
      what: 'An oval cam with a thin ball bearing. As it turns, it pushes the flexible cup outward at two opposite places.',
      model: m.waveGenerator,
      at: [88, 0, 0],
      apart: [155, 0, 0],
      motion: (t) => ({ turn: [spin(t), 0, 0], wave: { angle: spin(t), amount: 0.035 } }),
    },
    {
      id: 'flexspline',
      name: 'Flexible cup',
      what: 'Thin steel with teeth on the outside. It bends into an oval and touches the outer ring at two places only.',
      model: m.flexspline,
      at: [88, 0, 0],
      apart: [205, 0, 0],
      motion: (t) => ({
        turn: [-spin(t) / GEAR_RATIO, 0, 0],
        wave: { angle: spin(t), amount: 0.035 },
      }),
    },
    {
      id: 'circular',
      name: 'Fixed ring gear',
      what: 'A stiff ring with two teeth more than the cup. The difference makes the large reduction.',
      model: m.circularSpline,
      at: [88, 0, 0],
      apart: [290, 0, 0],
    },
    {
      id: 'bearing',
      name: 'Crossed roller bearing',
      what: 'Carries the weight of the arm from every direction while it turns smoothly.',
      model: m.outputBearing,
      at: [146, 0, 0],
      apart: [320, 0, 0],
    },
    {
      id: 'flange',
      name: 'Output flange',
      what: 'The slow, strong side. The next link is bolted to it. Watch the yellow mark: it hardly moves.',
      model: m.outputFlange,
      at: [150, 0, 0],
      apart: [385, 0, 0],
      motion: (t) => ({ turn: [-spin(t) / GEAR_RATIO, 0, 0] }),
    },
  ],
};

/** Half stroke of the jaws over time: open, close, hold, open. */
const grip = (t: number) =>
  15 - 13 * Math.sin(Math.min(1, Math.max(0, Math.sin(t * 1.4) + 0.5)) * Q);

const gripper: Department = {
  id: 'gripper',
  name: 'Gripper',
  summary:
    'The hand of the robot. One small motor moves both fingers together, so a part is always held in the middle.',
  how: [
    'The motor turns a small gear, the pinion.',
    'The pinion moves two toothed bars in opposite directions.',
    'Each bar pulls one jaw along the guide rail.',
    'The fingers stop when they touch the part. The motor keeps pressing, and friction holds it.',
  ],
  camera: { from: [250, -215, 180], look: [20, 0, 0], apart: [70, 0, 10] },
  spread: 0.9,
  parts: [
    {
      id: 'flange',
      name: 'Adapter plate',
      what: 'Bolts the gripper to the flange of the robot. A pin sets the exact angle.',
      model: m.toolFlange,
      at: [-54, 0, 0],
      apart: [-95, 0, 0],
    },
    {
      id: 'cover',
      name: 'Housing',
      what: 'Protects the gears and holds the guide rail.',
      model: m.gripperCover,
      apart: [0, 0, 115],
      shell: true,
    },
    {
      id: 'motor',
      name: 'Motor',
      what: 'A small servo motor. Its current sets the gripping force.',
      fact: 'A gripper with too much force damages the part. With too little, the part slips: fault E-410.',
      model: m.gripperMotor,
      at: [-8, 0, -14],
      apart: [0, 0, -80],
    },
    {
      id: 'pinion',
      name: 'Pinion',
      what: 'Turns with the motor and drives both bars at once.',
      model: m.pinion,
      at: [-8, 0, 4],
      apart: [0, 0, 30],
      motion: (t) => ({ turn: [0, 0, -grip(t) / 12.5] }),
    },
    {
      id: 'rack-a',
      name: 'Toothed bar, front',
      what: 'Turns the rotation of the pinion into a straight movement.',
      model: m.rack,
      at: [7, 24, 4],
      apart: [45, 0, 0],
      motion: (t) => ({ shift: [0, grip(t) - 15, 0] }),
    },
    {
      id: 'rack-b',
      name: 'Toothed bar, back',
      what: 'The mirror image. It moves the other way, so the fingers always meet in the middle.',
      model: m.rack,
      at: [-23, -24, 4],
      turn: [0, 0, Math.PI],
      apart: [-45, 0, 0],
      motion: (t) => ({ shift: [0, 15 - grip(t), 0] }),
    },
    {
      id: 'guide',
      name: 'Guide rail',
      what: 'Keeps the jaws straight when they press on a part.',
      model: m.linearGuide,
      at: [52, 0, 0],
      apart: [85, 0, 0],
    },
    ...([1, -1] as const).flatMap((k): ExplorerPart[] => [
      {
        id: k > 0 ? 'jaw-a' : 'jaw-b',
        name: k > 0 ? 'Left finger' : 'Right finger',
        what: 'Hard steel. Fingers are often shaped to fit one particular part.',
        model: m.jaw,
        at: [66, 0, 0],
        turn: [k > 0 ? 0 : Math.PI, 0, 0],
        apart: [135, k * 32, 0],
        motion: (t) => ({ shift: [0, k * grip(t), 0] }),
      },
      {
        id: k > 0 ? 'pad-a' : 'pad-b',
        name: k > 0 ? 'Left pad' : 'Right pad',
        what: 'Rubber with grooves. More friction means less force is needed to hold the part.',
        model: m.fingerPad,
        at: [66, 0, 0],
        turn: [k > 0 ? 0 : Math.PI, 0, 0],
        apart: [175, k * 10, 0],
        motion: (t) => ({ shift: [0, k * grip(t), 0] }),
      },
    ]),
  ],
};

const controller: Department = {
  id: 'controller',
  name: 'Controller',
  summary:
    'The brain and the muscles’ power supply. It turns a program into currents for six motors, and checks the result all the time.',
  how: [
    'The computer reads the program and plans the path of the tool.',
    'Every few milliseconds it sends six new target angles to the servo drives.',
    'Each drive compares target and encoder, and adjusts the motor current.',
    'The safety controller watches on its own. If something is wrong, its contactors cut the motor power.',
  ],
  camera: { from: [1480, -820, 420], look: [110, 60, -10] },
  spread: 0.25,
  parts: [
    {
      id: 'shell',
      name: 'Cabinet',
      what: 'Keeps dust out and people away from dangerous voltage.',
      model: m.cabinetShell,
      shell: true,
    },
    {
      id: 'door',
      name: 'Door',
      what: 'Carries the emergency stop. It may only be opened by an electrician.',
      model: m.cabinetDoor,
      at: [112, 243, 0],
      turn: [0, 0, 1.9 - Math.PI],
      apart: [60, 190, 0],
      shell: true,
    },
    {
      id: 'plate',
      name: 'Mounting plate and ducts',
      what: 'Holds the devices. The grey ducts hide the wires between them.',
      model: m.mountingPlate,
      at: [-98, 0, 0],
    },
    {
      id: 'breaker',
      name: 'Main switch',
      what: 'Disconnects the cabinet from the mains.',
      model: m.breaker,
      at: [-94, -185, 254],
      apart: [170, 0, 0],
    },
    {
      id: 'supply',
      name: 'Power supply',
      what: 'Turns the mains voltage into 24 V for the computer, the sensors and the brakes.',
      model: m.powerSupply,
      at: [-94, -90, 114],
      apart: [260, 0, 0],
    },
    {
      id: 'computer',
      name: 'Motion computer',
      what: 'Runs the program, plans paths and solves the inverse kinematics.',
      fact: 'In this platform it is the simulation, which makes 1000 steps per second.',
      model: m.computer,
      at: [-94, 60, 114],
      apart: [330, 0, 0],
    },
    {
      id: 'safety',
      name: 'Safety controller',
      what: 'Two channels check each other. Yellow marks safety devices.',
      model: m.safetyController,
      at: [-94, 180, 114],
      apart: [260, 0, 0],
      opens: 'safety',
    },
    ...Array.from({ length: 6 }, (_, i): ExplorerPart => ({
      id: `drive-${i + 1}`,
      name: `Servo drive J${i + 1}`,
      what: `Amplifier for the motor of J${i + 1}. It sets the current thousands of times per second.`,
      ...(i === 0
        ? { fact: 'When a joint cannot follow its target, the drive reports fault E-220.' }
        : {}),
      model: m.servoDrive,
      at: [-94, -165 + i * 58, -56],
      apart: [180 + i * 34, 0, 0],
      opens: 'drive',
    })),
    {
      id: 'contactors',
      name: 'Safety contactors',
      what: 'Two strong switches in a row. If one sticks, the other still cuts the motor power.',
      model: () => new Solid().place(m.contactor(), [0, -26, 0]).place(m.contactor(), [0, 26, 0]),
      at: [-94, 168, -56],
      apart: [420, 20, 0],
    },
    {
      id: 'terminals',
      name: 'Terminals',
      what: 'Every wire that leaves the cabinet is connected here, with a number.',
      model: m.terminals,
      at: [-94, 0, -222],
      apart: [170, 0, 0],
    },
    {
      id: 'fan-frame',
      name: 'Fan',
      what: 'Blows the heat of the drives out of the cabinet.',
      model: m.fanFrame,
      at: [40, 120, 320],
      apart: [0, 0, 120],
    },
    {
      id: 'fan',
      name: 'Fan blades',
      what: 'Seven blades on a small motor.',
      model: m.fanBlades,
      at: [40, 120, 322],
      apart: [0, 0, 190],
      motion: (t) => ({ turn: [0, 0, t * 9] }),
    },
    {
      id: 'pendant',
      name: 'Teach pendant',
      what: 'The operator’s panel. The switch on its back must be held halfway to move the robot by hand.',
      fact: 'Letting go and gripping hard both stop the robot, because a frightened person may do either.',
      model: m.pendant,
      at: [190, -430, -60],
      turn: [0, -0.25, 0.35],
      apart: [60, -60, 0],
    },
  ],
};

/** The test part passes the sensors every six seconds. */
const along = (t: number) => -330 + ((t * 110) % 660);

const safety: Department = {
  id: 'safety',
  name: 'Sensors and safety',
  summary:
    'Sensors tell the controller what is happening. Safety devices do the same for people, and they can always stop the robot.',
  how: [
    'A light barrier sees that a part has arrived, so the robot does not grip at nothing.',
    'The light curtain, the gate switch and the scanner notice a person who comes near.',
    'All of them work with two channels and a closed circuit. A broken wire acts like a pressed button.',
    'After a stop, someone has to check the cell and press Reset. The robot never restarts on its own.',
  ],
  camera: { from: [960, -960, 760], look: [0, -10, 80] },
  spread: 0.12,
  parts: [
    {
      id: 'estop-housing',
      name: 'Emergency stop box',
      what: 'Yellow background and red button: the same all over the world.',
      model: m.stopHousing,
      at: [330, -260, 40],
      shell: true,
    },
    {
      id: 'estop-button',
      name: 'Emergency stop button',
      what: 'Stays pressed until somebody turns it. It opens the circuit, and the contactors cut the power.',
      model: m.stopButton,
      at: [330, -260, 84],
      apart: [0, 0, 130],
    },
    {
      id: 'estop-contacts',
      name: 'Contact block',
      what: 'Two closed contacts that the button forces open, even if they are welded together.',
      model: m.stopContacts,
      at: [330, -260, 62],
      apart: [0, 0, 62],
    },
    {
      id: 'curtain-a',
      name: 'Light curtain, sender',
      what: 'Sends many invisible beams across an opening where parts pass but people must not.',
      model: m.curtainPost,
      at: [-60, -250, 0],
    },
    {
      id: 'curtain-b',
      name: 'Light curtain, receiver',
      what: 'If one beam is missing, the robot stops before a hand can reach it.',
      model: m.curtainPost,
      at: [-60, 60, 0],
      turn: [0, 0, Math.PI],
    },
    {
      id: 'beams',
      name: 'Light beams',
      what: 'In reality you cannot see them. Each beam is checked many times per second.',
      model: () => {
        const s = new Solid();
        for (let i = 0; i < 13; i++) s.cyl('lampRed', 1, 276, 'y', [0, 0, 50 + i * 30], { seg: 6 });
        return s;
      },
      at: [-60, -95, 0],
    },
    {
      id: 'eye',
      name: 'Light barrier',
      what: 'One beam that is reflected back. Used for counting parts, not for protecting people.',
      model: m.photoEye,
      at: [120, -300, 0],
      turn: [0, 0, Q],
    },
    {
      id: 'reflector',
      name: 'Reflector',
      what: 'Sends the beam back exactly where it came from.',
      model: m.reflector,
      at: [120, -60, 0],
      turn: [0, 0, Q],
    },
    {
      id: 'part',
      name: 'Workpiece',
      what: 'It breaks the beams as it passes.',
      model: () => new Solid().box('wood', [64, 54, 88], [0, 0, 44], 3),
      at: [0, -170, 0],
      motion: (t) => ({ shift: [-along(t), 0, 0] }),
    },
    {
      id: 'gate-switch',
      name: 'Gate switch',
      what: 'Locks the gate while the robot moves, and reports whether it is closed.',
      model: m.gateSwitch,
      at: [-330, 60, 0],
      turn: [0, 0, -0.3],
    },
    {
      id: 'gate',
      name: 'Gate',
      what: 'The only way into the cell. The red tongue fits into the switch.',
      model: m.gateDoor,
      at: [-312, 128, 0],
      turn: [0, 0, -0.3],
      apart: [20, 60, 0],
      motion: (t) => ({ turn: [0, 0, -0.45 + 0.45 * Math.cos(t * 0.8)] }),
    },
    {
      id: 'scanner',
      name: 'Laser scanner',
      what: 'Measures distances all around it, and slows or stops the robot when a person enters the area.',
      model: m.scannerBody,
      at: [240, 220, 0],
      shell: true,
    },
    {
      id: 'mirror',
      name: 'Turning mirror',
      what: 'Sweeps the laser beam around, about 30 times per second.',
      model: m.scannerMirror,
      at: [240, 220, 84],
      apart: [0, 0, 120],
      motion: (t) => ({ turn: [0, 0, t * 5] }),
    },
  ],
};

const BELT_LEVEL = m.CONVEYOR.height - m.CONVEYOR.roller;
/** The part rides to the gate, waits there, and leaves when the gate goes down. */
const ride = (t: number) => {
  const k = t % 7;
  return k < 2.6 ? -300 + k * 150 : k < 4.4 ? 90 : Math.min(330, 90 + (k - 4.4) * 150);
};
const beltTravel = (t: number) => {
  const k = t % 7;
  const run = Math.min(k, 2.6) + Math.max(0, k - 4.4);
  return Math.floor(t / 7) * 5.2 * 150 + run * 150;
};

const conveyor: Department = {
  id: 'conveyor',
  name: 'Conveyor',
  summary:
    'Brings parts to the robot at a steady speed and stops each one at exactly the same place.',
  how: [
    'A geared motor turns the drive roller, and friction pulls the belt along.',
    'The guide rails push each part to the middle.',
    'The light barrier sees the part. The belt stops with the part against the gate.',
    'The robot does its work, the gate goes down and the belt runs again.',
  ],
  camera: { from: [800, -1050, 800], look: [20, 0, 220], apart: [20, 0, 340] },
  spread: 0.4,
  parts: [
    {
      id: 'frame',
      name: 'Frame',
      what: 'Aluminium profiles. The grooves let you clamp sensors anywhere.',
      model: m.conveyorFrame,
    },
    {
      id: 'belt',
      name: 'Belt',
      what: 'Rubber on fabric. It must be tight enough not to slip on the drive roller.',
      model: m.conveyorBelt,
      at: [0, 0, BELT_LEVEL],
      apart: [0, 0, 190],
      shell: true,
    },
    {
      id: 'belt-marks',
      name: 'Belt',
      detailOf: 'belt',
      what: '',
      model: () => {
        const s = new Solid();
        for (let i = 0; i < 5; i++) s.box('grey', [6, 170, 0.8], [-300 + i * 150, 0, 34.4], 0);
        return s;
      },
      at: [0, 0, BELT_LEVEL],
      apart: [0, 0, 190],
      motion: (t) => ({ shift: [(beltTravel(t) % 150) - 75, 0, 0] }),
    },
    {
      id: 'bed',
      name: 'Slide bed',
      what: 'A steel sheet under the belt that carries the weight of the parts.',
      model: m.beltBed,
      at: [0, 0, BELT_LEVEL],
      apart: [0, 0, 110],
    },
    {
      id: 'drive-roller',
      name: 'Drive roller',
      what: 'Turned by the motor. Belt speed is its turning speed times its circumference.',
      model: m.conveyorRoller,
      at: [380, 0, BELT_LEVEL],
      apart: [170, 0, 60],
      motion: (t) => ({ turn: [0, beltTravel(t) / m.CONVEYOR.roller, 0] }),
    },
    {
      id: 'tail-roller',
      name: 'Tension roller',
      what: 'Turns freely. Screws pull it outward to tighten the belt.',
      model: m.conveyorRoller,
      at: [-380, 0, BELT_LEVEL],
      apart: [-170, 0, 60],
      motion: (t) => ({ turn: [0, beltTravel(t) / m.CONVEYOR.roller, 0] }),
    },
    {
      id: 'motor',
      name: 'Geared motor',
      what: 'A simple motor with a gearbox. The controller starts and stops it.',
      model: m.gearMotor,
      at: [380, -170, BELT_LEVEL],
      apart: [170, -120, 0],
    },
    {
      id: 'rails',
      name: 'Guide rails',
      what: 'Keep the parts in the middle, so the robot finds them where it expects them.',
      model: m.guideRails,
      at: [0, 0, BELT_LEVEL],
      apart: [0, 0, 310],
    },
    {
      id: 'sensor',
      name: 'Light barrier',
      what: 'Reports the part just before it reaches the gate.',
      model: m.beltSensor,
      at: [60, 0, BELT_LEVEL],
      apart: [0, 0, 400],
      opens: 'safety',
    },
    {
      id: 'gate',
      name: 'Stop gate',
      what: 'An air cylinder lifts it between two parts. It holds the part still while the robot works.',
      model: m.stopGate,
      at: [132, 0, BELT_LEVEL + 36],
      apart: [60, 0, 400],
      motion: (t) => {
        const k = t % 7;
        const down = k > 4.2 && k < 6.2;
        return { shift: [0, 0, down ? -46 : 0] };
      },
    },
    {
      id: 'part',
      name: 'Workpiece',
      what: 'Rides on the belt without touching anything else.',
      model: m.testPart,
      at: [0, 0, BELT_LEVEL + 35],
      apart: [0, 0, 400],
      motion: (t) => ({ shift: [ride(t), 0, 0] }),
    },
  ],
};

export const DEPARTMENTS: Department[] = [
  system,
  arm,
  drive,
  gripper,
  controller,
  safety,
  conveyor,
];

export const department = (id: string | null): Department =>
  DEPARTMENTS.find((d) => d.id === id) ?? DEPARTMENTS[0];
