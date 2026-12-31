import { useState } from 'react';
import { PAINT_COLORS } from '../../simulation/script/language';
import { useRobotStore } from '../../store/robotStore';
import type { CellLayout, ToolKind } from '../../types/workcell';
import { addInstruction } from './edit';

type Field =
  | { kind: 'choice'; label: string; options: string[] }
  | { kind: 'text'; label: string; initial: string };

interface Action {
  key: string;
  label: string;
  fields: Field[];
  build: (values: string[]) => string;
  /** Tools that can do it (default: any). */
  tools?: ToolKind[];
}

/** Every instruction the form offers for a robot (or the line) of this cell. */
function actionsFor(layout: CellLayout, section: string): Action[] {
  const { stations, objects } = layout.workcell;
  const parts = objects.filter((o) => !o.product).map((o) => o.id);
  const products = objects.filter((o) => o.product);
  const places = stations.filter((s) => s.kind !== 'conveyor' || !layout.track).map((s) => s.id);
  const stops = layout.track?.stops ?? [];
  const points = [...new Set(products.flatMap((p) => Object.keys(p.product!.points)))];
  const onProduct = stops.flatMap((s) => points.map((p) => `${s}.${p}`));
  const machines = stations.filter((s) => s.kind === 'machine').map((s) => s.id);
  const choice = (label: string, options: string[]): Field => ({ kind: 'choice', label, options });
  const input = (label: string, initial: string): Field => ({ kind: 'text', label, initial });

  const common: Action[] = [
    {
      key: 'wait',
      label: 'Wait some seconds',
      fields: [input('Seconds', '1')],
      build: ([s]) => `WAIT ${s}`,
    },
    {
      key: 'signal',
      label: 'Give a signal',
      fields: [input('Signal', 'done')],
      build: ([s]) => `SIGNAL ${s}`,
    },
    {
      key: 'wait-signal',
      label: 'Wait for a signal',
      fields: [input('Signal', 'done')],
      build: ([s]) => `WAIT ${s}`,
    },
    {
      key: 'repeat',
      label: 'Start a loop',
      fields: [input('Times', '3')],
      build: ([n]) => `REPEAT ${n}`,
    },
    { key: 'end', label: 'End the loop', fields: [], build: () => 'END' },
    {
      key: 'say',
      label: 'Write in the log',
      fields: [input('Text', 'Hello')],
      build: ([t]) => `SAY ${t}`,
    },
  ];
  if (section === 'LINE')
    return [
      { key: 'index', label: 'Move products one stop on', fields: [], build: () => 'INDEX' },
      {
        key: 'convey',
        label: 'Move one product to a stop',
        fields: [
          choice(
            'Product',
            products.map((p) => p.id),
          ),
          choice('Stop', stops),
        ],
        build: ([p, s]) => `CONVEY ${p} TO ${s}`,
      },
      ...common,
    ];
  const all: Action[] = [
    {
      key: 'pick',
      label: 'Pick a part',
      tools: ['gripper', 'vacuum'],
      fields: [choice('Part', parts)],
      build: ([p]) => `PICK ${p}`,
    },
    {
      key: 'place',
      label: 'Place the part',
      tools: ['gripper', 'vacuum'],
      fields: [choice('Where', [...places, ...onProduct, ...parts])],
      build: ([p]) => `PLACE ${p}`,
    },
    { key: 'home', label: 'Go home', fields: [], build: () => 'HOME' },
    {
      key: 'move-to',
      label: 'Move above something',
      fields: [choice('What', [...places, ...parts]), input('Height mm', '150')],
      build: ([p, h]) => `MOVE TO ${p} ABOVE ${h}`,
    },
    {
      key: 'move',
      label: 'Move to coordinates',
      fields: [input('X mm', '400'), input('Y mm', '0'), input('Z mm', '350')],
      build: (v) => `MOVE ${v.join(' ')}`,
    },
    {
      key: 'shift',
      label: 'Shift in a straight line',
      fields: [input('X mm', '0'), input('Y mm', '100'), input('Z mm', '0')],
      build: (v) => `SHIFT ${v.join(' ')}`,
    },
    {
      key: 'joint',
      label: 'Turn one joint',
      fields: [choice('Joint', ['1', '2', '3', '4', '5', '6']), input('Degrees', '45')],
      build: (v) => `JOINT ${v.join(' ')}`,
    },
    {
      key: 'open',
      label: 'Open the gripper',
      tools: ['gripper', 'vacuum'],
      fields: [],
      build: () => 'OPEN',
    },
    {
      key: 'close',
      label: 'Close the gripper',
      tools: ['gripper', 'vacuum'],
      fields: [],
      build: () => 'CLOSE',
    },
    {
      key: 'weld',
      label: 'Weld',
      tools: ['welder', 'gripper'],
      fields: [choice('Where', [...onProduct, ...parts])],
      build: ([p]) => `WELD ${p}`,
    },
    {
      key: 'glue',
      label: 'Apply glue',
      tools: ['sprayer', 'gripper'],
      fields: [choice('Where', [...onProduct, ...parts])],
      build: ([p]) => `GLUE ${p}`,
    },
    {
      key: 'screw',
      label: 'Drive a screw',
      tools: ['screwdriver', 'gripper'],
      fields: [choice('Where', [...onProduct, ...parts])],
      build: ([p]) => `SCREW ${p}`,
    },
    {
      key: 'paint',
      label: 'Paint',
      tools: ['sprayer', 'gripper'],
      fields: [choice('What', [...stops, ...parts]), choice('Colour', Object.keys(PAINT_COLORS))],
      build: ([p, c]) => `PAINT ${p} ${c}`,
    },
    {
      key: 'inspect',
      label: 'Inspect',
      fields: [choice('What', [...stops, ...parts, ...onProduct])],
      build: ([p]) => `INSPECT ${p}`,
    },
    {
      key: 'speed',
      label: 'Set the speed',
      fields: [input('Percent', '50')],
      build: ([p]) => `SPEED ${p}`,
    },
    {
      key: 'start',
      label: 'Start a machine',
      fields: [choice('Machine', machines), input('Seconds', '4')],
      build: ([m, s]) => `START ${m} FOR ${s}`,
    },
    ...common,
  ];
  const tool = layout.robots.find((r) => r.id === section)?.tool ?? 'gripper';
  return all.filter(
    (a) =>
      (!a.tools || a.tools.includes(tool)) &&
      a.fields.every((f) => f.kind !== 'choice' || f.options.length > 0),
  );
}

