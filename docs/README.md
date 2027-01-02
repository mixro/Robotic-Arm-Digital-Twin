# Robotic Arm Digital Twin: system documentation

This folder documents the whole system: how to use it, what each scenario does, how the
simulation works inside, and how to develop and extend it. It describes version 0.9.0.

![Ten arms building cars](images/car-assembly-10.png)

## Contents

| Document                                              | Read it to                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------- |
| [Overview](overview.md)                               | Learn what the system is, what it can do and what it is not               |
| [Getting started](getting-started.md)                 | Install, run and open the app, then try it in five minutes                |
| [Learning with the platform](learning.md)             | Use the Learn page, the System explorer and the ten lab experiments       |
| [User guide](user-guide.md)                           | Learn every part of the screen: top bar, controls, 3D view, monitor, tabs |
| [Cells and scenarios](scenarios.md)                   | Run all activities for 1 to 10 arms, from pick and place to car assembly  |
| [Writing your own instructions](instructions.md)      | Tell the robots what to do in plain lines of text, and run it             |
| [Teaching and programs](programs.md)                  | Teach points, edit and run programs, use the program library              |
| [Safety, faults and collisions](safety-and-faults.md) | Understand E-stop, faults, collision checks and fault injection           |
| [Reference](reference.md)                             | Look up modes, states, commands, robot data, limits and file formats      |
| [Architecture](architecture.md)                       | Understand the engine, the data flow and the algorithms                   |
| [Development guide](development.md)                   | Set up, test, add a cell or program, branch and release                   |
| [Troubleshooting and FAQ](troubleshooting.md)         | Fix common problems and refusals                                          |

## The system in one paragraph

The Robotic Arm Digital Twin is a browser application that simulates one to ten six-axis
industrial robot arms in a workcell. You can jog the arms joint by joint or in straight
lines, teach points and run programs, and run complete scenarios: pick and place, a two-robot
handover, conveyor lines, machine tending, welding, painting and car assembly. You can also write
your own instructions and run them. The simulation runs on a fixed 1 ms clock, plans motions with real velocity and
acceleration limits, checks collisions and shows faults the way an industrial controller would.
Everything runs in the browser; there is no server.

> The robot is an **original, illustrative model** with approximate KR 6 R700-2-class
> dimensions (about 725 mm reach). It is not a replica of any manufacturer's robot. Limits,
> speeds and accelerations are demonstration values, and the safety functions are a software
> demonstration, not certified safety functions.
