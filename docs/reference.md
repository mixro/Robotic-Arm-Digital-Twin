# Reference

## Frames and units

| Item                | Convention                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------- |
| Robot base frame    | Origin at the base on the floor, X forward, Y left, Z up                                      |
| World frame         | Same as Robot A's base frame. Other robots have a position and a yaw of 0°, 90°, 180° or 270° |
| Lengths             | millimetres (mm)                                                                              |
| Angles in the UI    | degrees; the engine uses radians                                                              |
| Orientation A, B, C | ZYX Euler angles: A about Z, B about Y, C about X. B = 90° points the tool down               |
| TCP                 | Tool centre point, 130 mm past the flange, between the gripper fingers                        |
| Rendering           | Three.js is Y-up in metres; only the scene root converts (rotate −90° about X, scale 0.001)   |

## Robot data (illustrative A6-700)

| Joint | Name             | Offset from parent (mm)     | Axis | Range (°)   | Max speed (°/s) | Max accel (°/s²) |
| ----- | ---------------- | --------------------------- | ---- | ----------- | --------------- | ---------------- |
| J1    | Base rotation    | (0, 0, 0)                   | Z    | −170 to 170 | 360             | 1200             |
| J2    | Shoulder         | (25, 0, 400)                | Y    | −100 to 140 | 300             | 1000             |
| J3    | Elbow            | (0, 0, 335)                 | Y    | −120 to 155 | 360             | 1200             |
| J4    | Wrist 1 · roll   | (0, 0, 25)                  | X    | −185 to 185 | 380             | 1500             |
| J5    | Wrist 2 · bend   | (365, 0, 0)                 | Y    | −120 to 120 | 390             | 1500             |
| J6    | Wrist 3 · flange | (80, 0, 0)                  | X    | −350 to 350 | 615             | 2000             |
| TCP   |                  | (130, 0, 0) from the flange |      |             |                 |                  |

| Named pose | J1..J6 (°)           |
| ---------- | -------------------- |
| Home       | 0, 10, 20, 0, 60, 0  |
| Ready      | 0, −20, 60, 0, 50, 0 |
| Zero       | 0, 0, 0, 0, 0, 0     |

Gripper: two fingers, 60 mm stroke, 150 mm/s, grasp tolerance 15 mm. Reach: about 725 mm to
the wrist centre. These are demonstration values; check a manufacturer's datasheet before
treating them as accurate for any real robot.

## Tools

| Tool               | Can do                       |
| ------------------ | ---------------------------- |
| Two-finger gripper | `PICK`, `PLACE`              |
| Suction cup        | `PICK`, `PLACE` (flat parts) |
| Welding torch      | `WELD`                       |
| Spray gun          | `PAINT`                      |
| Screwdriver        | `SCREW`                      |
| Camera             | `INSPECT`                    |

## Motion parameters

| Parameter                      | Value                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------- |
| Simulation step                | 1 ms fixed step, advanced every rendered frame (at most 0.1 s per frame)          |
| Speed override                 | 5% to 100%, default 30%; W-310 caps it at 25%                                     |
| Profiles                       | S-curve (default) or trapezoid                                                    |
| Cartesian hold-to-jog          | 100 mm/s or 30°/s times the override                                              |
| IK                             | Damped least squares, up to 150 iterations, 0.1 mm / 0.05° tolerance, 8° max step |
| LIN path check                 | 60 IK points before the move starts                                               |
| PTP path collision check       | 41 joint-space samples                                                            |
| Pick-and-place approach height | 120 mm (stand cells), 100 mm (conveyor cells)                                     |

## Operating modes and what they allow

| Action                                                | Manual                           | Teach | Auto | Simulation |
| ----------------------------------------------------- | -------------------------------- | ----- | ---- | ---------- |
| Joint / Cartesian jog                                 | ✓                                | ✓     |      |            |
| Move to pose, Home/Ready/Zero, gripper                | ✓                                | ✓     | ✓    | ✓          |
| Teach point, Touch up                                 |                                  | ✓     |      |            |
| Step program or sequence                              |                                  | ✓     | ✓    | ✓          |
| Run program, sequence, handover, line or instructions |                                  |       | ✓    | ✓          |
| Change mode                                           | only when every robot is stopped |       |      |            |

## Commands

Every control sends a typed `RobotCommand` (`src/simulation/motion/types.ts`) to the controller.
The controller answers `{ ok: true }` or `{ ok: false, reason }`. Commands marked _cell_ go to
every robot at once; the rest go to the selected robot.

