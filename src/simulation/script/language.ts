import type { CellLayout, WorkObjectDefinition } from '../../types/workcell';

/**
 * The instruction language: one instruction per line, grouped by robot.
 *
 *   ROBOT A
 *     PICK cube
 *     PLACE stand-b
 *     SIGNAL done
 *   ROBOT B
 *     WAIT done
 *     HOME
 *
 * `compileScript` checks a text against a cell (names of robots, parts, stations and product
 * points) and returns one program per robot, plus one for the line (moving products). Every
 * problem is reported with its line number. The built-in activities use the same language.
 */

/** Program id of the LINE section (product transport), next to the robot ids. */
export const LINE_ID = 'LINE';

/** What an instruction works at: a station, a part, a part type, or a point on a product. */
export interface Target {
  /** As the user wrote it. */
  text: string;
  kind: 'station' | 'part' | 'type';
  id: string;
  /** Point on the product (the part itself, or whatever product stands at the station). */
  point?: string;
}

export type ProcessOp = 'weld' | 'glue' | 'screw' | 'inspect';

export type InstructionBody =
  | { op: 'home' }
  | { op: 'ready' }
  | { op: 'open' }
  | { op: 'close' }
  | {
      op: 'move';
      position: [number, number, number];
      /** A, B, C in degrees; tool pointing down when left out. */
      orientation?: [number, number, number];
      linear: boolean;
    }
  | { op: 'move-to'; target: Target; above?: number; linear: boolean }
  | { op: 'shift'; delta: [number, number, number] }
  | { op: 'joints'; deg: number[] }
  | { op: 'joint'; index: number; deg: number }
  | { op: 'pick'; target: Target }
  | { op: 'place'; target: Target; slot?: number; offset?: [number, number]; yaw?: number }
  | { op: 'process'; process: ProcessOp; target: Target; seconds?: number }
  | { op: 'paint'; target: Target; color: number; colorName: string }
  | { op: 'wait'; seconds: number }
  | { op: 'wait-signal'; signals: string[] }
  | { op: 'signal'; signals: string[] }
  | { op: 'speed'; percent: number }
  | { op: 'start'; machine: string; seconds: number }
  | { op: 'say'; message: string }
  /** `end` is the index of the matching END. */
  | { op: 'repeat'; count: number; end: number }
  | { op: 'end'; start: number }
  | { op: 'index' }
  | { op: 'convey'; product: string; station: string };

export type Instruction = InstructionBody & { line: number; text: string };

export interface ScriptProgram {
  /** Robot id, or LINE_ID. */
  id: string;
  instructions: Instruction[];
}

export interface ScriptMessage {
  line: number;
  level: 'error' | 'warning';
  message: string;
}

export interface CompiledScript {
  ok: boolean;
  programs: ScriptProgram[];
  messages: ScriptMessage[];
}

export const PAINT_COLORS: Record<string, number> = {
  red: 0xd0312d,
  blue: 0x2f6fd6,
  green: 0x2e9e5b,
  yellow: 0xf2b705,
  orange: 0xf26a1b,
  white: 0xf1f3f5,
  black: 0x1c1f24,
  silver: 0xb8c2cc,
};

export const slug = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const isNumber = (s: string | undefined): boolean =>
  s !== undefined && /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s);

/** Remove a trailing comment (# or //) that is not inside quotes. */
function stripComment(line: string): string {
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    else if (!quoted && (line[i] === '#' || line.startsWith('//', i))) return line.slice(0, i);
  }
  return line;
}

