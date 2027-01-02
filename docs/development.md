# Development guide

## Setup

```bash
npm install
npm run dev
```

Node 20 or newer. The editor setup is up to you; the project uses strict TypeScript, ESLint
(with React Hooks rules) and Prettier (100-column lines).

## Project structure

```
src/
  app/App.tsx               page layout and panel visibility
  data/
    robots/                 RobotDefinition of the illustrative arm (joints, links, gripper, poses)
    workcells/              stations, parts and cell layouts (pick-place, handover, line cells)
    activities/             activities for 1 to 10 arms and the builders that lay them out
    programs/               demo rectangle and the program library
    scripts/                example instructions
  simulation/               engine: plain TypeScript, no React or Three.js
    kinematics/             FK, IK, Jacobian, limits, workspace envelope
    trajectory/             motion profiles, PTP and LIN planning
    motion/                 RobotController, commands, programs
    workcell/               parts, grasp and release, sequence planners
    safety/                 collision checking and the fault catalogue
    cell/                   Cell (multi-robot), shared world and zones, ProductionLine
    script/                 instruction language, planning and runner
    clock/                  fixed-step clock
  store/                    Zustand stores and hooks (robot state, UI state, history)
  three/                    3D scene: robots, gripper, workcell, overlays, camera
  features/                 UI panels (status bar, controls, monitor, tabs, scenario panels)
  components/ui/            shared UI pieces
  types/                    shared types (robot, workcell)
  utils/                    math (Mat4, Euler, quaternions) and units
  version.ts                version shown in the top bar
tests/                      Vitest tests, one file per area
docs/                       this documentation
```

Rule of thumb: put behaviour in `simulation/` (and test it there), keep `features/` and `three/`
as thin views over the store.

## Tests

```bash
npm test                    # all tests once
npx vitest run tests/line.test.ts   # one file
npm run test:watch
```

| File                                              | Covers                                                            |
| ------------------------------------------------- | ----------------------------------------------------------------- |
| `fk.test.ts`, `fk-renderer.test.ts`               | Forward kinematics; renderer matches FK                           |
| `limits.test.ts`                                  | Joint limits                                                      |
| `ik.test.ts`, `cartesian.test.ts`                 | IK and Cartesian jogging                                          |
| `trajectory.test.ts`, `motion-m3.test.ts`         | Profiles, PTP, LIN, programs                                      |
| `controller.test.ts`                              | Modes, states, E-stop                                             |
| `pick-place.test.ts`                              | Workcell geometry, gripping, the 10-step sequence                 |
| `safety.test.ts`                                  | Collisions and faults                                             |
| `multi-robot.test.ts`                             | Cell, placement, zones, handover job                              |
| `line.test.ts`                                    | Belts, feeder, sorting, 3-arm line, Stop/E-stop, program library  |
| `explorer.test.ts`, `planar.test.ts`              | Parts of the System explorer, the two-joint arm of the Learn page |
| `lab.test.ts`                                     | Every lab experiment played through from start to finish          |
| `script.test.ts`, `script-edit.test.ts`           | Instruction language, runner, builder edits                       |
| `activities-1.test.ts` to `activities-10.test.ts` | Every activity runs to its end with every part in place           |

Many tests simulate whole cycles at 1 ms steps, so the test timeout is 30 s
(`vite.config.ts`). The activity tests are split by number of arms so
they run in parallel. The full suite takes about a minute locally.

## Checks before pushing

```bash
npx prettier --write src tests
npm run typecheck && npm run lint && npm test && npm run build
```

GitHub Actions (`.github/workflows/ci.yml`) runs lint, tests and build on every push to `main`
and `development` and on pull requests.

## Branches and releases

The repository uses exactly two long-lived branches. Do not create others.

| Branch        | Purpose                                                           |
| ------------- | ----------------------------------------------------------------- |
| `main`        | Released, working versions                                        |
| `development` | Work in progress and documentation, merged into `main` when ready |

To release: bump the version in **both** `package.json` and `src/version.ts` (the top bar shows
it), update the README and these docs, make sure CI is green on `development`, then merge
`development` into `main`.

