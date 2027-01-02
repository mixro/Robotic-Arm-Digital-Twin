# User guide

The side menu on the left opens every page. The workstation beside it has five areas.

```
┌──────────────────────────── Top bar ─────────────────────────────┐
│ Title · Arms, Activity · Modes · Robot selector · State · Reset · STOP │
├──────┬────────────┬─────────────────────────────┬────────────────┤
│ Side │ Controls   │          3D view            │ Engineering    │
│ menu │ (left)     │                             │ monitor (right)│
│      │            ├─────────────────────────────┴────────────────┤
│      │            │ Job tabs (Scenario, Instructions, │ Event log │
│      │            │ Program, Graphs, Faults)          │           │
└──────┴────────────┴───────────────────────────────────┴──────────┘
```

![Workstation](images/workstation.png)

## Side menu

| Group           | Pages                                                                                 |
| --------------- | ------------------------------------------------------------------------------------- |
| **Learn**       | Learn, System explorer, Simulation lab. See [learning with the platform](learning.md) |
| **Operate**     | 3D view, Jog, Scenario                                                                |
| **Programming** | Instructions, Program                                                                 |
| **Analyse**     | Monitor, Graphs, Faults, Event log                                                    |

**Shrink menu** reduces it to a strip of icons. On tablets and phones the menu opens from the icon
at the top left. The simulation pauses while the Learn page or the System explorer is open.

## Top bar

![Top bar](images/top-bar.png)

| Item                            | What it does                                                                                                                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title                           | App name, robot model (A6-700), "illustrative" and the version. Hover over it for the full disclaimer                                                                                              |
| **Arms** and **Activity** menus | Choose the number of arms (1 to 10) and what they do. All of them are listed in [cells and scenarios](scenarios.md). Stop the robots and the job before switching                                  |
| Mode                            | Manual, Teach, Auto, Simulation (see below). Mode is the same for every robot in the cell                                                                                                          |
| Robot selector                  | Shown when the cell has two or more robots; with more than three it shows letters only. The dot shows each robot's state. The selected robot is the one the left and right panels show and control |
| State pill                      | Ready, Moving, Paused, E-stop or Fault for the selected robot                                                                                                                                      |
| t                               | Simulated time in seconds                                                                                                                                                                          |
| **Reset**                       | Clears an E-stop or an acknowledged fault on every robot                                                                                                                                           |
| **STOP**                        | Emergency stop: halts all robots at once and discards their active moves (latched until Reset)                                                                                                     |

### Operating modes

| Mode           | Use it to                                  | Allowed                                                                       | Refused                                      |
| -------------- | ------------------------------------------ | ----------------------------------------------------------------------------- | -------------------------------------------- |
| **Manual**     | Move the robot by hand                     | Joint and Cartesian jog, move to pose, Home/Ready/Zero, gripper               | Saving points, running programs or scenarios |
| **Teach**      | Teach and test points                      | Everything in Manual, plus Teach point, Touch up, Step program, Step sequence | Run (continuous)                             |
| **Auto**       | Run production                             | Run programs, scenarios and lines                                             | Jogging                                      |
| **Simulation** | Same as Auto, intended for trying jobs out | Run programs, scenarios and lines                                             | Jogging                                      |

Change the mode only when the robots are stopped; otherwise the change is refused with
"Stop the robots before changing mode."

## Left panel: robot controls

All controls act on the selected robot.

### Joint jog

One row per joint (J1 Base rotation to J6 Wrist 3 · flange) with the current angle, a slider and
**−/+** buttons.

- **Tap** − or + to move one step (step size 1°, 5° or 15°, chosen under the list).
- **Hold** − or + to jog continuously at a jog speed scaled by the speed override.
- Drag the **slider** to move the joint directly.
- A joint stops at its limit and the refusal says which limit.

### Cartesian jog

Moves the tool centre point (TCP) in a straight line or rotates it about the TCP.

- **Base frame** moves along the robot's X (forward), Y (left) and Z (up) axes.
- **Tool frame** moves along the tool's own axes (X is out of the flange).
- X, Y, Z buttons translate. A·Rz, B·Ry, C·Rx rotate.
- Tap for a step (5 mm / 2°, 20 mm / 5° or 50 mm / 15°), hold to jog continuously.
- The jog stops at the edge of the workspace, when a joint would exceed its speed, or near a
  singularity, with the reason in the event log.

### Move to pose

Type X, Y, Z in mm and A, B, C in degrees (ZYX Euler angles) in the selected robot's base
frame, then press **PTP** (joint-space move, fastest) or **LIN** (straight line). The fields start
at the current TCP pose. B = 90° points the tool straight down.

### Poses and motion

- **Home**, **Ready**, **Zero**: move to a named joint pose with a PTP move.
- **Speed**: the speed override, 5% to 100% (default 30%). It scales every move and jog.
- **Profile**: S-curve (smooth, continuous acceleration) or Trapezoid (constant acceleration).

### Gripper

**Open** and **Close** the two-finger gripper (60 mm stroke). Closing near a part (TCP within
15 mm of its centre) grips it; opening releases it onto whatever is below.

## 3D view

### Navigation

