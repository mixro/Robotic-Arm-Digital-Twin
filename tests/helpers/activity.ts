import { describe, expect, it } from 'vitest';
import { illustrativeArm as arm } from '../../src/data/robots/illustrative-6axis';
import { CELL_LAYOUTS } from '../../src/data/workcells/handover-cell';
import { Cell } from '../../src/simulation/cell/cell';
import { compileScript } from '../../src/simulation/script/language';
import { getPosition } from '../../src/utils/math';

/**
 * Runs every activity for a number of arms from start to end at full speed, on the real
 * controllers with collision checking on. Called from one test file per arm count so that they
 * run in parallel.
 */
export function testActivities(arms: number): void {
  const layouts = CELL_LAYOUTS.filter((l) => l.robots.length === arms);

  describe(`${arms} arm${arms === 1 ? '' : 's'}`, () => {
    it('has at least four activities, one of them building a car', () => {
      expect(layouts.length).toBeGreaterThanOrEqual(4);
      expect(new Set(layouts.map((l) => l.name)).size).toBe(layouts.length);
      expect(layouts.some((l) => /car/i.test(l.name))).toBe(true);
    });

    it.each(layouts.filter((l) => l.job === 'script').map((l) => [l.name, l] as const))(
      '%s runs to the end',
      (_, layout) => {
        const compiled = compileScript(layout.script!, layout);
        expect(compiled.messages).toEqual([]);
        // Every robot has something to do.
        for (const r of layout.robots)
          expect(compiled.programs.some((p) => p.id === r.id && p.instructions.length > 2)).toBe(
            true,
          );

        const cell = new Cell(layout, arm);
        cell.broadcast({ type: 'SET_MODE', mode: 'auto' });
        cell.broadcast({ type: 'SET_SPEED', value: 1 });
        expect(cell.runScript(false)).toEqual({ ok: true });
        for (let i = 0; i < 400_000 && cell.script.isRunning; i++) cell.tick(0.001);

        const s = cell.scriptSnapshot();
        expect(s.error).toBeNull();
        expect(s.programs.every((p) => p.status === 'done')).toBe(true);
        if (s.products) expect(s.products.done).toBe(s.products.total);
        // Everything the text places on a product is there, and nothing fell on the floor.
        const placed = compiled.programs.flatMap((p) =>
          p.instructions.flatMap((i) =>
            i.op === 'place' && i.target.point ? [i.target.point] : [],
          ),
        );
        for (const product of cell.world.objects.filter((o) => o.def.product))
          for (const point of placed)
            expect(
              cell.world.objects.some(
                (o) => o.fitted?.product === product.def.id && o.fitted.point === point,
              ),
              `${product.def.id}.${point}`,
            ).toBe(true);
        for (const o of cell.world.objects) {
          expect(o.heldBy).toBeNull();
          expect(getPosition(o.pose)[2]).toBeGreaterThan(50);
        }
      },
      120_000,
    );
  });
}