## How to...

### Add a cell

1. Create the layout in `src/data/workcells/` (see `line-cells.ts` or `handover-cell.ts`). Use
   world coordinates; robot yaw must be 0, 90, 180 or 270.
2. Add it to `CELL_LAYOUTS` in `handover-cell.ts`. The top-bar menu groups it by
   `robots.length` automatically, and the camera frames it from its bounds.
3. For a `'line'` job, add `conveyors` (and make each a station with `conveyorStation()`), a
   `feeder` and a `roles` entry for each robot.
4. Check reach: every pick and place point must be within about 600 mm of the robot base at
   the working height. Run the line in a test for a minute of simulated time and assert that
   `lineSnapshot().error` is null (see `tests/line.test.ts`).

### Add an activity

1. Add an entry to the file for its number of arms in `src/data/activities/`. For a line, call
   `lineCell()` with a product type and, per stop, the work of the robot on each side:

   ```ts
   lineCell({
     id: 'car-2',
     name: 'Car assembly',
     description: 'Two arms fit doors and wheels to two cars.',
     product: CAR,
     count: 2,
     stops: [[job.doorRight, job.doorLeft]],
   });
   ```

   Common jobs are in `jobs.ts`; part and product types are in `parts.ts`. For anything the
   builders do not cover, write a `CellLayout` with `job: 'script'` and a `script` text.

2. The `activities-N.test.ts` file for that number of arms picks it up by itself: it runs the
   activity to the end and checks that every part is in place.

### Add an instruction

Add the keyword and its parsing in `simulation/script/language.ts`, its plan in `plans.ts` (or its
handling in `runner.ts` if it does not move a robot), a line in `InstructionHelp.tsx`, a form in
`InstructionBuilder.tsx`, and a row in [instructions.md](instructions.md).

### Add a robot role

Extend `RobotRole` in `src/types/workcell.ts`, then add a branch in `ProductionLine.assign()`
that decides when the role has work and builds a plan with `planTransfer()`,
`planInspection()` or a new planner returning a `ScenarioPlan`. Steps can be `move`, `home`,
`gripper`, `wait` or `mark`. Show its label in `roleLabel()`.

### Add a program to the library

Add an entry to `PROGRAM_LIBRARY` in `src/data/programs/library.ts`: points in the robot base
frame (mm, A/B/C in degrees, B = 90 for tool down) and a list of `{ point, motion }`. The
library test checks that every point is reachable.

### Add a fault

Add the kind to `FaultKind` and its entry (code, severity, title, remedy, trigger,
description) to `FAULTS` in `src/simulation/safety/faults.ts`. If it is injectable, add it to
`InjectableFault` and to the list in `FaultsPanel.tsx`, and handle its trigger in the
controller's supervision step.

### Add a lab experiment

Add an entry to `EXPERIMENTS` in `src/features/lab/experiments.ts`: the cell, the controls, the steps
with their `done` conditions, the result columns and one question with a single right answer. If a
step needs something new, record it in `tracker.ts`. Then play it through in `tests/lab.test.ts`.

### Add a department or part to the System explorer

Model the part in `src/three/model/systems.ts` with the solid kit, and list it in
`src/features/explorer/departments.ts` with its text and its `apart` offset.

### Replace the robot visuals with a CAD model

Each link is modelled in code in `three/model/arm.ts`, with the small shape kit in
`three/model/solid.ts` (boxes, turned parts, plates, bolts, motors, cables). A GLB per link can
replace them in `three/LinkVisual.tsx` without touching kinematics or the controller, as
long as each link's mesh is modelled in that link's frame (translate by the joint offset, then
rotate about the joint axis). Keep the model clearly illustrative unless you have the rights to
a manufacturer's CAD.

### Check the UI in a headless browser

Build and serve (`npm run build && npm run preview`), then drive it with Puppeteer or
Playwright. Wait for `domcontentloaded` rather than network idle (web fonts may keep the
network busy), and give WebGL a software renderer in headless Chrome
(`--use-angle=swiftshader`).
