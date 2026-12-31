# Writing your own instructions

In the **Instructions** tab you write what the robots should do, one instruction per line, and run
it. It works in every cell, from one arm to ten. The built-in activities are written in the same
language, so you can open one, change it and run your version.

![Instructions tab](images/instructions.png)

## Your first instructions

1. In the top bar choose **1 arm** and **Pick and place**.
2. Open the **Instructions** tab at the bottom (on a phone: **Instructions** in the bottom bar).
3. Type this, or choose it under **Open…**:

   ```
   ROBOT A
     PICK cube
     PLACE stand-b
     HOME
   ```

4. Press **Run**. The app switches to Simulation mode by itself if it is in Manual or Teach.

The line each robot is working on is marked with the robot's letter in the margin.

If you would rather not type, use **Add instruction** beside the text: choose who, what and where
from the lists, and press **Add**. **All instructions** shows a short explanation of every
instruction and the names of the parts and stations in the current cell.

## Rules

- One instruction per line. Capitals and small letters mean the same, and spaces at the start of
  a line are only for looks.
- `ROBOT A` says that the lines below it are for Robot A. Every robot runs its own lines, at the
  same time as the others.
- Text after `#` or `//` is a note and is ignored.
- Names of parts and stations are the ones listed under **All instructions**, such as `cube`,
  `stand-a` or `wheel-3`. You can also use the full name in quotes: `PLACE "Stand B"`.

## All instructions

### Handling parts

| Instruction                 | What it does                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| `PICK cube`                 | Pick this part                                                                                         |
| `PICK wheel`                | Pick the nearest free part of a type                                                                   |
| `PICK stand-a`              | Pick a part from a station                                                                             |
| `PLACE stand-b`             | Put the held part on a station. On a pallet it takes the next free slot; on another part it is stacked |
| `PLACE pallet SLOT 2`       | Put it in a numbered slot                                                                              |
| `PLACE stand-b OFFSET 20 0` | Put it 20 mm in X and 0 mm in Y from the middle                                                        |
| `PLACE stand-b YAW 90`      | Turn the part by 90° when placing it                                                                   |
| `PLACE stop-1.wheel-fl`     | Fit the part to a named place on the product standing at a stop                                        |
| `OPEN`, `CLOSE`             | The gripper alone                                                                                      |

### Moving

| Instruction                 | What it does                                                |
| --------------------------- | ----------------------------------------------------------- |
| `HOME`, `READY`             | Go to a rest position                                       |
| `MOVE 400 0 350`            | Tool to X Y Z in mm from the robot's base, pointing down    |
| `MOVE 400 0 350 0 90 0 LIN` | With angles A B C in degrees, in a straight line            |
| `MOVE TO stand-a ABOVE 150` | Hover 150 mm over a station or part                         |
| `SHIFT 0 50 -20`            | Straight move from the current position, in mm              |
| `JOINT 1 45`                | Turn one joint to an angle                                  |
| `JOINTS 0 -20 60 0 50 0`    | Set all six joints                                          |
| `SPEED 50`                  | Percent of the speed set in the control panel, from here on |

### Working on a product

Each of these needs a robot with a matching tool. A robot with a gripper is refused when you ask
it to weld, and the message says why.

| Instruction             | What it does                                                              |
| ----------------------- | ------------------------------------------------------------------------- |
| `WELD stop-1.seam-l`    | Weld along a seam or at a point                                           |
| `GLUE stop-1.seam-l`    | Lay sealant                                                               |
| `SCREW stop-1.wheel-fl` | Drive a screw                                                             |
| `INSPECT stop-1`        | Look at a product or a point with the camera                              |
| `WELD ... FOR 2`        | Take two seconds over it                                                  |
| `PAINT stop-2 red`      | Paint a product: red, blue, green, yellow, orange, white, black or silver |

### Working together

| Instruction          | What it does                                                                  |
| -------------------- | ----------------------------------------------------------------------------- |
| `WAIT 2`             | Wait two seconds                                                              |
| `SIGNAL ready`       | Tell the other robots that something is ready. You choose the name            |
| `WAIT ready`         | Wait for that signal. `WAIT a, b` waits for both                              |
| `REPEAT 3` ... `END` | Do the lines between three times. `REPEAT` alone repeats until you press Stop |
| `START cnc FOR 4`    | Start a machine for four seconds (cells with a machine)                       |
| `WAIT cnc`           | Wait until the machine has finished                                           |
| `SAY text`           | Write a message in the event log                                              |

### The line

In cells where products move from stop to stop there is one more program, `LINE`:

| Instruction              | What it does                                              |
| ------------------------ | --------------------------------------------------------- |
| `INDEX`                  | Move every product one stop on, and bring in the next one |
| `CONVEY car-1 TO stop-2` | Move one product to a stop                                |

Use signals between the line and the robots, so the line does not move while a robot is working:

```
LINE
  INDEX
  SIGNAL car-here
  WAIT doors-done
  INDEX

ROBOT A
  WAIT car-here
  PICK door
  PLACE stop-1.door-r
  SIGNAL doors-done
  HOME
```

## Example: two robots, one signal

Choose **2 arms**, **Handover**:

```
ROBOT A
  PICK cube
  PLACE handover
  SIGNAL cube-ready
  HOME

ROBOT B
  WAIT cube-ready
  PICK cube
  PLACE stand-b
  HOME
```

A signal is remembered. If Robot A gives it before Robot B gets to `WAIT`, Robot B goes straight on.

## Running

| Button             | What it does                                                         |
| ------------------ | -------------------------------------------------------------------- |
| **Run**            | Put the parts back at their start and run the instructions once      |
| **Run nonstop**    | Start again with fresh parts after every cycle, until you press Stop |
| **Step**           | Every robot does one instruction, then waits for the next press      |
| **Pause / Resume** | Hold all robots and carry on                                         |
| **Stop**           | Stop. **Run** then reads **Continue** and goes on from there         |
| **Reset cell**     | Put every part back                                                  |

Editing the text after a Stop starts it from the beginning on the next run.

## When something is wrong

Mistakes are marked while you type, with the line number, the reason and often a suggestion, for
example `There is no part or station called "cub" in this cell. Did you mean cube?` Click the
message to go to the line. Run is available when no line is marked.

Some problems only show while running: a part that is out of reach, a full pallet, a robot
already holding something, or robots that all wait for a signal nobody will give. The run stops
and shows the line and the reason. Correct the text and press **Run**.

The normal safety rules still apply. Every move is checked for reach, joint limits and
collisions before it starts, robots take turns at a shared station by themselves, and STOP
halts everything. When a robot finishes its lines while its tool is still over a shared station,
it moves away on its own so the others can get in.

## Keeping your work

- **Save** keeps the instructions in this browser, for this cell, under the name in the box. Open
  them again from **Open…**, _Saved by you_. What you type is also kept when you reload the page.
- **Export** downloads a text file. **Import** reads one. Use these to share instructions or move
  them to another computer; saved instructions are not sent anywhere.