/** Build an instruction from menus instead of typing it; it is added to that robot's program. */
export function InstructionBuilder({
  text,
  onChange,
  onAdded,
}: {
  text: string;
  onChange: (text: string) => void;
  onAdded: (line: number) => void;
}) {
  const layout = useRobotStore((s) => s.layout);
  const [section, setSection] = useState(layout.robots[0].id);
  const [actionKey, setActionKey] = useState('pick');
  const [values, setValues] = useState<Record<string, string>>({});
  const valid = section === 'LINE' ? !!layout.track : layout.robots.some((r) => r.id === section);
  const at = valid ? section : layout.robots[0].id;
  const actions = actionsFor(layout, at);
  const action = actions.find((a) => a.key === actionKey) ?? actions[0];
  const valueOf = (f: Field, i: number) => {
    const v = values[`${action.key}.${i}`];
    if (f.kind === 'choice') return v !== undefined && f.options.includes(v) ? v : f.options[0];
    return v ?? f.initial;
  };
  const current = action.fields.map(valueOf);
  const line = action.build(current);
  const set = (i: number, v: string) => setValues({ ...values, [`${action.key}.${i}`]: v });

  return (
    <form
      className="builder"
      onSubmit={(e) => {
        e.preventDefault();
        const r = addInstruction(text, at, line);
        onChange(r.text);
        requestAnimationFrame(() => onAdded(r.line));
      }}
    >
      <label>
        <span>Who</span>
        <select value={at} onChange={(e) => setSection(e.target.value)}>
          {layout.robots.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.role ? ` · ${r.role}` : ''}
            </option>
          ))}
          {layout.track && <option value="LINE">Line (moves products)</option>}
        </select>
      </label>
      <label>
        <span>Does what</span>
        <select value={action.key} onChange={(e) => setActionKey(e.target.value)}>
          {actions.map((a) => (
            <option key={a.key} value={a.key}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      {action.fields.length > 0 && (
        <div className="builder-fields">
          {action.fields.map((f, i) => (
            <label key={`${action.key}.${i}`}>
              <span>{f.label}</span>
              {f.kind === 'choice' ? (
                <select value={current[i]} onChange={(e) => set(i, e.target.value)}>
                  {f.options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input value={current[i]} onChange={(e) => set(i, e.target.value)} />
              )}
            </label>
          ))}
        </div>
      )}
      <div className="row">
        <code>{line}</code>
        <button className="btn pri" type="submit">
          Add
        </button>
      </div>
    </form>
  );
}
