# Cells and scenarios

A **cell** is a layout of robots, stations (stands, tables, conveyors, pallets, bins) and parts,
plus the job that runs in it. Choose the cell with the **Cell** menu in the top bar; the menu is
grouped by number of arms. Run its job from the **Scenario** tab at the bottom.

| Cell             | Arms | Job                                                        | Scenario tab            |
| ---------------- | ---- | ---------------------------------------------------------- | ----------------------- |
| Pick and place   | 1    | Move a cube between two stands                             | Pick and place sequence |
| Conveyor sorting | 1    | Sort fed parts: good on a pallet, rejects in a bin         | Line panel              |
| Handover         | 2    | Pass a cube from Robot A to Robot B through a shared table | Handover panel          |
| Conveyor line    | 3    | Sort, inspect at a gate, palletize                         | Line panel              |

All coordinates below are world coordinates in mm (X forward from Robot A, Y to its left,
Z up). Robot A always stands at the origin facing +X.

**Before running any job:** set the mode to **Auto** or **Simulation**. For a quick demonstration
raise the speed override to 100% in _Poses and motion_. Switching cells needs every robot and
job stopped.

---

## 1 arm · Pick and place

One robot and two stands (Stand A at (400, −260), Stand B at (400, 260), 170 x 170 x 120 mm),
with a 40 mm, 0.2 kg cube on Stand A.

### The sequence

Each cycle has 10 steps. Vertical moves are straight (LIN); transfers are joint moves (PTP).

| #   | Step                | What happens                                       |
| --- | ------------------- | -------------------------------------------------- |
| 1   | Initialize          | Open the gripper                                   |
| 2   | Move above part     | PTP to 120 mm above the cube                       |
| 3   | Approach            | LIN down to the grasp point                        |
| 4   | Grip and attach     | Close the gripper; the cube is attached to the TCP |
| 5   | Lift                | LIN up 120 mm                                      |
| 6   | Move to destination | PTP to 120 mm above the other stand                |
| 7   | Lower               | LIN down onto the stand                            |
| 8   | Release and detach  | Open the gripper; the cube rests on the stand      |
| 9   | Retract             | LIN up 120 mm                                      |
| 10  | Return home         | PTP to Home                                        |

### Controls

- **Run**: run the whole cycle (Auto or Simulation). Each cycle is planned from where the cube is
  now, so repeated runs move it back and forth.
- **Step**: run one step (Teach, Auto or Simulation).
- **Pause / Resume**, **Stop** (keeps the step pointer), **Reset cell** (puts the cube back on
  Stand A).
- The table shows each step's status: Pending, Active, Done, Failed. The header shows cycle
  time, cycle count and TCP path length.

### When it fails

The sequence stops at the step with a reason, for example "Gripper closed but no part was
gripped", a blocked straight line, or "The cube is not on a stand. Reset the workcell."

---

## 2 arms · Handover

Robot A at (0, 0) and Robot B at (1100, 0) facing each other (B is turned 180°). Stations: Stand A
(400, −260), the shared **Handover table** (550, 0) and Stand B (700, 260).

### The job

1. The robot whose stand holds the cube carries it to the handover table.
2. As soon as the cube is released on the table, the other robot starts its sequence and takes
   the cube on to its own stand.
3. The next cycle goes back the other way.

A cycle takes about 15 s at 100% speed.

### Zone interlock

The handover table is a **shared zone**. A step that works at the table (marked _zone_ in the
step list) may only start when the robot owns the zone. If the other robot is inside, the step
shows **Waiting** and the panel says, for example, "waiting for Handover table". The zone is
released when the robot leaves the table. This works like a PLC interlock and keeps the
robots from reaching into the same space.

### Controls

**Run cycle** (one handover), **Run continuous** (repeat until Stop), **Pause/Resume**, **Stop**,
**Reset cell**. The panel shows both robots' step lists side by side, where the cube is, and who
holds the zone. A fault or collision on either robot stops the job with the reason.

---

## 1 arm · Conveyor sorting

![Conveyor sorting](images/conveyor-sorting.png)

| Station         | Position                         | Size (mm)                  | Purpose                                 |
| --------------- | -------------------------------- | -------------------------- | --------------------------------------- |
| Infeed conveyor | from (450, −1100) to (450, −200) | 120 wide, belt at 100 high | Brings parts to the robot at 160 mm/s   |
| Reject bin      | (130, −420)                      | 150 x 150 x 60             | Holds 8 rejects (2 x 2, two layers)     |
| Pallet          | (450, 300)                       | 200 x 150 x 100            | Holds 12 good parts (3 x 2, two layers) |