| Command                                                                  | Fields                               | Purpose                                                                          |
| ------------------------------------------------------------------------ | ------------------------------------ | -------------------------------------------------------------------------------- |
| `SET_MODE` _cell_                                                        | `mode`                               | manual, teach, auto, simulation                                                  |
| `SET_SPEED` _cell_                                                       | `value` 0.05–1                       | Speed override                                                                   |
| `SET_PROFILE` _cell_                                                     | `profile`                            | scurve or trapezoid                                                              |
| `PAUSE`, `RESUME`, `STOP` _cell_                                         |                                      | Motion control                                                                   |
| `ESTOP`, `RESET` _cell_                                                  |                                      | Emergency stop and recovery                                                      |
| `SET_COLLISION_CHECK` _cell_                                             | `enabled`                            | Collision checking on/off                                                        |
| `SET_JOINT`                                                              | `joint`, `value`                     | Move one joint to an angle                                                       |
| `JOG_JOINT`                                                              | `joint`, `delta`                     | Joint step                                                                       |
| `JOG_START` / `JOG_STOP`                                                 | `joint`, `direction`                 | Hold-to-jog a joint                                                              |
| `JOG_CARTESIAN`                                                          | `axis`, `delta`, `frame`             | Cartesian step (x, y, z, rx, ry, rz; base or tool)                               |
| `CART_JOG_START`                                                         | `axis`, `direction`, `frame`         | Hold-to-jog in Cartesian space                                                   |
| `MOVE_TO_POSE`                                                           | `position`, `orientation`, `motion?` | PTP or LIN to a pose                                                             |
| `MOVE_J`                                                                 | `target`, `label?`                   | PTP to joint angles                                                              |
| `HOME`, `READY`                                                          |                                      | Named poses                                                                      |
| `GRIPPER`                                                                | `action`                             | open or close                                                                    |
| `TEACH_SAVE`, `TEACH_TOUCHUP`                                            | `instructionId`                      | Teach and touch up points                                                        |
| `PROGRAM_SET_MOTION`, `PROGRAM_MOVE`, `PROGRAM_DELETE`, `PROGRAM_SELECT` |                                      | Edit the program                                                                 |
| `PROGRAM_LOAD`                                                           | `programId`                          | Load a library program                                                           |
| `GO_TO_INSTRUCTION`                                                      | `instructionId`                      | Move to a program point                                                          |
| `RUN_PROGRAM`, `STEP_PROGRAM`                                            |                                      | Run or step the program                                                          |
| `WORKCELL_RESET`                                                         |                                      | Reset the cell's parts (the store sends it to the cell: Reset cell / Clear line) |
| `SCENARIO_RUN`                                                           | `from?`, `to?`, `restart?`           | Run the pick-and-place sequence                                                  |
| `SCENARIO_STEP`                                                          |                                      | One sequence step                                                                |
| `INJECT_FAULT`                                                           | `kind`, `joint?`                     | Fault injection                                                                  |
| `DISARM_FAULT`                                                           | `id`                                 | Remove an armed fault                                                            |

Cell-level jobs (handover, line, activities) are started with the store's `runJob(continuous)`, and
the user's instructions with `runText(source, title, { continuous, single })`. The instruction
language is described in [writing your own instructions](instructions.md).

## Data formats

### Robot definition (`src/types/robot.ts`)

`RobotDefinition` has an `id`, `name`, `disclaimer`, `joints` (offset, axis, limits, speed,
acceleration), `links` (visual primitives and collision shapes), `tcpOffset`, `gripper`
(stroke, speed) and named `poses`.

### Cell layout (`src/types/workcell.ts`)

```ts
interface CellLayout {
  id: string;
  name: string; // shown in the Cell menu
  description: string;
  workcell: {
    stations: StationDefinition[]; // world coordinates
    objects: WorkObjectDefinition[]; // parts that start on a station
    approachHeightMm: number;
    graspToleranceMm: number;
  };
  robots: { id; name; position: [x, y]; yawDeg: 0 | 90 | 180 | 270; tool?; home?; role? }[];
  sharedStations: string[]; // stations that need the zone interlock
  job: 'pick-place' | 'handover' | 'line' | 'script';
  conveyors?: ConveyorDefinition[];
  feeder?: FeederDefinition;
  roles?: Record<robotId, RobotRole>;
  script?: string; // the activity, in the instruction language
  track?: TrackDefinition; // carries products from stop to stop
}
```

| Type                   | Fields                                                                                                                                                                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `StationDefinition`    | `id`, `name`, `center` [x, y], `size` [w, d, h], `kind` (stand, table, pallet, bin, conveyor, rack, machine, stop), `slots` {cols, rows, pitchMm, layers} for pallets and bins                                           |
| `ConveyorDefinition`   | `id`, `name`, `from`, `to` (axis-aligned), `widthMm`, `heightMm`, `speedMmS`, `gateMm?`                                                                                                                                  |
| `FeederDefinition`     | `conveyor`, `intervalS`, `pattern` (good/reject list), `sizeMm`, `massKg`                                                                                                                                                |
| `RobotRole`            | `sort` {pick, good: {conveyor} or {pallet}, reject}, `palletize` {pick, pallet}, `inspect` {conveyor}                                                                                                                    |
| `WorkObjectDefinition` | `id`, `name`, `sizeMm`, `massKg`, `color`, `startStation`, `kind?`, `type?` (e.g. wheel), `dims?`, `shape?`, `startOffset?`, `startFitted?`, `paintable?`, `product?` (named points where parts are fitted or worked on) |
| `TrackDefinition`      | `stops` (station ids in order), `entryX`, `exitX`, `y`, `speedMmS`                                                                                                                                                       |

### Library program (`src/data/programs/library.ts`)

```ts
interface LibraryProgram {
  id: string;
  name: string;
  description: string;
  points: { name; position?: [x, y, z]; orientation?: [A, B, C]; pose?: 'home' }[];
  program: { point: string; motion: 'PTP' | 'LIN' }[];
}
```

## Event log message prefixes

| Prefix         | Source                                           |
| -------------- | ------------------------------------------------ |
| `Robot A: ...` | A robot's controller (multi-robot cells only)    |
| `Line: ...`    | The conveyor line supervisor                     |
| `Refused: ...` | A command that was not accepted, with the reason |
