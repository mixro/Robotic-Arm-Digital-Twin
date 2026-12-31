# Teaching and programs

> This page is about teaching points by jogging one robot. To tell one or more robots what to do in
> lines of text, such as `PICK cube`, see [Writing your own instructions](instructions.md).

Each robot has its own teach program: a list of **instructions**, each pointing to a taught
**point** (waypoint) with a motion type. Programs are edited and run in the **Program** tab and
always belong to the robot selected in the top bar.

## Points and instructions

- A **point** stores the joint angles at the moment it was taught and the TCP pose they give.
- An **instruction** says how to reach a point:
  - **PTP**: joint-space move to the stored joint angles. Fastest; the TCP path is curved.
  - **LIN**: straight line to the stored TCP pose. The path is checked before the move starts.
- The current instruction (program counter) is highlighted.

## Teaching a program

1. Set the mode to **Teach**.
2. Jog the robot to a position (joint jog, Cartesian jog or Move to pose).
3. Press **Teach point**. A point named P1, P2, ... is saved and a PTP instruction is inserted
   after the current one.
4. Repeat for every position.
5. Edit the program in the table:

| Control        | Does                                                       |
| -------------- | ---------------------------------------------------------- |
| Click a row    | Make it the current instruction                            |
| PTP / LIN menu | Change the motion type                                     |
| **Go**         | Move the robot to this point now                           |
| **Touch up**   | Replace the point with the current robot pose (Teach mode) |
| ↑ / ↓          | Move the instruction up or down                            |
| Delete         | Remove the instruction                                     |

## Running a program

| Button             | Mode                    | Does                                         |
| ------------------ | ----------------------- | -------------------------------------------- |
| **Run**            | Auto, Simulation        | Run from the current instruction to the end  |
| **Step**           | Teach, Auto, Simulation | Run one instruction                          |
| **Pause / Resume** | any                     | Pause the motion and continue it             |
| **Stop**           | any                     | Stop; the program counter stays where it was |

The header shows the cycle time, the TCP path length and the last complete cycle. Turn on
**Path** in the 3D view to see the next move as a dashed line and the waypoints as labelled
frames. An E-stop or a fault aborts the program. A program and a scenario sequence never run at
the same time on the same robot.

## Program library

Open **Load program…** next to the program title to replace the current points and program with a
ready-made one. All positions are in the robot's own base frame, so a library program works on
any robot. Loading is refused while a program or a sequence runs.

| Program                | Instructions | What it does                                                                                                                                             |
| ---------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rectangle**          | 7            | Traces a 300 x 100 mm rectangle at 300 mm height with the tool pointing down. Loaded on Robot A at start                                                 |
| **Weld seam (weave)**  | 13           | Approach, then a 400 mm seam along Y at 240 mm height with a ±14 mm side-to-side weave (9 LIN points), depart and return home, like an arc-welding torch |
| **Glue bead (circle)** | 17           | Dispenses a round bead: 12 LIN segments around a 90 mm radius circle at 230 mm height, closing the loop                                                  |
| **Inspection sweep**   | 11           | A camera hovers over a 3 x 3 grid of points at 330 mm height, PTP between points, in a serpentine order                                                  |

Every library point has been checked to be reachable (see `tests/line.test.ts`). If a point
cannot be solved on load, the event log warns how many points were out of reach.

To add a program to the library, see the [development guide](development.md#add-a-program-to-the-library).

## Tips

- Use LIN for approaches and departures near objects, PTP for long free moves.
- Keep B = 90° (tool down) for top-down work. At B = ±90° the A and C angles are coupled, so the
  readout may show different A/C pairs for the same orientation.
- If a LIN move is refused ("outside the workspace" or "no IK solution"), add a PTP point in
  between or move the point closer to the robot.
- Raise the speed override for faster cycles; the program always respects the joint limits.
