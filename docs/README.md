# Robotic Arm Digital Twin: system documentation

This folder documents the whole system: how to use it, what each scenario does, how the
simulation works inside, and how to develop and extend it. It describes version 0.7.1.

![Three-arm conveyor line](images/conveyor-line.png)

## Contents

| Document                                              | Read it to                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------- |
| [Overview](overview.md)                               | Learn what the system is, what it can do and what it is not               |
| [Getting started](getting-started.md)                 | Install, run and open the app, then try it in five minutes                |
| [User guide](user-guide.md)                           | Learn every part of the screen: top bar, controls, 3D view, monitor, tabs |
| [Cells and scenarios](scenarios.md)                   | Run pick and place, handover, conveyor sorting and the conveyor line      |
| [Teaching and programs](programs.md)                  | Teach points, edit and run programs, use the program library              |
| [Safety, faults and collisions](safety-and-faults.md) | Understand E-stop, faults, collision checks and fault injection           |
| [Reference](reference.md)                             | Look up modes, states, commands, robot data, limits and file formats      |
| [Architecture](architecture.md)                       | Understand the engine, the data flow and the algorithms                   |
| [Development guide](development.md)                   | Set up, test, add a cell or program, branch and release                   |
| [Troubleshooting and FAQ](troubleshooting.md)         | Fix common problems and refusals                                          |

## The system in one paragraph

The Robotic Arm Digital Twin is a browser application that simulates one to three six-axis
industrial robot arms in a workcell. You can jog the arms joint by joint or in straight
lines, teach points and run programs, and run complete scenarios: pick and place, a two-robot
handover, and conveyor lines where parts arrive on a belt and robots sort, inspect and stack
them. The simulation runs on a fixed 1 ms clock, plans motions with real velocity and
acceleration limits, checks collisions and shows faults the way an industrial controller would.
Everything runs in the browser; there is no server.

> The robot is an **original, illustrative model** with approximate KR 6 R700-2-class
> dimensions (about 725 mm reach). It is not a replica of any manufacturer's robot. Limits,
> speeds and accelerations are demonstration values, and the safety functions are a software
> demonstration, not certified safety functions.