| Action                      | Mouse                                                                           |
| --------------------------- | ------------------------------------------------------------------------------- |
| Orbit                       | Left-drag                                                                       |
| Pan                         | Right-drag (or Shift + left-drag)                                               |
| Zoom                        | Scroll wheel                                                                    |
| Camera presets              | **Iso**, **Front**, **Side**, **Top** buttons. The camera frames the whole cell |
| Select a robot              | Click it (multi-robot cells)                                                    |
| Inspect a part of the robot | Click a link of the selected robot; the monitor shows its component card        |

### Panel toggles

The buttons at the top left hide or show panels so the 3D view gets more room:
**Controls** (left), **Jobs & log** (bottom), **Monitor** (right), and **Focus view**, which hides
all three. Press **F** on the keyboard to toggle Focus view. The choice is remembered in the
browser.

### Overlays

| Button        | Shows                                                                                  |
| ------------- | -------------------------------------------------------------------------------------- |
| **Trace**     | A line behind the TCP showing where it has been                                        |
| **Path**      | The planned path of the next or current move (dashed) and the program's waypoints      |
| **Frames**    | A coordinate frame at every joint                                                      |
| **Workspace** | The wrist-centre working envelope in the arm's plane and the reach arc over J1's range |
| **X-ray**     | The motors, gears and encoders inside see-through housings                             |

Base-frame axes (red X, green Y, blue Z) are drawn at the selected robot's base. A red banner
appears over the view while a fault is active.

### What you see in the cell

| Object                 | Look                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| Stand / handover table | Aluminium frame with a drilled top plate                                 |
| Rack                   | Low table beside a robot with the parts it uses                          |
| Line and stops         | Track that carries products, with yellow marks at each stop              |
| Machine                | Machine tool that works on a part while its lamp is on                   |
| Conveyor               | Grey frame on legs with a dark belt; the cleats move while the belt runs |
| Inspection gate        | Two amber posts and a beam over the transfer belt                        |
| Pallet                 | Wooden deck on a stand, with the slot grid marked                        |
| Reject bin             | Red open bin                                                             |
| Good part              | Blue 40 mm cube                                                          |
| Reject part            | Red 40 mm cube                                                           |
| Inspected part         | Green square on its top face                                             |

## Right panel: engineering monitor

Shows the selected robot in real time.

| Section             | Content                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Controller          | Mode, motion state, active tool, payload (mass of a held part), faults, gripper opening                                                                       |
| Tool centre point   | X, Y, Z (mm) and A, B, C (°) in the base frame; manipulability (0 at a singularity); reach used (0% inner to 100% outer edge of the envelope); last IK result |
| Motion              | Active move type (PTP/LIN/jog), profile, duration, path length and progress bar                                                                               |
| Joints              | For each joint: position, velocity and limit use, with a wrist-singularity warning near J5 = 0°                                                               |
| Component inspector | After clicking a robot link: name, joint, range, max speed, drive                                                                                             |

## Bottom panel: job tabs and event log

### Scenario tab

Runs the job of the current cell. Its content depends on the cell. See
[cells and scenarios](scenarios.md).

### Instructions tab

Write what every robot should do, one instruction per line, and run it. The tab checks the text
while you type, can add lines from lists, and saves, exports and imports your work. See
[writing your own instructions](instructions.md).

### Program tab

The teach program of the selected robot: a table of instructions (point, PTP/LIN, X/Y/Z) with
Run, Step, Pause/Resume, Stop, Teach point, and the **Load program…** library menu. See
[teaching and programs](programs.md).

### Graphs tab

Joint motion over the last 10 s of simulated time.

- Choose **Position**, **Velocity** or **Acceleration**.
- Click a joint chip to show or hide it; double-click to show only that joint. With a single
  joint, its limits are drawn as lines.
- Hover to read values. **Freeze** stops the graph so you can study it; **Resume** continues.
- _Peak values in the window_ lists each joint's peak and how close it came to its limit.

### Faults tab

Active faults with code, details and remedy, the collision-checking switch, and fault
injection for testing. See [safety, faults and collisions](safety-and-faults.md).

### Event log

Every command, refusal, state change, step and line message with its simulated time, newest
first. In a multi-robot cell each line starts with the robot name; line-level messages start
with "Line:". Warnings are amber and errors red.

## On a phone

On screens up to 700 px wide the layout changes so one page shows at a time:

- **Top bar** keeps a menu icon (opens the side menu), the title, the controller state and STOP.
- **3D view** stays at the top of every page; the 3D view page gives it the whole screen.
- **Bottom navigation bar** has an icon for each page: 3D view, the three Learn pages, Jog, Scenario,
  Instructions, Program, Monitor, Graphs, Faults and Event log. Swipe the icons sideways to reach the rest; there is no
  visible scrollbar. The Faults icon shows a badge while faults are active.
- **Collapse** (the arrow at the top right of an open page) closes the page so the 3D view
  fills the screen again. Tapping the open page's icon in the bottom bar does the same.
- **More**, pinned on the right of the bar, also opens the side menu: cell, operating mode, robot
  selection, every page by name, and Reset. Tap outside the menu, the close button or press
  Esc to close it.

The panel toggles in the 3D view are hidden on phones because the bottom bar replaces them.

## Messages (toasts)

When a command is refused, a short message appears at the bottom of the screen with the
reason, for example "Jogging needs Manual or Teach mode." The same reason is written to the
event log.
