import { describe, expect, it } from 'vitest';
import { examplesFor } from '../src/data/scripts/examples';
import { CELL_LAYOUTS } from '../src/data/workcells/handover-cell';
import { addInstruction } from '../src/features/script/edit';
import { compileScript } from '../src/simulation/script/language';

describe('adding instructions from the form', () => {
  it('starts a section, appends to it, and keeps the sections apart', () => {
    let t = addInstruction('', 'A', 'PICK cube').text;
    t = addInstruction(t, 'B', 'WAIT done').text;
    const r = addInstruction(t, 'A', 'SIGNAL done');
    expect(r.text).toBe('ROBOT A\n  PICK cube\n  SIGNAL done\n\nROBOT B\n  WAIT done\n');
    expect(r.line).toBe(3);
  });

  it('indents loops', () => {
    let t = 'ROBOT A\n';
    for (const l of ['REPEAT 2', 'HOME', 'READY', 'END', 'HOME'])
      t = addInstruction(t, 'A', l).text;
    expect(t).toBe('ROBOT A\n  REPEAT 2\n    HOME\n    READY\n  END\n  HOME\n');
  });
});

describe('ready-made instructions', () => {
  it.each(CELL_LAYOUTS.map((l) => [l.id, l] as const))('%s: all compile cleanly', (_, layout) => {
    for (const x of examplesFor(layout)) expect(compileScript(x.text, layout).messages).toEqual([]);
  });
});
