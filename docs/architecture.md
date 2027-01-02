# Architecture

## Data flow

```
Jog controls ─┐
Teach (M3)  ──┼─> RobotCommand ─> RobotController ─> robotStore (Zustand) ─┬─> 3D renderer (useFrame)
Scenarios(M4)─┘     dispatch()     validate, plan,      q, qd, tcp, state   └─> panels (15 Hz throttle)
                                   tick() at 1 kHz
```

In multi-robot cells a `Cell` sits between the store and the controllers: it ticks them all,
checks robot-to-robot collisions and runs the cell job. The conveyor line supervisor hands
tasks to the controllers through `runPlan()`, which uses the same checks as commands.

1. A UI control calls `dispatch(command)` (through `useCommand`, which shows refusals as a toast).
2. `RobotController` checks the operating mode, the E-stop latch and the joint limits.
3. Accepted moves become a `JointMotionPlan` (synchronised trapezoid within velocity and
   acceleration limits, scaled by the speed override).
4. The fixed-step clock advances the controller in 1 ms steps each rendered frame.
5. The store recomputes forward kinematics and publishes the new snapshot.
6. `RobotModel` writes joint angles onto the scene graph inside `useFrame`; panels poll the
   store at about 15 Hz, so React does not re-render at the simulation rate.

## Frames and units

- Robot base frame: Z up, X forward. Definition in millimetres and degrees; engine in radians.
- The scene root (`RobotScene`) is the only place that converts to Three.js Y-up metres
  (rotate -90° about X, scale 0.001).
- Each joint is "translate by `parentOffset`, then rotate about `axis`". Forward kinematics and
  the renderer (`three/jointChain.ts`) use the same rule; `tests/fk-renderer.test.ts` checks
  that the rendered TCP equals the computed TCP for random poses.

## Controller states

`ready -> moving -> ready`, `moving <-> paused`, any state `-> estop`, `estop -(RESET)-> ready`.
E-stop discards the active motion and refuses motion commands until it is reset. This is a
software demonstration of safety behaviour, not a certified safety function.

## Robot geometry (illustrative)

| Joint | Offset from parent (mm) | Axis | Range (deg) | Max speed (deg/s) |
| ----- | ----------------------- | ---- | ----------- | ----------------- |
| J1    | (0, 0, 0)               | Z    | -170 to 170 | 360               |
| J2    | (25, 0, 400)            | Y    | -100 to 140 | 300               |
| J3    | (0, 0, 335)             | Y    | -120 to 155 | 360               |
| J4    | (0, 0, 25)              | X    | -185 to 185 | 380               |
| J5    | (365, 0, 0)             | Y    | -120 to 120 | 390               |
| J6    | (80, 0, 0)              | X    | -350 to 350 | 615               |
| TCP   | (130, 0, 0) from flange |      |             |                   |

Values are approximate and for demonstration; verify against the manufacturer's datasheet before
treating the model as accurate.

## Inverse kinematics (Milestone 2)

- `kinematics/jacobian.ts`: geometric Jacobian from the joint frames (J_v = z_i x (p_tcp - p_i),
  J_w = z_i) and Yoshikawa manipulability sqrt(det(J J^T)).
- `kinematics/ik.ts`: damped least squares, dq = J^T (J J^T + lambda^2 I)^-1 e, with extra damping
  near singularities, step size capped at 8° per iteration and every iterate clamped to the joint
  limits. Seeded from the current pose so the arm keeps its elbow and wrist configuration.
  Tolerances: 0.1 mm and 0.05°. Failures are classified with a wrist-centre reachability check.
- Step jogs and Move to pose solve IK once, then run a synchronised joint move (the TCP path is
  not straight until Milestone 3 adds linear moves). Hold-to-jog moves a Cartesian setpoint at
  100 mm/s or 30°/s (times the override) and tracks it with IK every 1 ms step, so the TCP moves
  in a straight line; it stops if IK fails or a joint would exceed its velocity limit.
