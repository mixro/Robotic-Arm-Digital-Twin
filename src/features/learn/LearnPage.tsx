import { useEffect, useState, type ReactNode } from 'react';
import { illustrativeArm as def } from '../../data/robots/illustrative-6axis';
import { useUiStore } from '../../store/uiStore';
import { ExplorerIcon } from '../navigation/icons';
import { navItem, openNavItem } from '../navigation/items';
import { AXES, GLOSSARY, STAGES } from './content';
import { PlanarDemo } from './PlanarDemo';
import { ProfileChart } from './ProfileChart';

const CHAPTERS = [
  { id: 'system', title: 'What the system is' },
  { id: 'chain', title: 'From a command to a movement' },
  { id: 'axes', title: 'The six axes' },
  { id: 'kinematics', title: 'Where is the tool?' },
  { id: 'motion', title: 'How it moves' },
  { id: 'cell', title: 'Working in a cell' },
  { id: 'safety', title: 'Safety' },
  { id: 'simulate', title: 'How to simulate' },
  { id: 'explore', title: 'How to explore' },
  { id: 'limits', title: 'What is simplified' },
  { id: 'words', title: 'Words to know' },
];

/** Button that opens another page of the platform. */
function Go({ to, children }: { to: string; children: ReactNode }) {
  const it = navItem(to);
  return (
    <button className="btn go" onClick={() => openNavItem(it)}>
      <it.Icon />
      {children}
    </button>
  );
}

/** Button that opens one department of the System explorer. */
function GoDepartment({ id, children }: { id: string; children: ReactNode }) {
  const setView = useUiStore((s) => s.setView);
  return (
    <button className="btn go" onClick={() => setView('explorer', id)}>
      <ExplorerIcon />
      {children}
    </button>
  );
}

function Chapter({ id, children }: { id: string; children: ReactNode }) {
  const title = CHAPTERS.find((c) => c.id === id)!.title;
  return (
    <section id={`ch-${id}`} aria-labelledby={`ch-${id}-t`}>
      <h2 id={`ch-${id}-t`}>{title}</h2>
      {children}
    </section>
  );
}

