import { slug } from '../../simulation/script/language';

/**
 * Add an instruction to a program text: at the end of the robot's section, or in a new section
 * if the robot (or the line) has none yet. Returns the new text and the line it went to.
 */
export function addInstruction(
  text: string,
  section: string,
  instruction: string,
): { text: string; line: number } {
  const lines = text.replace(/\s+$/, '').split('\n');
  const isHeader = (l: string) => /^\s*(robot\b.*|line)\s*:?\s*(#.*)?$/i.test(l);
  const wanted = section === 'LINE' ? 'line' : `robot-${section.toLowerCase()}`;
  const headerOf = (l: string) => slug(l.replace(/#.*$/, ''));
  const start = lines.findIndex((l) => isHeader(l) && headerOf(l) === wanted);
  if (start < 0) {
    const empty = lines.every((l) => !l.trim());
    const head = section === 'LINE' ? 'LINE' : `ROBOT ${section}`;
    const out = [...(empty ? [] : [...lines, '']), head, `  ${instruction}`];
    return { text: `${out.join('\n')}\n`, line: out.length };
  }
  let end = start + 1;
  while (end < lines.length && !isHeader(lines[end])) end++;
  while (end > start + 1 && !lines[end - 1].trim()) end--;
  // Inside an open REPEAT the new line belongs to the loop: indent like the line above.
  const above = lines[end - 1];
  const opens = /^\s*repeat\b/i.test(above);
  const base = end - 1 === start ? '  ' : (above.match(/^\s*/)?.[0] ?? '  ');
  const closing = /^end$/i.test(instruction.trim());
  const indent = opens ? `${base}  ` : closing ? base.replace(/ {2}$/, '') || '  ' : base;
  lines.splice(end, 0, `${indent}${instruction}`);
  return { text: `${lines.join('\n')}\n`, line: end + 1 };
}