- A/B/C readouts are ZYX Euler angles. At B = ±90° (tool straight down) A and C are coupled, so
  different A/C pairs describe the same orientation.

## Motion control (Milestone 3)

- `trajectory/profiles.ts`: normalised profiles s(u). Trapezoid (constant acceleration) and
  S-curve (sinusoidal acceleration ramps: continuous acceleration, bounded jerk, twice the peak
  acceleration for the same duration, accounted for in `minimumDuration`).
- PTP: all joints follow the same s(u) and finish together; duration is the smallest that keeps
  every joint within its velocity and acceleration limits times the override.
- LIN (`trajectory/linear.ts`): position interpolated linearly, orientation by quaternion slerp,
  driven by the same profile. Before starting, the path is solved at 60 points; a point with no
  IK solution refuses the move, and large joint changes between points stretch the duration so
  no joint exceeds its speed. While running, IK tracks the setpoint every 1 ms step with tight
  tolerances (0.0005 mm) so the joints move on every step.
- Programs (`motion/program.ts`): waypoints store the taught joint configuration and TCP pose.
  PTP instructions go to the joint configuration; LIN instructions go to the pose. Run needs
  Auto or Simulation mode; Step also works in Teach. Stop keeps the program counter; E-stop
  aborts the program.

## Pick-and-place workcell (Milestone 4)

- `types/workcell.ts` and `data/workcells/pick-place-cell.ts` describe stations (footprint and
  height) and parts (cube size, mass, start station) in the robot frame.
- `simulation/workcell/objects.ts` keeps each part as a resting world pose, or, while held, as a
  fixed transform relative to the TCP (`grasp = inverse(tcp) * part`). The rendered part pose is
  `tcp * grasp`, so a held part follows every motion exactly with no extra state.
- Gripping is owned by the controller. Closing looks for a free part whose centre is within
  `graspToleranceMm` of the TCP; the fingers stop at the part width and the part is attached
  when they arrive. Opening detaches it and settles it upright on the highest surface under its
  centre (a stand top or the floor); a drop of more than 5 mm is logged as a warning.
- `simulation/workcell/pickPlace.ts` plans one cycle from the part's current station to the
  other one: tool pointing down, LIN for the vertical approach, lift, lower and retract, PTP
  for the transfers. The controller runs the steps as a sequencer: a move step completes when
  the motion ends, a gripper step when the fingers arrive, and a grip step fails if nothing was
  gripped. Run, Step, Pause, Resume, Stop and E-stop follow the same rules as programs, and a
  program and the sequence never run at the same time.

## Safety: collisions and faults (Milestone 5)

- `safety/collision.ts` covers each link's collision capsules and boxes with spheres (in the
  link frame, cached per robot). A check places them with FK and tests them against the floor
  (z = 0), each station's box, the held part (rigid with the tool) and the robot's own links
  at least three joints apart. Overlap under 0.5 mm counts as touching, so a part can be set
  down on a stand.
- Before a move starts the controller checks its path: 41 joint-space samples for PTP, the LIN
  plan's IK checkpoints for LIN. During motion every 1 ms step is checked; a step that would
  overlap deeper than the step before is undone and raises E-101. Because only a deeper overlap
  faults, the robot can always be jogged out of a contact after Reset.
- `safety/faults.ts` is the fault catalogue (code, severity, title, remedy, trigger). Faults
  latch the Fault state: motion, program and sequence are stopped and every motion command is
  refused with the code until Reset. Stop does not clear a fault. Warnings (W-310) leave the
  robot running but cap the effective speed override at 25%.
- Injected faults with a trigger wait in an armed list and fire inside the same supervision
  step as collision checking: following error when the joint's speed exceeds 1°/s, part slip
  while a part is held and the robot moves.

## Workspace and graphs (Milestone 5)