/** How the system works and how to use the platform, for students. */
export function LearnPage() {
  const section = useUiStore((s) => s.section);
  const setView = useUiStore((s) => s.setView);

  useEffect(() => {
    if (section) document.getElementById(`ch-${section}`)?.scrollIntoView({ block: 'start' });
  }, [section]);

  return (
    <main className="page learn">
      <nav className="toc" aria-label="Chapters">
        <b>Chapters</b>
        <ol>
          {CHAPTERS.map((c) => (
            <li key={c.id}>
              <a
                href={`#learn/${c.id}`}
                aria-current={section === c.id ? 'true' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setView('learn', c.id);
                  document.getElementById(`ch-${c.id}`)?.scrollIntoView({ block: 'start' });
                }}
              >
                {c.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      <article>
        <header>
          <h1>Learn how an industrial robot works</h1>
          <p>
            Read this page from top to bottom in about ten minutes, then try each idea on the
            simulated robots.
          </p>
        </header>

        <Chapter id="system">
          <p>
            An industrial robot arm is a programmable machine that moves a tool through space again
            and again, in the same way each time. This platform is its <b>digital twin</b>: a
            simulated copy that obeys the same kinds of limits, so you can learn, test and make
            mistakes without breaking anything.
          </p>
          <p>The system has four parts that always work together:</p>
          <dl className="defs">
            <dt>Arm</dt>
            <dd>Links, joints, motors and gearboxes. It does the moving.</dd>
            <dt>Tool</dt>
            <dd>Gripper, suction cup, welding torch, spray gun, screwdriver or camera.</dd>
            <dt>Controller</dt>
            <dd>The cabinet with the computer and the motor drives. It does the thinking.</dd>
            <dt>Cell</dt>
            <dd>Conveyors, machines, racks, sensors and fences around the robot.</dd>
          </dl>
          <p>
            The arm here carries {def.payloadKg} kg and reaches {def.reachMm} mm from its shoulder
            to its wrist.
          </p>
          <Go to="explorer">See the whole system in 3D</Go>
        </Chapter>

        <Chapter id="chain">
          <p>
            Every movement passes through the same seven stages. Select one to see what it does.
          </p>
          <Stages />
          <GoDepartment id="drive">Look inside a joint drive</GoDepartment>
        </Chapter>

        <Chapter id="axes">
          <p>
            Three joints bring the wrist to a position, and three more turn the tool to an angle.
            Six is the smallest number that can do both freely.
          </p>
          <div className="scroll-x">
            <table className="reading">
              <thead>
                <tr>
                  <th>Axis</th>
                  <th>What it moves</th>
                  <th>Like</th>
                  <th>Range</th>
                  <th>Top speed</th>
                </tr>
              </thead>
              <tbody>
                {AXES.map((a, i) => {
                  const j = def.joints[i];
                  return (
                    <tr key={a.id}>
                      <td>
                        <b>{a.id}</b>
                      </td>
                      <td>{a.moves}</td>
                      <td>{a.like}</td>
                      <td>
                        {j.minDeg}° to {j.maxDeg}°
                      </td>
                      <td>{j.maxVelDegS}°/s</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Go to="controls">Move the joints yourself</Go>
        </Chapter>

        <Chapter id="kinematics">
          <p>
            The controller knows joint angles, but the job is described by positions.{' '}
            <b>Forward kinematics</b> goes from angles to a position and always has one answer.{' '}
            <b>Inverse kinematics</b> goes from a position to angles. It can have several answers,
            or none when the point is out of reach.
          </p>
          <PlanarDemo />
          <p>
            Watch for <b>singularities</b>. When J5 is near 0°, the axes of J4 and J6 line up and
            the tool cannot turn in one direction. The Monitor warns you before you get there.
          </p>
        </Chapter>

        <Chapter id="motion">
          <p>
            There are two ways to go from one point to the next. With <b>PTP</b> all joints start
            and stop together and the tool follows a curve: use it to cross free space quickly. With{' '}
            <b>LIN</b> the tool follows a straight line: use it to approach a part, weld or glue.
          </p>
          <p>
            A robot cannot reach full speed at once. The velocity profile decides how it speeds up
            and slows down:
          </p>
          <ProfileChart />
        </Chapter>

        <Chapter id="cell">
          <p>
            A robot earns its keep in a <b>cell</b>, where its timing must match everything around
            it. Conveyors stop a part at a known place, sensors report that it is there, and signals
            tell the next robot when to start.
          </p>
          <p>
            Two robots that share a space use an <b>interlock</b>: one waits outside until the other
            has left. Watch this in the two-arm Handover cell.
          </p>
          <Go to="pick-place">Open the scenario of the cell</Go>
        </Chapter>

        <Chapter id="safety">
          <ul>
            <li>
              <b>Stop</b> ends the job in a controlled way. <b>STOP</b>, the red emergency button,
              halts everything and stays latched until you press Reset.
            </li>
            <li>
              In a real cell, people stay outside the fence while the robot runs. Opening the gate
              stops it.
            </li>
            <li>Test new programs slowly first. Use the speed override for this.</li>
            <li>
              When a fault appears, read the code, remove the cause, and only then press Reset.
            </li>
          </ul>
          <Go to="faults">Practise with faults</Go>
        </Chapter>

        <Chapter id="simulate">
          <p>
            The quickest way in is the <b>Simulation lab</b>: ten short experiments that load a
            cell, tell you what to try, measure the result and check your answer.
          </p>
          <Go to="lab">Open the Simulation lab</Go>
          <p>To run a cell on your own:</p>
          <ol className="steps-read">
            <li>
              In the top bar, choose the <b>number of arms</b> and an <b>activity</b>.
            </li>
            <li>
              Switch the mode to <b>Simulation</b>. Manual is for moving by hand, Teach is for
              saving points.
            </li>
            <li>
              Open <b>Scenario</b> and press <b>Run</b>. The table shows what each robot is doing.
            </li>
            <li>Change one thing, such as the speed, run it again, and compare the cycle time.</li>
            <li>
              Write your own job in <b>Instructions</b>, one step per line:
              <pre>{'ROBOT A\n  PICK cube\n  PLACE stand-b\n  HOME'}</pre>
            </li>
          </ol>
          <div className="row">
            <Go to="pick-place">Run a scenario</Go>
            <Go to="script">Write instructions</Go>
          </div>
        </Chapter>

        <Chapter id="explore">
          <ul>
            <li>
              Open the <b>System explorer</b> and choose a department. Slide <b>Take apart</b> to
              separate its parts, and select one to read what it does.
            </li>
            <li>Drag to look around, scroll or pinch to zoom, and use Iso, Front, Side and Top.</li>
            <li>Select any part of the arm. The Monitor explains what it is for.</li>
            <li>
              Turn on <b>Trace</b> for the path the tool took, <b>Path</b> for the one it will take,
              and <b>Workspace</b> for everything it can reach.
            </li>
            <li>
              Open <b>Graphs</b> while the robot moves, to see speed and acceleration against their
              limits.
            </li>
          </ul>
          <div className="row">
            <Go to="explorer">Open the System explorer</Go>
            <Go to="view">Open the 3D view</Go>
          </div>
        </Chapter>

        <Chapter id="limits">
          <p>Know what a model leaves out before you trust it. In this one:</p>
          <ul>
            <li>
              The robot is an original design with typical dimensions, not a copy of a product.
            </li>
            <li>
              Movement, limits, collisions and timing are calculated. Motor current, heat, friction
              and bending are not.
            </li>
            <li>The safety functions are for teaching. They are not certified.</li>
            <li>The cell pauses while you read this page.</li>
          </ul>
        </Chapter>

        <Chapter id="words">
          <dl className="defs">
            {GLOSSARY.map(([word, meaning]) => (
              <div key={word}>
                <dt>{word}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        </Chapter>
      </article>
    </main>
  );
}

/** The path of a command, one stage at a time. */
function Stages() {
  const [open, setOpen] = useState(0);
  const s = STAGES[open];
  return (
    <div className="stages">
      <ol>
        {STAGES.map((k, i) => (
          <li key={k.id}>
            <button
              className={i === open ? 'on' : ''}
              aria-pressed={i === open}
              onClick={() => setOpen(i)}
            >
              {k.name}
            </button>
          </li>
        ))}
      </ol>
      <p className="loop">The encoder reports back to the servo drive, which corrects the error.</p>
      <div className="stage-text" aria-live="polite">
        <h3>{s.name}</h3>
        <p>{s.does}</p>
        <p>
          <b>In this platform:</b> {s.here}
        </p>
      </div>
    </div>
  );
}
