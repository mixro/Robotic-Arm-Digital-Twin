import { useRobotStore } from '../../store/robotStore';

const HELP: [string, string][] = [
  ['ROBOT A', 'The lines below are for Robot A. All robots run side by side.'],
  ['PICK cube', 'Pick a part, the nearest part of a type, or the next one on a station.'],
  [
    'PLACE stand-b',
    'Put the held part on a station, on another part, or on a product: stop-1.wheel-fl.',
  ],
  ['PLACE pallet SLOT 2', 'A numbered place. Also OFFSET 20 0 (mm) and YAW 90 (degrees).'],
  ['HOME', 'Go to the home position. READY is a second rest position.'],
  [
    'MOVE 400 0 350',
    'Tool to X Y Z in mm from the base. Add A B C for angles, LIN for a straight line.',
  ],
  ['MOVE TO stand-a ABOVE 150', 'Hover over a station or part.'],
  ['SHIFT 0 50 -20', 'Straight move from here, in mm.'],
  ['JOINT 1 45', 'Turn one joint. JOINTS sets all six.'],
  ['OPEN, CLOSE', 'The gripper.'],
  [
    'WELD, GLUE, SCREW, INSPECT stop-1.door-left',
    'Work at a place. Add FOR 2 to hold two seconds.',
  ],
  ['PAINT stop-2 red', 'Red, blue, green, yellow, orange, white, black or silver.'],
  ['SPEED 50', 'Percent of the speed set in the control panel.'],
  ['WAIT 2', 'Wait two seconds.'],
  ['SIGNAL done', 'Tell the other robots. WAIT done waits for it.'],
  ['REPEAT 3 … END', 'Do the lines between three times. REPEAT alone runs until Stop.'],
  ['START cnc FOR 4', 'Start a machine. WAIT cnc waits until it is finished.'],
  ['LINE', 'The lines below move products: INDEX (all one stop on), CONVEY car-1 TO stop-2.'],
  ['SAY text', 'Write in the event log. Lines after # are notes for yourself.'],
];

/** Every instruction with a short explanation, and the names that exist in this cell. */
export function InstructionHelp() {
  const layout = useRobotStore((s) => s.layout);
  const { stations, objects } = layout.workcell;
  const product = objects.find((o) => o.product)?.product;
  const names: [string, string[]][] = [
    ['Stations', stations.map((s) => s.id)],
    ['Parts', objects.map((o) => o.id)],
    ['Part types', [...new Set(objects.flatMap((o) => (o.type ? [o.type] : [])))]],
    ['Places on the product', product ? Object.keys(product.points) : []],
  ];
  return (
    <div className="script-help">
      <dl>
        {HELP.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h3>Names in this cell</h3>
      {names
        .filter(([, list]) => list.length)
        .map(([k, list]) => (
          <p key={k}>
            <b>{k}</b> {list.join(', ')}
          </p>
        ))}
    </div>
  );
}