### What happens

1. The **feeder** puts a new 40 mm part at the start of the infeed belt every 5 s, if the start is
   clear. The pattern repeats every 8 parts and about one in four is a **reject** (red).
2. The belt carries parts to the **end stop**. Parts behind queue with a 40 mm gap.
3. When a part waits at the end stop and Robot A is free, the line supervisor gives it a task:
   - Good part: **Sort Part n → Pallet**. It is placed in the next pallet slot. The second layer
     stands on the first.
   - Reject: **Reject Part n → Reject bin**, into the next bin slot.
4. When the pallet is full (12 parts) it is swapped for an empty one and **Pallets** counts up.
   When the bin is full (8 rejects) it is emptied.

Each task is a pick and place without the zone steps: open, above the part, down, grip, up,
transfer, down, release, up, home. At 100% speed a task takes about 6 s, so the infeed slowly
fills up and the feeder waits for room.

---

## 3 arms · Conveyor line

![Conveyor line](images/conveyor-line.png)

| Robot   | Position   | Facing        | Role                                                                           |
| ------- | ---------- | ------------- | ------------------------------------------------------------------------------ |
| Robot A | (0, 0)     | +X            | **Sorter**: infeed → rejects to the bin, good parts onto the transfer conveyor |
| Robot C | (950, 700) | −Y (yaw 270°) | **Inspector**: checks each part at the gate                                    |
| Robot B | (1900, 0)  | −X (yaw 180°) | **Palletizer**: transfer conveyor → pallet                                     |

| Station           | Position                                            | Purpose                                     |
| ----------------- | --------------------------------------------------- | ------------------------------------------- |
| Infeed conveyor   | from (450, −1100) to (450, −200)                    | Feeder puts parts here every 6 s            |
| Reject bin        | (130, −420)                                         | Robot A's rejects                           |
| Transfer conveyor | from (380, 250) to (1420, 250)                      | Carries good parts past the gate to Robot B |
| Inspection gate   | 570 mm along the transfer belt, in front of Robot C | Holds each part until it is inspected       |
| Pallet            | (1450, −250)                                        | Robot B stacks 12 parts, then it is swapped |

### Flow of a good part

1. Fed onto the infeed, travels to the end stop.
2. Robot A picks it and puts it at the start of the transfer conveyor (only when the start is
   clear).
3. The belt carries it to the **gate**, where it stops.
4. Robot C moves its tool 110 mm above the part, dwells 1.2 s (the "camera" inspection), and
   marks it **inspected**: a green square appears on the part and the gate lets it through.
5. The part travels to the end of the transfer belt.
6. Robot B picks it and stacks it on the pallet.

Rejects never reach the transfer belt; Robot A puts them in the bin.

---

## The Line panel

Used by both conveyor cells.

| Item                               | Meaning                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| **Start line** / **Continue line** | Start the belts, the feeder and the robots' tasks. After a Stop, robots finish the task they were doing |
| **Pause / Resume**                 | Pause every robot's motion. The belts and the feeder keep running, so parts queue up                    |
| **Stop**                           | Stop belts, feeder and robots. The parts stay where they are                                            |
| **Clear line**                     | Remove every fed part and zero the counters (line must be stopped)                                      |
| Fed                                | Parts put on the infeed                                                                                 |
| Good                               | Good parts placed on a pallet                                                                           |
| Rejected                           | Parts put in the reject bin                                                                             |
| Inspected                          | Parts that passed the gate (3-arm line)                                                                 |
| Pallets                            | Full pallets swapped out                                                                                |
| Parts / min                        | (Good + Rejected) per minute of run time                                                                |
| Run time                           | Time the line has been running                                                                          |
| Pallet / Reject bin meters         | Slots used out of capacity                                                                              |
| Conveyors                          | Whether each belt is moving and how many parts are on it                                                |
| Robot table                        | Each robot's role, current task and step, and state                                                     |

An **E-stop** or a fault on any robot stops the line and shows the reason, for example
"Line stopped: E-stop". Press **Reset** in the top bar, then **Continue line**.

Good and Rejected count when a robot **starts** the task. If you stop the line in the middle of
a task, the part stays where it is (possibly in the gripper) and the robot finishes the task
when you continue.