- `kinematics/workspace.ts` sweeps J2 and J3 through their limits (1° steps, about 66,000 FK
  evaluations, computed once and cached) and traces the wrist-centre boundary in 2° polar bins
  around the J2 axis. The envelope is a ring (outer and inner outline) for this arm. Reach used
  is the wrist centre's position between the inner and outer boundary in its bin.
- `store/motionHistory.ts` records q, q̇ and q̈ (differenced) once per rendered frame for the
  last 10 s of simulated time, outside React state. The graph redraws a canvas from it at
  15 Hz, so recording never re-renders panels.

## Multi-robot cell (Milestone 6)

- A `CellLayout` (`data/workcells/handover-cell.ts`) lists the stations and parts in world
  coordinates, the robots with their base placement (position and a quarter-turn yaw), the
  shared stations, and the job.
- `cell/world.ts` holds what the robots share: the parts (world poses; a held part stores its
  pose relative to the holder's TCP and the holder's id), the `ZoneManager` interlock, and
  `cellInFrame`, which expresses the stations in a robot's base frame. Quarter-turn yaw keeps
  the stations axis-aligned in every frame, so each controller keeps working entirely in its
  own base frame (kinematics, planning, collision against the cell) unchanged.
- `cell/cell.ts` ticks all controllers on the same 1 ms clock, then checks every pair of robots
  in world coordinates (sphere bodies, bounding-sphere reject first). A hit undoes the last
  step of the robot that moved and faults both robots. Mode, speed, profile, Pause, Resume,
  Stop, E-stop, Reset and collision checking are cell-wide (one mode switch, one safety
  circuit); other commands go to the selected robot.
- Zone interlock: `planPickAndPlace` marks the steps that work at a shared station with its
  zone. A controller acquires the zone before starting such a step and waits (status
  "Waiting") while another robot owns it; it releases its zones when it starts a step outside
  them or finishes the cycle.
- The handover job runs the feeding robot's sequence to the table, starts the receiving
  robot's sequence once the part has been released on the table, and counts a cycle when both
  are done. The interlock, not the job, keeps the robots apart at the table.
- The store exposes the selected robot's snapshot exactly as before (so every panel works for
  any robot), plus all robots, the parts in world coordinates, and the job. The 3D view places
  each robot by its base matrix and draws the overlays in the selected robot's frame.

## Conveyor lines (v0.7)

- `data/workcells/line-cells.ts` defines the two conveyor cells. `conveyorStation()` turns each
  conveyor into a station box of the belt's size, so parts rest on it and every robot's
  collision check sees it with no extra code.
- `cell/line.ts` (`ProductionLine`) runs on top of a `Cell` whose job is `'line'`. Every 1 ms
  step, while the line runs, it:
  1. stops the line if any robot is in E-stop or Fault or its task failed;
  2. moves the belts: free parts resting on a belt (by height and footprint) advance at the belt
     speed, clamped by the end stop, by the part ahead (40 mm gap) and, for parts not yet
     inspected, by the gate;
  3. feeds a new part at the infeed start when the interval has passed and the start is clear;
  4. swaps a full pallet and empties a full bin once no robot is working there;
  5. gives each idle robot its next task by role.
- Tasks are ordinary sequences. `planTransfer()` (in `workcell/pickPlace.ts`) builds the pick
  and place steps from a pick pose and a place position in the robot's base frame, and
  `planInspection()` builds hover, dwell (`wait` step) and `mark` (sets `inspected`) steps.
  The controller's `runPlan(plan, name)` runs them with the same checks and the same step
  machine as the pick-and-place sequence, so Pause, Stop, E-stop, faults and collision checks
  all apply unchanged. A cube is symmetric, so pick and place yaw is folded into ±45° to avoid
  needless wrist turns.
- Pallet and bin slots are filled row by row, then layer by layer. On release, the controller
  passes the resting parts below as supports (`supportUnder(..., parts)`), so the second layer
  stands on the first.
- Fed parts have no start station; Clear line (`Cell.resetParts` → `ProductionLine.reset`)
  removes them and zeroes the counters. Parts are added to and removed from the shared
  `world.objects` array in place, so every controller sees the same list.
