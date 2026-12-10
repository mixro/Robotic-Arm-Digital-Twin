# Safety, faults and collisions

> These functions are a **software demonstration** of how an industrial controller behaves.
> They are not certified safety functions and must not be used to protect people or machines.

## Controller states

| State  | Meaning                                            | Leaves it by                                                    |
| ------ | -------------------------------------------------- | --------------------------------------------------------------- |
| Ready  | Idle, accepts commands                             | A move, jog or job → Moving                                     |
| Moving | A move, jog, gripper action or sequence is running | Finishing → Ready; Pause → Paused; STOP → E-stop; fault → Fault |
| Paused | Motion frozen mid-move                             | Resume → Moving; Stop → Ready                                   |
| E-stop | Emergency stop latched                             | **Reset** → Ready                                               |
| Fault  | A fault is active                                  | **Reset** (after fixing the cause) → Ready                      |

## Emergency stop

The red **STOP** button in the top bar:

- halts every robot in the cell on the same step and discards their active moves, programs and
  sequence steps;
- stops conveyor belts, the feeder and the cell job;
- is **latched**: every motion command is refused with "E-stop active. Press Reset first." until
  **Reset** is pressed.

**Stop** (in the job tabs) is different: it stops motion in an orderly way and keeps program and
sequence pointers, so you can continue. Stop does not clear a fault.

## Collision checking

Every robot link, the gripper and a held part are covered by spheres. They are tested against:

- the floor (z = 0),
- every station box (stands, tables, conveyors, pallets, bins),
- the robot's own links (pairs at least three joints apart),
- in multi-robot cells, the other robots (checked in world coordinates every 1 ms step).

Checks happen at three moments:

1. **Before a move** the planned path is checked (41 samples for PTP, the IK checkpoints for LIN).
   A blocked move is refused, for example "Path blocked at 45%: Two-finger gripper would hit
   Stand A".
2. **During every 1 ms step**, including jogging. A step that would go deeper into a contact is
   undone and fault **E-101** is raised.
3. **Between robots**: a hit faults both robots and stops the job.

Moving _out of_ a contact is always allowed, so after Reset you can jog away. Touching (less than
0.5 mm overlap) is allowed, so parts can be set down on stands. Resting parts are not collision
objects. Collision checking can be switched off in the Faults tab for experiments.

## Fault catalogue

| Code  | Severity | Title                    | Raised when                                               | Remedy                                                            |
| ----- | -------- | ------------------------ | --------------------------------------------------------- | ----------------------------------------------------------------- |
| E-101 | Fault    | Collision detected       | Collision checking finds a contact (not injectable)       | Reset, then jog away from the obstacle in Manual mode             |
| E-210 | Fault    | Encoder signal lost      | Injected; raised at once on the chosen joint              | Check the encoder cable of the joint, then Reset                  |
| E-220 | Fault    | Following error exceeded | Injected; raised the next time the chosen joint moves     | Check the joint for a mechanical obstruction or brake, then Reset |
| W-310 | Warning  | Motor over-temperature   | Injected; raised at once                                  | Let the motor cool down. Speed is limited to 25% until Reset      |
| E-410 | Fault    | Part lost from gripper   | Injected; raised while the robot carries a part and moves | Pick the part up again or Reset the cell, then Reset the fault    |

A **fault** latches the Fault state: motion, the program and the sequence stop, and every
motion command is refused with the code until Reset. A **warning** (W-310) leaves the robot
running but caps the effective speed override at 25%.

When a fault happens during a scenario, the sequence stops at that step ("Sequence stopped at
Step 6 ..."), the handover job or the conveyor line stops with the reason, and a red banner
appears over the 3D view.

## The Faults tab

- **Active faults**: code, title, details, remedy, and the time it was raised.
- **Collision checking**: on/off switch (cell-wide).
- **Fault injection**: choose a fault, and a joint for joint faults, then **Inject**. Faults with a
  trigger (E-220, E-410) wait in the _Armed, waiting for trigger_ list until the condition
  happens; you can disarm them there.
- When W-310 is active the tab shows "Speed derated to 25% (over-temperature)."

## Recovering

1. Read the fault in the banner, the Faults tab or the event log.
2. Fix the cause (for a collision, decide which way to jog out).
3. Press **Reset** in the top bar.
4. In Manual mode, jog the robot clear if needed.
5. Re-run or continue the job (**Run**, **Run cycle** or **Continue line**). If a part was dropped,
   use **Reset cell** or **Clear line** first.
