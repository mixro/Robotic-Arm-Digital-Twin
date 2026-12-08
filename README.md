# Robotic Arm Digital Twin

A browser-based engineering workstation for an illustrative six-axis industrial robot arm, built
with Vite, React, TypeScript, Three.js (React Three Fiber) and Zustand.

![Workstation](docs/images/workstation.png)

> The robot is an **original, illustrative model** with approximate KR 6 R700-2-class
> dimensions (about 725 mm wrist-centre reach). It is not a replica of any manufacturer's robot.
> Joint limits, speeds and accelerations are demonstration values.

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # kinematics, limits, trajectory and controller tests
npm run build      # type-check and production build
npm run lint
```

Requires Node 20 or newer.

## What works now (Milestone 1)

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
  simulation/           pure TypeScript engine (no React, no Three.js)
    kinematics/         forward kinematics, joint limits
    trajectory/         synchronised trapezoidal joint moves
    motion/             command validation and operating-state machine
    clock/              fixed-step (1 ms) simulation clock
  store/                Zustand stores (robot state, UI state)
  three/                scene, robot model, gripper, overlays
  features/             status bar, control panel, engineering monitor, event log
tests/                  Vitest unit tests
```

## Roadmap

| Milestone | Scope | Status |
| --- | --- | --- |
| M1 | Realistic 3D robot, joint control, FK, limits, inspector, gripper | Done |
| M2 | Inverse kinematics, Cartesian jog, workspace limits | Next |
| M3 | Joint and linear Cartesian motion, S-curve profiles, waypoints | Planned |
| M4 | Pick-and-place workcell, object attachment, sequences | Planned |
| M5 | Fault injection, collision checking, workspace view, motion graphs | Planned |
| M6 | Multiple robots in a shared cell | Planned |

The visual model is made of primitives (the hybrid approach). A licensed or custom CAD/GLB model
can replace `links[].visuals` later without changing the kinematics or the controller.
