# Getting started

## Requirements

- Node.js 20 or newer, with npm
- A desktop browser with WebGL (Chrome, Edge, Firefox or Safari, recent versions)
- A screen of at least 1280 x 720 is recommended; panels can be hidden on smaller screens

## Install and run

```bash
git clone https://github.com/mixro/Robotic-Arm-Digital-Twin.git
cd Robotic-Arm-Digital-Twin
npm install
npm run dev
```

Open the address Vite prints, usually <http://localhost:5173>.

Other commands:

| Command              | What it does                                            |
| -------------------- | ------------------------------------------------------- |
| `npm run dev`        | Development server with hot reload                      |
| `npm run build`      | Type-check and build the production bundle into `dist/` |
| `npm run preview`    | Serve the production build locally                      |
| `npm test`           | Run all unit tests once                                 |
| `npm run test:watch` | Run tests on every change                               |
| `npm run typecheck`  | TypeScript check only                                   |
| `npm run lint`       | ESLint                                                  |
| `npm run format`     | Prettier on the whole project                           |

The production build in `dist/` is a static site. It can be hosted on any static web host
(GitHub Pages, Netlify, an internal web server) with no server code.

## First five minutes

New to robots? Open **Learn** in the side menu, then the **Simulation lab**
([learning with the platform](learning.md)). To go straight to the workstation:

1. **Look around.** The app opens on the two-arm Handover cell. Drag in the 3D view to orbit,
   scroll to zoom, right-drag to pan. Use **Iso**, **Front**, **Side** and **Top** to reset the
   camera.
2. **Jog a joint.** The mode is **Manual**. In _Joint jog_ on the left, press **+** next to J1 to
   turn the base by one step, or hold it to keep turning. Watch the TCP readout on the right.
3. **Jog in a straight line.** In _Cartesian jog_, hold **+** under **Z** to raise the tool
   straight up.
4. **Select the other robot.** Click Robot B in the 3D view or in the top bar. The panels now
   show and control Robot B.
5. **Run a scenario.** Switch the mode to **Simulation** in the top bar, open the **Scenario** tab
   at the bottom and press **Run cycle**. Robot A carries the cube to the handover table and
   Robot B takes it on.
6. **Try a conveyor line.** In the top bar choose **3 arms** and **Conveyor line**, set the mode
   to **Simulation**, raise the speed to 100% in _Poses and motion_, and press **Start line**.
7. **Watch ten arms build cars.** Choose **10 arms** and **Car assembly**, then press **Run**.
8. **Write your own.** Choose **1 arm** and **Pick and place**, open the **Instructions** tab, and
   press **Run**. Change a line and run it again. See
   [writing your own instructions](instructions.md).
9. **Stop everything.** Press the red **STOP** button (E-stop) at any time. Press **Reset** to
   recover.

Continue with the [user guide](user-guide.md) for every control, or with
[cells and scenarios](scenarios.md) for the jobs.