- The renderer draws parts from the store's `cellObjects` by id, re-rendering only when parts
  appear or disappear; poses are copied every frame in `useFrame`. Belt cleats move by the
  conveyor's `travelMm` from the line snapshot.
- Throughput: at 100% speed one sort or palletize task takes about 6 s and an inspection about
  4 s. The simulation of a three-robot line costs roughly 0.2 CPU seconds per simulated second.

## Instructions and activities (v0.8)

- `simulation/script/language.ts` compiles a text against a `CellLayout` into one program per
  robot plus an optional `LINE` program. It resolves every name, matches `REPEAT` with `END` and
  reports problems with line numbers, so the editor can check while the user types.
- `simulation/script/plans.ts` turns one instruction into a short `ScenarioPlan` from the robot's
  current state (which part is nearest, which slot is free, whether the tool can do it).
- `simulation/script/runner.ts` (`ScriptRunner`) runs all programs side by side on the 1 ms clock and
  hands each plan to `RobotController.runPlan()`. Limits, path checks, collision checks, zones,
  faults, Pause and E-stop therefore work as for every other job. Signals are counted per program,
  so a signal given early is not lost. When every program waits and nothing moves, the run stops
  with a deadlock message instead of hanging.
- A robot that would wait or finish over a shared station first moves away, and its zone is released
  once its tool is clear, so neighbours can enter.
- Products are parts with named points. A fitted part is stored relative to its product, so it
  travels with it. The `LINE` program moves products along the `TrackDefinition`.
- `data/activities/` holds the activities. `lineCell`, `relayCell` and `bayCell` in `build.ts` place the
  robots, racks and stations and write the activity as text in the same language, which is why
  every activity can be opened and edited.
- Cost: collision checks reject pairs of robots by bounding spheres first. The ten-arm car line
  simulates 160 s in about 12 s of CPU time.

## Store and UI

- `store/robotStore.ts` owns the one `Cell` instance and a fixed-step clock. `advance(realDt)` is
  called from the render loop; when the cell's revision changes, `derive()` publishes the
  selected robot's snapshot, all robot summaries, world-frame parts, the handover job and the
  line snapshot.
- `store/uiStore.ts` holds UI-only state: panel visibility (saved in `localStorage`), camera
  preset, overlays, the active job tab and toasts.
- `store/scriptStore.ts` keeps the drafts and saved instructions per cell in `localStorage`
  (`rdt.scripts`).
- Panels read fast-changing values through `useThrottledRobot` (10–15 Hz). The 3D view reads
  the store directly in `useFrame`, so React never re-renders at the simulation rate.
- `three/CameraRig.tsx` frames every cell from its bounds (robots with their reach and all
  stations), so presets work for any layout.

## Learning pages (v0.9)

- `store/uiStore.ts` holds the open page (`view`) and the place on it (`section`), kept in step with
  the address (`#lab/paths`). `features/navigation/items.tsx` is the one list behind the desktop
  menu, the phone bar and the phone menu. The learning pages are loaded when first opened.
- `three/model/` is a small kit for machine parts. `solid.ts` builds a part from boxes, turned
  shapes, plates and bolts and merges them per material; results are cached. `arm.ts`, `cell.ts` and
  `systems.ts` hold the parts themselves, and both the live cell and the explorer draw them.
- `features/explorer/departments.ts` describes each department as data: parts, positions when taken
  apart, motion, texts and camera. `ExplorerScene.tsx` draws any of them.
- `features/lab/experiments.ts` describes each experiment as data: cell, controls, steps, results and
  question. `tracker.ts` watches the robot store and records finished moves, jobs, stops and faults.
  Moves are measured on their planned path, so results do not depend on the frame rate. `labStore.ts`
  ticks off the steps in order.
- `timeScale` in the robot store runs several clock advances per frame. The step stays 1 ms, so the
  result is the same, only sooner. The lab uses it for the conveyor experiment.
