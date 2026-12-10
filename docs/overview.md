# Overview

## What the system is

A digital twin is a software copy of a physical system that behaves like it. This project is a
digital twin of a small industrial robot cell: the robot arms, their gripper, the stands,
conveyors, pallets and bins around them, and the controller that drives the arms.

It is built as an **engineering workstation** in the browser. The screen looks and works like a
robot programming station: a top bar with the operating mode and E-stop, jog controls on the
left, a 3D view in the middle, a live engineering monitor on the right, and job tabs with an
event log at the bottom.

## What it can do

| Area               | Capabilities                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| Robot              | Six revolute joints with limits, forward kinematics, live TCP pose, joint speeds and limit use  |
| Jogging            | Joint jog (step or hold), Cartesian jog in base or tool frame, move to a typed pose             |
| Motion             | PTP (joint) and LIN (straight-line) moves, S-curve or trapezoid profiles, speed override 5–100% |
| Inverse kinematics | Damped least squares with joint-limit clamping and clear failure reasons                        |
| Teaching           | Save points, touch up, reorder, PTP/LIN per instruction, run and step programs                  |
| Program library    | Rectangle, Weld seam (weave), Glue bead (circle), Inspection sweep                              |
| Gripper            | Two-finger gripper that grasps a part, carries it and puts it down on the surface below         |
| Scenarios          | Pick and place (1 arm), Conveyor sorting (1 arm), Handover (2 arms), Conveyor line (3 arms)     |
| Conveyors          | Moving belts, feeder, queueing, end stops, inspection gate, pallets and reject bins             |
| Multi-robot        | Up to three robots in one cell, zone interlock, robot-to-robot collision checks                 |
| Safety             | Latched E-stop, sphere-based collision checking, fault catalogue, fault injection               |
| Analysis           | Workspace envelope, reach used, manipulability, motion graphs, cycle times, line counters       |
| Layout             | Hideable panels, Focus view (F key), camera presets, trace, path and frame overlays             |

## Who it is for

- **Students and trainees** learning robot kinematics, jogging, teaching and programming
  without a real robot.
- **Engineers** sketching a cell layout and checking reach, cycle time and collisions.
- **Developers** who want a clear, tested robot simulation engine in TypeScript to build on.

## What it is not

- Not a replica of a real robot model, and not affiliated with any robot manufacturer.
- Not a certified safety system. E-stop, interlocks and collision checks only exist in the
  simulation.
- Not a physics engine. Parts do not fall, slide or tip; a released part settles upright on the
  highest surface beneath it.
- Not connected to real hardware. There is no PLC or robot controller interface (yet).

## Technology

| Layer                | Technology                                      |
| -------------------- | ----------------------------------------------- |
| Language             | TypeScript (strict)                             |
| User interface       | React 19                                        |
| 3D rendering         | Three.js through React Three Fiber and drei     |
| State                | Zustand                                         |
| Build and dev server | Vite                                            |
| Tests                | Vitest (138 tests)                              |
| Lint and format      | ESLint and Prettier                             |
| CI                   | GitHub Actions: lint, test, build on every push |

The simulation engine (`src/simulation/`) is plain TypeScript with no React or Three.js, so it can
be tested on its own and reused elsewhere.

## Version history

| Version  | Content                                                                            |
| -------- | ---------------------------------------------------------------------------------- |
| M1       | 3D robot, joint control, forward kinematics, limits, inspector, gripper            |
| M2       | Inverse kinematics, Cartesian jog, move to pose                                    |
| M3       | PTP and LIN motion, S-curve profiles, teach points and programs                    |
| M4       | Pick-and-place workcell, grasp and release, 10-step sequence                       |
| Panels   | Hideable panels and Focus view                                                     |
| M5       | Collision checking, faults and fault injection, workspace view, motion graphs      |
| M6 (0.6) | Multi-robot cell, two-robot handover, zone interlock                               |
| 0.7.0    | Conveyors, conveyor sorting and three-arm line, program library, top-bar Cell menu |
| 0.7.1    | Shorter top-bar subtitle                                                           |
