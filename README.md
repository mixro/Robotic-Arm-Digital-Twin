# Robotic Arm Digital Twin

A browser-based engineering workstation for an illustrative six-axis industrial robot arm, built
with Vite, React, TypeScript, Three.js (React Three Fiber) and Zustand.

![Workstation](docs/images/workstation.png)

> The robot is an **original, illustrative model** with approximate KR 6 R700-2-class
> dimensions (about 725 mm wrist-centre reach). It is not a replica of any manufacturer's robot.
> Joint limits, speeds and accelerations are demonstration values.

## Documentation

Full system documentation is in [docs/](docs/README.md): [getting started](docs/getting-started.md),
[learning with the platform](docs/learning.md), [user guide](docs/user-guide.md), [cells and scenarios](docs/scenarios.md),
[writing your own instructions](docs/instructions.md),
[teaching and programs](docs/programs.md), [safety and faults](docs/safety-and-faults.md),
[reference](docs/reference.md), [architecture](docs/architecture.md),
[development guide](docs/development.md) and [troubleshooting](docs/troubleshooting.md).

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # kinematics, motion, pick-and-place, safety and multi-robot tests
npm run build      # type-check and production build
npm run lint
```

Requires Node 20 or newer.

## What works now

### v0.9: a platform for learning

![Simulation lab](docs/images/lab.png)

- **Side menu in groups**: Learn, Operate, Programming and Analyse
- **Learn page**: how the system works, and how to use the platform to simulate and explore
- **System explorer**: the whole system and six departments (arm, joint drive, gripper, controller,
  sensors and safety, conveyor) in 3D. Take them apart, turn on X-ray and watch them work
- **Simulation lab**: ten guided experiments on the live simulation, with measured results, CSV
  export and a question at the end
- **Realistic 3D**: cast and machined robot parts with motors and gears inside (X-ray), a hall with
  fence, cabinets and stack lights, detailed machines and conveyors, and welding light and smoke

### v0.8: one to ten arms, and your own instructions

![Ten arms building cars](docs/images/car-assembly-10.png)

- **1 to 10 arms**, each with at least four activities: pick and place, stacking, pallets, relays,
  machine tending, welding, painting, circuit boards, engines, batteries and, for every number of
  arms, car assembly. Choose both in the top bar
- **Instructions tab**: write what each robot should do in plain lines (`PICK cube`,
  `PLACE stand-b`), check it while typing, run, step, save, export and import. Robots work side by
  side and wait for each other with signals. Every activity can be opened and edited this way
- Six tools: two-finger gripper, suction cup, welding torch, spray gun, screwdriver and camera

### v0.7: conveyors, production lines and a program library

- **Cells**: 1 arm · Pick and place, 1 arm · Conveyor sorting, 2 arms · Handover, 3 arms · Conveyor line
- **Conveyor sorting (1 arm)**: a feeder puts parts on an infeed belt (blue good, red reject).
  Robot A picks each part at the end stop, stacks good parts on a 3 x 2 x 2 pallet and drops
  rejects in a bin. Full pallets are swapped and the bin is emptied automatically
- **Conveyor line (3 arms)**: Robot A sorts off the infeed onto a transfer belt, Robot C
  inspects every part at a gate (camera dwell, then the gate opens, green mark on the part),
  Robot B palletizes at the end of the line
- Line panel (Scenario tab): start/stop, counters (fed, good, rejected, inspected, pallets,
  parts per minute), pallet and bin fill, and each robot's role and current task
- Parts stack on each other when released; belts stop with Stop and E-stop
- Program library in the Program tab: Rectangle, Weld seam (weave), Glue bead (circle),
  Inspection sweep

### Milestone 6: multi-robot cell

- The app opens on the two-robot handover cell: Robot B stands 1100 mm away facing Robot A.
  Switch cells with the arms and activity menus in the top bar. The status bar shows the version
- Handover job: Robot A brings the cube from Stand A to the shared handover table, Robot B
  takes it on to Stand B; the next cycle goes back the other way. Run one cycle or run
  continuously. Both robots' sequences are shown side by side
- Zone interlock: steps at the shared table must own its zone first, so a robot waits
  ("waiting for Handover table, Robot A is inside") until the other has retracted
- Robot-to-robot collision checking on every 1 ms step stops both robots with E-101
- Cell-wide mode switch, speed, Pause/Stop, E-stop and Reset; select a robot in the status bar
  (or click it in 3D) to jog it, inspect it and see its monitor and graphs; one merged event log

### Milestone 5: safety, faults, workspace and motion graphs

- Collision checking: every link, the gripper and a held part are covered by spheres and tested
  against the floor, the stands and the robot's own links. Planned PTP and LIN paths are
  checked before they start ("Path blocked at 45%: Two-finger gripper would hit Stand A"),
  and live motion (jogging included) stops with fault E-101 just before contact. Moving out of
  a contact is allowed; checking can be switched off in the Faults tab
- Fault state with codes, details and remedies, a red banner over the 3D view, and Reset to
  acknowledge. Faults can be injected for testing: E-210 encoder loss (immediate), E-220
  following error (when the joint next moves), W-310 motor over-temperature (warning, speed
  derated to 25%), E-410 part slip (while carrying). A fault during pick-and-place stops the
  sequence at that step
- Workspace view: the wrist-centre working envelope in the arm's plane (turns with J1) and the
  reach arc over J1's range; the monitor shows how much of the reach is in use
- Motion graphs: joint position, velocity or acceleration over the last 10 s, per-joint
  toggles, limit lines for a single joint, hover readout, freeze, and peak use against limits

### Workspace layout

- The buttons at the top left of the 3D view (Controls, Jobs & log, Monitor) hide or show the
  left, bottom and right panels, and the 3D view takes the freed space. Focus view (or the F
  key) hides them all at once. The layout is remembered in the browser

### Milestone 4: pick-and-place workcell

- Workcell with two stands and a 40 mm, 0.2 kg cube (`data/workcells/pick-place-cell.ts`)
- Gripper physics: closing near a part stops the fingers on it and attaches it to the TCP;
  opening releases it onto the surface below (stand top or floor), upright; the payload shows
  in the monitor. This also works by hand in Manual mode (jog, close, carry, open)
- Pick-and-place sequence of 10 steps: Initialize, Move above part, Approach, Grip and attach,
  Lift, Move to destination, Lower, Release and detach, Retract, Return home. Vertical moves
  are LIN, transfers are PTP
- Run (Auto/Simulation), Step (also Teach), Pause, Resume, Stop, Reset cell; per-step status,
  cycle time, cycle count and TCP path length. Each cycle is planned from where the cube is, so
  repeated runs move it back and forth between the stands
- Clear failures: a grip that closes on nothing, a blocked straight line or a cube left off the
  stands stops the sequence with the step and the reason

### Milestone 3: motion control and trajectories

- PTP (joint-space) and LIN (straight-line) moves with S-curve or trapezoidal velocity profiles
- Every move respects joint velocity and acceleration limits; LIN moves also respect Cartesian
  speed limits and are checked along the whole path before they start (stretched if a joint
  would go too fast near a singularity, refused if the line leaves the workspace)
- Teach mode: save points, touch them up, reorder, switch PTP/LIN, delete
- Program execution: Run (Auto/Simulation), Step (also in Teach), Pause, Resume, Stop, with
  cycle time and TCP path length; a sample rectangle program is loaded at start
- Dashed preview of the planned TCP path and labelled waypoint frames in 3D
- Move to a typed pose as PTP or LIN

### Milestone 2: inverse kinematics

- Analytic geometric Jacobian and manipulability (distance from a singularity) shown live
- Damped least-squares IK seeded from the current pose, clamped to joint limits, with a reason
  when it fails: outside the workspace, blocked by a joint limit, or no convergence (singularity)
- Cartesian jog X/Y/Z and A/B/C in the base or tool frame: tap for a step, hold for a
  straight-line jog that stops at the workspace edge or when a joint would exceed its speed
- Move to a typed TCP pose (X, Y, Z mm and A, B, C deg)

### Milestone 1: the robot

- Articulated six-axis arm built from one `RobotDefinition` with a proper joint hierarchy
- J1 to J6 sliders, step jog and hold-to-jog, all limited to the joint ranges
- Forward kinematics with live TCP X/Y/Z (mm) and A/B/C (deg) readout
- Home, Ready and Zero poses using a synchronised trapezoidal joint move with speed override
- Joint table with velocity and limit usage, wrist-singularity warning near J5 = 0°
- Click-to-inspect component cards for every link
- Two-finger parallel gripper with open and close
- Operating modes (Manual, Teach, Auto, Simulation), Pause/Resume/Stop and a latched E-stop
  that needs an explicit Reset
- Floor grid, base-frame axes, TCP marker, TCP trace, joint-frame overlay, camera presets
- Event log of every command, refusal and state change

## Architecture

Every control sends a typed `RobotCommand` to one motion controller. Only the controller changes
robot state; the 3D view and the panels only read it. See [docs/architecture.md](docs/architecture.md).

```
src/
  data/robots/          RobotDefinition: joints, limits, link visuals, poses
  data/activities/      activities for 1 to 10 arms
  data/workcells/       stations and parts; cell layouts (robots, shared stations, job)
  simulation/           pure TypeScript engine (no React, no Three.js)
    kinematics/         forward and inverse kinematics, Jacobian, limits, workspace
    trajectory/         S-curve and trapezoid profiles, joint (PTP) and linear (LIN) moves
    motion/             commands, operating-state machine, teach points and programs
    workcell/           parts, grasp/release, pick-and-place sequence planning
    safety/             sphere-based collision checking, fault catalogue
    script/             instruction language, planning and runner
    cell/               multi-robot cell: shared world, zone interlock, handover job,
                        conveyor line (belts, feeder, sort/inspect/palletize roles)
    clock/              fixed-step (1 ms) simulation clock
  store/                Zustand stores (robot state, UI state)
  three/                scene, robot model, gripper, overlays
  features/             side menu, panels of the workstation, and the learning pages
                        (learn, explorer, lab)
tests/                  Vitest unit tests
```

## Roadmap

| Milestone | Scope                                                                        | Status |
| --------- | ---------------------------------------------------------------------------- | ------ |
| M1        | Realistic 3D robot, joint control, FK, limits, inspector, gripper            | Done   |
| M2        | Inverse kinematics, Cartesian jog, move to pose                              | Done   |
| M3        | Joint and linear Cartesian motion, S-curve profiles, waypoints               | Done   |
| M4        | Pick-and-place workcell, object attachment, sequences                        | Done   |
| M5        | Fault injection, collision checking, workspace view, motion graphs           | Done   |
| M6        | Multiple robots in a shared cell                                             | Done   |
| 0.7       | Conveyors, 1-arm sorting and 3-arm line, program library, top-bar Cell menu  | Done   |
| 0.8       | 1 to 10 arms with 41 activities, tools, instructions written by the user     | Done   |
| 0.9       | Learn page, System explorer, Simulation lab, realistic 3D, grouped side menu | Done   |

The robot is modelled in code (`src/three/model/arm.ts`). A licensed or custom CAD/GLB model can
replace it later without changing the kinematics or the controller.
