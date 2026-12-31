# Troubleshooting and FAQ

## A button does nothing

Look at the toast at the bottom of the screen and the event log: refused commands always say why.

| Message                                                                                       | Cause                                   | Fix                                           |
| --------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------- |
| Jogging needs Manual or Teach mode.                                                           | Mode is Auto or Simulation              | Switch to Manual or Teach                     |
| Running the sequence needs Auto or Simulation mode. / The line needs Auto or Simulation mode. | Mode is Manual or Teach                 | Switch to Auto or Simulation                  |
| Saving points needs Teach mode.                                                               | Teach point outside Teach               | Switch to Teach                               |
| E-stop active. Press Reset first.                                                             | E-stop latched                          | Press Reset in the top bar                    |
| Fault active (E-101). Press Reset first.                                                      | A fault is latched                      | Read the fault, fix it, press Reset           |
| Stop the robots before changing mode. / ... before changing the cell.                         | Something is moving or a job runs       | Press Stop, then try again                    |
| Robot is executing a move.                                                                    | Another move is in progress             | Wait, or press Stop                           |
| A program is running. Stop it first.                                                          | Program running on this robot           | Stop the program                              |
| Controller paused. Resume or stop first.                                                      | Paused                                  | Resume or Stop                                |
| Target is outside the reachable workspace. / Target needs a joint beyond its limit.           | Pose out of reach or past a joint limit | Choose a closer or reachable pose, or use PTP |
| Path blocked at 45%: ... would hit ...                                                        | A planned move would collide            | Move around the obstacle with an extra point  |
| The cube is not on a stand. Reset the workcell.                                               | Cube left on the floor or held          | Press Reset cell                              |

## I only see one or two robots

Choose the number of arms (1 to 10) in the top bar. If the 3D view is cut, press
**Iso** to re-frame the whole cell.

## The conveyor line is very slow

The speed override starts at 30%. Raise it in _Poses and motion_ (Speed) to 100%. The infeed
filling up is normal: one robot takes about 6 s per part at full speed, slower than the feeder.

## My instructions do not run

Run is greyed out while a line has a mistake or another job is running. The list under the text
says which line and why. If a run stops with "waits for ..., which nobody will give", no robot gives
that signal: add a `SIGNAL` line with the same name to another robot. See
[writing your own instructions](instructions.md#when-something-is-wrong).

## Parts pile up at the gate

Robot C inspects one part at a time; the gate holds the rest. If Robot C is in Fault or E-stop
the line stops; press Reset and **Continue line**.

## The robot stopped with E-101 (collision)

Press Reset, switch to Manual, and jog the robot away from the obstacle. Moving away from a
contact is always allowed. If a job planned the colliding path, report the case; as a
workaround you can switch collision checking off in the Faults tab for an experiment.

## The panels take too much space

Use the **Controls**, **Jobs & log** and **Monitor** buttons at the top left of the 3D view, or
press **F** for Focus view. The layout is remembered.

## The 3D view is black or slow

The app needs WebGL. Enable hardware acceleration in the browser settings and update the
graphics driver. On slow machines hide overlays (Trace, Workspace) and use cells with fewer arms.

## FAQ

**Is this a model of a real robot?** No. It is an original, illustrative arm with approximate
dimensions of a 6 kg, 700 mm class robot. It carries no manufacturer's branding.

**Does a part fall or slide?** No. There is no physics engine: a released part settles upright
on the highest surface under its centre (or the floor), and a drop of more than 5 mm is logged
as a warning.

**Is my work saved?** Instructions are kept in the browser, and Export makes a file. Taught points
and programs in the Program tab are not saved yet: they reset when the page reloads.

**Can it drive a real robot?** No. There is no hardware interface. The engine is separate from the
UI, so one could be added later.

**Why do A and C jump when B is 90°?** At B = ±90° (tool straight down) the ZYX Euler angles A and
C describe the same rotation together, so different A/C pairs mean the same orientation.
