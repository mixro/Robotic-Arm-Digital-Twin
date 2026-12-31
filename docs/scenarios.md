# Cells and scenarios

A **cell** is a layout of robots, stations (stands, tables, conveyors, pallets, bins) and parts,
plus the job that runs in it. Choose the number of arms and the activity with the two menus in the top bar. Run its job from the **Scenario** tab at the bottom.

## All activities

There are cells for every number of arms from one to ten, with at least four activities each, and
a car assembly for every number.

![Ten arms building cars](images/car-assembly-10.png)

| Arms | Activity            | What happens                                                                                       |
| ---- | ------------------- | -------------------------------------------------------------------------------------------------- |
| 1    | Pick and place      | One robot moves a cube between two stands.                                                         |
| 1    | Conveyor sorting    | Parts arrive on a conveyor. Robot A puts good parts (blue) on a pallet and rejects (red) in a bin. |
| 1    | Stack a tower       | One arm stacks four coloured cubes on top of each other.                                           |
| 1    | Machine tending     | One arm loads blanks into a CNC machine, waits, and takes the finished parts out.                  |
| 1    | Car assembly        | One arm fits the engine, both doors and four wheels to a car.                                      |
| 2    | Handover            | Robot A passes a cube to Robot B through a shared handover table.                                  |
| 2    | Shared pallet       | Two arms stack boxes on one pallet and take turns over it.                                         |
| 2    | Frame welding       | One arm sets the posts of a steel frame, the other welds their feet.                               |
| 2    | Car assembly        | Two arms, one on each side, fit doors and wheels to two cars.                                      |
| 3    | Conveyor line       | Robot A sorts, Robot C inspects at a gate on the transfer conveyor, Robot B palletizes.            |
| 3    | Relay               | Three arms pass cans from table to table and check each one on the way.                            |
| 3    | Paint shop          | One arm closes the body, one sprays it, one inspects the coat.                                     |
| 3    | Car assembly        | Three arms at two stops: engine and seats, then doors, then wheels.                                |
| 4    | Two pallet bays     | Two pairs of arms stack boxes and cartons, one pallet per pair.                                    |
| 4    | Machine shop        | Two CNC machines, each with an arm that loads and an arm that unloads.                             |
| 4    | Circuit board       | Processor, memory and capacitors are placed and soldered on two boards.                            |
| 4    | Car assembly        | Four arms at two stops: engine, seats and doors, then cabin, hood and wheels.                      |
| 5    | Bottle relay        | Five arms hand bottles down the line; the third one checks each bottle.                            |
| 5    | Frame welding       | Posts, welds, beams and a top plate make a steel frame at three stops.                             |
| 5    | Engine assembly     | Pistons, gasket, cylinder head, bolts and pulleys go into two engines.                             |
| 5    | Car assembly        | Five arms at three stops, with a pair of wheels fitted from each side.                             |
| 6    | Three pallet bays   | Three pairs of arms stack boxes, cans and cartons.                                                 |
| 6    | Battery pack        | Modules, busbars, glue, covers and screws make two electric-car batteries.                         |
| 6    | Body shop           | Doors and cabin are set and welded: two welders and a third for the windscreen.                    |
| 6    | Car assembly        | Six arms at three stops: inside first, then the shell, then the wheels.                            |
| 7    | Carton relay        | Seven arms pass cartons down a zigzag of tables, with two checks on the way.                       |
| 7    | Order packing       | Six arms each put one item in every crate, and a camera checks the order.                          |
| 7    | Circuit board       | Four arms place the parts, two solder them, and a camera tests each board.                         |
| 7    | Car assembly        | Seven arms at four stops, ending with a camera check of the finished car.                          |
| 8    | Machine shop        | Four CNC machines, each with an arm that loads and an arm that unloads.                            |
| 8    | Battery pack        | Welded busbars, sealant, covers and screws, with a final camera check.                             |
| 8    | Body and paint shop | Doors, welding, cabin and paint: two bodies leave in two colours.                                  |
| 8    | Car assembly        | Eight arms at four stops: inside, doors, shell and wheels.                                         |
| 9    | Box relay           | Nine arms pass boxes from one end of the hall to the other.                                        |
| 9    | Frame welding       | Four welding steps, a top plate, paint and a check make two steel frames.                          |
| 9    | Engine assembly     | Nine arms build two engines, from the pistons to the final check.                                  |
| 9    | Car assembly        | Nine arms at five stops, with a paint stop before bumpers and wheels.                              |
| 10   | Distribution centre | Five pairs of arms fill five pallets with five kinds of goods.                                     |
| 10   | Battery factory     | The complete battery pack: modules, busbars, covers, screws, paint and check.                      |
| 10   | Body and paint shop | Ten arms weld, close, paint and check two car bodies.                                              |
| 10   | Car assembly        | The full factory: ten arms build three cars in three colours, from engine to wheels.               |

**Pick and place**, **Conveyor sorting**, **Handover** and **Conveyor line** have their own panels,
described below. All the others are written as instructions, and work as described in the next
section.

## Activities written as instructions

1. Choose the number of arms and the activity in the top bar. Speed is set to 100%.
2. Press **Run** in the Scenario tab. The app switches to Simulation mode if needed.

| Button                              | What it does                                                  |
| ----------------------------------- | ------------------------------------------------------------- |
| **Run**                             | One cycle: build all the products, or move all the parts      |
| **Run nonstop**                     | Start again with fresh parts after every cycle                |
| **Pause**, **Stop**, **Reset cell** | Hold, stop (then continue), put everything back               |
| **Edit instructions**               | Open the activity's text in the Instructions tab to change it |

The table shows each robot, its job and tool, what it is doing now, and whether it is running,
waiting or done.

There are three kinds of cell:

- **Lines** (car, engine, battery, circuit board, frame, crate): products stand on a track and move
  from stop to stop. One or two robots work at each stop. The track moves only after every robot
  has reported that it is finished and clear.
- **Relays** (cans, bottles, cartons, boxes): parts go from table to table, from one robot to the
  next.
- **Bays** (pallets, machines): pairs of robots share a pallet or a machine and take turns.

Robots carry the tool their job needs: a two-finger gripper, a suction cup for flat parts, a
welding torch, a spray gun, a screwdriver or a camera.

To write your own, see [Writing your own instructions](instructions.md).

---

All coordinates below are world coordinates in mm (X forward from Robot A, Y to its left,
Z up). Robot A always stands at the origin facing +X.

**Before running one of the four jobs below:** set the mode to **Auto** or **Simulation**. For a quick demonstration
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
