# Learning with the platform

The **Learn** group of the side menu has three pages for students. Use them in this order: read,
look inside, then experiment.

| Page                | What it is for                                                        | Address     |
| ------------------- | --------------------------------------------------------------------- | ----------- |
| **Learn**           | How the system works, and how to simulate and explore on the platform | `#learn`    |
| **System explorer** | Every department of the system in 3D, taken apart                     | `#explorer` |
| **Simulation lab**  | Ten guided experiments on the live simulation                         | `#lab`      |

Every chapter, department and experiment has its own address, so a teacher can share a link such as
`…/#explorer/drive` or `…/#lab/singularity`.

## Learn

Eleven short chapters: what the system is, the path from a command to a movement, the six axes,
kinematics (with a small arm to drag), motion profiles, the cell, safety, how to simulate, how to
explore, what is simplified, and a glossary. Each chapter ends with a button to the page where the
idea can be tried.

## System explorer

![System explorer: the joint drive taken apart](images/explorer.png)

| Department             | Shows                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------- |
| **Whole system**       | The arm, cabinet, pendant, conveyor and fence, with power and signals along the cables |
| **Arm mechanics**      | Links, covers, joint drives and hoses of the six-axis arm                              |
| **Joint drive**        | Motor, brake, encoder and strain wave gear, with a speed and torque bench              |
| **Gripper**            | Motor, pinion, toothed bars, guide and fingers                                         |
| **Controller**         | Computer, servo drives, safety controller, contactors, power supply and pendant        |
| **Sensors and safety** | Light curtain, scanner, gate switch, stop buttons and stack light                      |
| **Conveyor**           | Belt, rollers, geared motor, light barrier and stop gate                               |

- **Take apart** separates the parts. Select a part in 3D or in the list to read what it does.
- **X-ray** makes the housings see-through. **Pause motion** holds the machine still.

## Simulation lab

![Simulation lab: comparing a curve with a straight line](images/lab.png)

Press **Start experiment**. The lab loads the cell, moves the arm to its start pose and shows only
the controls you need. Steps are ticked off from what the simulation really does. Measurements
appear under the 3D view and can be saved as CSV for a report. A question at the end checks the
idea; answering it right marks the experiment as finished on that device.

| #   | Experiment                | The student finds out                                           |
| --- | ------------------------- | --------------------------------------------------------------- |
| 1   | Meet the six joints       | Which joints place the tool, and which turn it                  |
| 2   | Predict where the tool is | Forward kinematics by hand, then checked on the arm             |
| 3   | Send the tool to a point  | Inverse kinematics, and a target out of reach                   |
| 4   | Find the singularity      | Why a straight move is refused when J5 is at 0°                 |
| 5   | Curve or straight line    | PTP against LIN: path length, deviation and time                |
| 6   | Smooth or sudden          | S-curve against trapezoid: peak acceleration and time           |
| 7   | Speed and cycle time      | Why twice the speed is not half the time                        |
| 8   | Stop, fault and recovery  | The order after an emergency stop and after a fault             |
| 9   | Two robots, one table     | What an interlock costs, and what it prevents                   |
| 10  | Find the bottleneck       | Which station limits a sorting line (4× time shortens the wait) |

Starting an experiment replaces the cell in use: a running job stops and points taught on the
Program page are cleared.

## What is simplified

Movement, limits, collisions, timing and throughput are calculated. Motor current, heat, friction
and bending are not. The machine parts are original designs with typical shapes and sizes, and the
motion in the System explorer is slowed down so that it can be followed. The speed and torque bench
uses textbook formulas with typical values.