/** Words of a line; "quoted names" stay together and commas count as spaces. */
const tokenize = (s: string) =>
  (s.match(/"[^"]*"|[^\s,]+/g) ?? []).map((t) => t.replace(/^"|"$/g, ''));

/** Closest known name, for "did you mean". */
function closest(word: string, names: string[]): string | null {
  const distance = (a: string, b: string) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++)
        next[j] = Math.min(
          row[j] + 1,
          next[j - 1] + 1,
          row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        );
      row = next;
    }
    return row[b.length];
  };
  let best: string | null = null;
  let bestD = Math.max(2, Math.floor(word.length / 3)) + 1;
  for (const n of names) {
    const d = distance(word, n);
    if (d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return best;
}

const hint = (word: string, names: string[]) => {
  const c = closest(word, names);
  return c ? ` Did you mean ${c}?` : '';
};

class LineError extends Error {}
const fail = (message: string): never => {
  throw new LineError(message);
};

/** Words allowed at the start of a line, for messages and the editor's help. */
export const KEYWORDS = [
  'ROBOT',
  'LINE',
  'HOME',
  'READY',
  'OPEN',
  'CLOSE',
  'MOVE',
  'SHIFT',
  'JOINT',
  'JOINTS',
  'PICK',
  'PLACE',
  'WELD',
  'GLUE',
  'SCREW',
  'INSPECT',
  'PAINT',
  'WAIT',
  'SIGNAL',
  'SPEED',
  'START',
  'SAY',
  'REPEAT',
  'END',
  'INDEX',
  'CONVEY',
] as const;

export function compileScript(source: string, layout: CellLayout): CompiledScript {
  const messages: ScriptMessage[] = [];
  const programs = new Map<string, Instruction[]>();
  const stations = layout.workcell.stations;
  const parts = layout.workcell.objects;
  const types = [...new Set(parts.map((p) => p.type).filter((t): t is string => !!t))];
  const products = parts.filter((p) => p.product);

  const findStation = (word: string) =>
    stations.find((s) => s.id === slug(word)) ?? stations.find((s) => slug(s.name) === slug(word));
  const findPart = (word: string) =>
    parts.find((p) => p.id === slug(word)) ?? parts.find((p) => slug(p.name) === slug(word));

  const target = (word: string | undefined, what: string): Target => {
    if (!word) return fail(`${what} needs a name, e.g. ${what} ${parts[0]?.id ?? 'stand-a'}.`);
    const dot = word.indexOf('.');
    const name = dot < 0 ? word : word.slice(0, dot);
    const point = dot < 0 ? undefined : slug(word.slice(dot + 1));
    const station = findStation(name);
    const part = station ? undefined : findPart(name);
    const type = station || part ? undefined : types.find((t) => t === slug(name));
    if (!station && !part && !type) {
      const names = [...stations.map((s) => s.id), ...parts.map((p) => p.id), ...types];
      return fail(
        `There is no part or station called "${name}" in this cell.${hint(slug(name), names)}`,
      );
    }
    if (point !== undefined) {
      const known = (part ? [part] : products).flatMap((p: WorkObjectDefinition) =>
        Object.keys(p.product?.points ?? {}),
      );
      if (type || !known.length)
        fail(`"${name}" has no places to work at, so ".${point}" is unknown.`);
      if (!known.includes(point))
        fail(`"${name}" has no place called "${point}".${hint(point, known)}`);
    }
    return {
      text: word,
      kind: station ? 'station' : part ? 'part' : 'type',
      id: station?.id ?? part?.id ?? type!,
      point,
    };
  };

  const number = (word: string | undefined, what: string, min = -Infinity, max = Infinity) => {
    if (!isNumber(word)) return fail(`${what} must be a number${word ? `, not "${word}"` : ''}.`);
    const v = Number(word);
    if (v < min || v > max) return fail(`${what} must be between ${min} and ${max}.`);
    return v;
  };

  let current: string | null = null;
  const programFor = (id: string) => {
    let p = programs.get(id);
    if (!p) programs.set(id, (p = []));
    return p;
  };
  /** Open REPEAT blocks per program (indices into its instructions). */
  const open = new Map<string, number[]>();

  const parse = (words: string[]): InstructionBody => {
    const key = words[0].toUpperCase();
    const args = words.slice(1);
    const upper: string[] = args.map((a) => a.toUpperCase());
    /** Value(s) after an option word such as FOR or ABOVE. */
    const option = (word: string) => {
      const i = upper.indexOf(word);
      return i < 0 ? null : args.slice(i + 1);
    };
    const onLine = current === LINE_ID;
    const lineOnly = key === 'INDEX' || key === 'CONVEY';
    const shared = ['WAIT', 'SIGNAL', 'SAY', 'REPEAT', 'END', 'START'].includes(key);
    if (onLine && !lineOnly && !shared && (KEYWORDS as readonly string[]).includes(key))
      fail(`${key} is for robots. The LINE section moves products with INDEX and CONVEY.`);
    if (!onLine && lineOnly) fail(`${key} belongs in the LINE section, not in a robot's program.`);

    switch (key) {
      case 'HOME':
        return { op: 'home' };
      case 'READY':
        return { op: 'ready' };
      case 'OPEN':
        return { op: 'open' };
      case 'CLOSE':
        return { op: 'close' };
      case 'MOVE': {
        const linear = upper.includes('LIN');
        const rest = args.filter((_, i) => upper[i] !== 'LIN' && upper[i] !== 'PTP');
        if (isNumber(rest[0])) {
          if (rest.length !== 3 && rest.length !== 6)
            fail('MOVE needs X Y Z in mm, or X Y Z A B C with angles in degrees.');
          const v = rest.map((w, i) => number(w, 'XYZABC'[i]));
          return {
            op: 'move',
            position: [v[0], v[1], v[2]],
            orientation: v.length === 6 ? [v[3], v[4], v[5]] : undefined,
            linear,
          };
        }
        const name = /^to$/i.test(rest[0] ?? '') ? rest[1] : rest[0];
        const above = option('ABOVE');
        return {
          op: 'move-to',
          target: target(name, 'MOVE TO'),
          above: above ? number(above[0], 'The height after ABOVE', 0, 600) : undefined,
          linear,
        };
      }
      case 'SHIFT':
        return {
          op: 'shift',
          delta: [number(args[0], 'X'), number(args[1], 'Y'), number(args[2], 'Z')],
        };
      case 'JOINTS':
        if (args.length !== 6) fail('JOINTS needs six angles in degrees, J1 to J6.');
        return { op: 'joints', deg: args.map((a, i) => number(a, `J${i + 1}`)) };
      case 'JOINT':
        return {
          op: 'joint',
          index: number(args[0]?.replace(/^j/i, ''), 'The joint', 1, 6) - 1,
          deg: number(args[1], 'The angle'),
        };
      case 'PICK': {
        const t = target(args[0], 'PICK');
        if (t.point) fail('PICK takes a part, a part type or a station, without a point.');
        const def = parts.find((p) => t.kind === 'part' && p.id === t.id);
        if (def?.product) fail(`${def.name} is a product on the line: it is too big to pick.`);
        return { op: 'pick', target: t };
      }
      case 'PLACE': {
        // "PLACE cube ON stand-b" reads naturally too: the held part is what gets placed.
        const on = Math.max(upper.indexOf('ON'), upper.indexOf('IN'), upper.indexOf('AT'));
        const t = target(on >= 0 ? args[on + 1] : args[0], 'PLACE');
        if (t.kind === 'type') fail('PLACE needs a station, a part or a point on a product.');
        const slot = option('SLOT');
        const offset = option('OFFSET');
        const yaw = option('YAW');
        const st = stations.find((s) => t.kind === 'station' && s.id === t.id);
        if (slot && !st?.slots) fail(`"${t.text}" has no numbered slots.`);
        const capacity = st?.slots ? st.slots.cols * st.slots.rows * st.slots.layers : 1;
        return {
          op: 'place',
          target: t,
          slot: slot ? number(slot[0], 'SLOT', 1, capacity) : undefined,
          offset: offset
            ? [number(offset[0], 'OFFSET X'), number(offset[1], 'OFFSET Y')]
            : undefined,
          yaw: yaw ? number(yaw[0], 'YAW', -360, 360) : undefined,
        };
      }
      case 'WELD':
      case 'GLUE':
      case 'SCREW':
      case 'INSPECT': {
        const time = option('FOR');
        return {
          op: 'process',
          process: key.toLowerCase() as ProcessOp,
          target: target(args[0], key),
          seconds: time ? number(time[0], 'The time after FOR', 0, 600) : undefined,
        };
      }
      case 'PAINT': {
        const colorName = (args[1] ?? '').toLowerCase();
        if (!(colorName in PAINT_COLORS))
          fail(`PAINT needs a colour: ${Object.keys(PAINT_COLORS).join(', ')}.`);
        return {
          op: 'paint',
          target: target(args[0], 'PAINT'),
          color: PAINT_COLORS[colorName],
          colorName,
        };
      }
      case 'WAIT': {
        const rest = upper[0] === 'FOR' ? args.slice(1) : args;
        if (!rest.length) fail('WAIT needs a time in seconds or a signal name.');
        if (isNumber(rest[0])) return { op: 'wait', seconds: number(rest[0], 'WAIT', 0, 3600) };
        return { op: 'wait-signal', signals: rest.map(slug) };
      }
      case 'SIGNAL':
        if (!args.length) fail('SIGNAL needs a name, e.g. SIGNAL done.');
        return { op: 'signal', signals: args.map(slug) };
      case 'SPEED':
        return { op: 'speed', percent: number(args[0]?.replace('%', ''), 'SPEED', 1, 100) };
      case 'START': {
        const st = args[0] ? findStation(args[0]) : undefined;
        const machines = stations.filter((s) => s.kind === 'machine');
        if (st?.kind !== 'machine')
          return fail(
            machines.length
              ? `START needs a machine: ${machines.map((m) => m.id).join(', ')}.`
              : 'This cell has no machine to START.',
          );
        const time = option('FOR') ?? args.slice(1);
        return {
          op: 'start',
          machine: st.id,
          seconds: time[0] ? number(time[0], 'The machine time', 0, 600) : 4,
        };
      }
      case 'SAY':
        return { op: 'say', message: args.join(' ') };
      case 'REPEAT': {
        const forever = !args.length || upper[0] === 'FOREVER';
        const count = forever ? Infinity : number(args[0], 'REPEAT', 1, 1000);
        return { op: 'repeat', count: Math.floor(count), end: -1 };
      }
      case 'END':
        return { op: 'end', start: -1 };
      case 'INDEX':
        if (!layout.track) fail('This cell has no line to INDEX.');
        return { op: 'index' };
      case 'CONVEY': {
        const p = args[0] ? findPart(args[0]) : undefined;
        if (!p?.product)
          return fail(
            products.length
              ? `CONVEY needs a product: ${products.map((k) => k.id).join(', ')}.`
              : 'This cell has no product on a line to CONVEY.',
          );
        const name = args[upper.indexOf('TO') + 1 || 1];
        const st = name ? findStation(name) : undefined;
        if (st?.kind !== 'stop')
          return fail(`CONVEY needs a stop: ${layout.track?.stops.join(', ') ?? 'none here'}.`);
        return { op: 'convey', product: p.id, station: st.id };
      }
      default:
        return fail(`Unknown instruction "${words[0]}".${hint(key, [...KEYWORDS])}`);
    }
  };

  source.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const text = stripComment(raw).trim();
    const words = tokenize(text.replace(/:\s*$/, ''));
    if (!words.length) return;
    const key = words[0].toUpperCase();
    try {
      if (key === 'ROBOT') {
        const want = slug(words.slice(1).join(' ')).replace(/^robot-/, '');
        const r = layout.robots.find((k) => k.id.toLowerCase() === want || slug(k.name) === want);
        if (!r) {
          current = null;
          fail(
            `There is no robot "${words.slice(1).join(' ')}" here. This cell has ${layout.robots
              .map((k) => k.id)
              .join(', ')}.`,
          );
        }
        current = r!.id;
        programFor(current);
        return;
      }
      if (key === 'LINE' && words.length === 1) {
        current = LINE_ID;
        programFor(current);
        return;
      }
      // Instructions before any ROBOT line are for the first robot.
      if (current === null) {
        if (programs.size || messages.length) return;
        current = layout.robots[0].id;
      }
      const list = programFor(current);
      const body = parse(words);
      const stack = open.get(current) ?? [];
      open.set(current, stack);
      if (body.op === 'repeat') stack.push(list.length);
      if (body.op === 'end') {
        const start = stack.pop();
        if (start === undefined) return fail('END without a REPEAT before it.');
        body.start = start;
        (list[start] as { end: number }).end = list.length;
      }
      list.push({ ...body, line, text });
    } catch (e) {
      if (!(e instanceof LineError)) throw e;
      messages.push({ line, level: 'error', message: e.message });
    }
  });

  for (const [id, stack] of open)
    for (const at of stack)
      messages.push({
        line: programs.get(id)![at].line,
        level: 'error',
        message: 'This REPEAT has no END.',
      });

  // Signals somebody waits for but nobody gives would stop the program for good.
  const all = [...programs.values()].flat();
  const given = new Set([
    ...all.flatMap((k) => (k.op === 'signal' ? k.signals : [])),
    ...all.flatMap((k) => (k.op === 'start' ? [k.machine] : [])),
  ]);
  for (const k of all)
    if (k.op === 'wait-signal')
      for (const s of k.signals)
        if (!given.has(s))
          messages.push({
            line: k.line,
            level: 'warning',
            message: `No program gives the signal "${s}", so this waits forever.${hint(s, [...given])}`,
          });

  if (!all.length && !messages.length)
    messages.push({ line: 1, level: 'error', message: 'Write at least one instruction.' });

  messages.sort((a, b) => a.line - b.line);
  return {
    ok: !messages.some((m) => m.level === 'error'),
    programs: [...programs].map(([id, instructions]) => ({ id, instructions })),
    messages,
  };
}
