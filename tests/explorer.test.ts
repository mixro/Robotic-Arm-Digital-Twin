import { describe, expect, it } from 'vitest';
import { illustrativeArm } from '../src/data/robots/illustrative-6axis';
import { armPose, cubePosition, PERIOD } from '../src/features/explorer/cycle';
import { DEPARTMENTS } from '../src/features/explorer/departments';
import { forwardKinematics } from '../src/simulation/kinematics/fk';

describe('System explorer', () => {
  it('has unique ids and links that lead somewhere', () => {
    const ids = DEPARTMENTS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const d of DEPARTMENTS) {
      const parts = d.parts.map((p) => p.id);
      expect(new Set(parts).size, d.id).toBe(parts.length);
      for (const p of d.parts) {
        expect(Boolean(p.model) !== Boolean(p.arm), `${d.id}/${p.id}`).toBe(true);
        if (p.opens) expect(ids).toContain(p.opens);
        if (p.detailOf) expect(parts).toContain(p.detailOf);
      }
    }
  });

  it('builds every part as a clean mesh', () => {
    for (const d of DEPARTMENTS)
      for (const p of d.parts)
        for (const { geometry } of p.model?.().build() ?? []) {
          geometry.computeBoundingSphere();
          expect(geometry.boundingSphere!.radius, `${d.id}/${p.id}`).toBeGreaterThan(0);
        }
  });

  it('keeps the part between the fingers while the demo arm carries it', () => {
    for (let t = 2.7; t <= 6.3; t += 0.1) {
      const { position } = forwardKinematics(illustrativeArm, armPose(t).q);
      const cube = cubePosition(t);
      position.forEach((v, i) => expect(v).toBeCloseTo(cube[i], 3));
    }
    // The cycle closes: the arm ends where it starts.
    const a = armPose(0).q;
    armPose(PERIOD - 1e-6).q.forEach((v, i) => expect(v).toBeCloseTo(a[i], 3));
  });
});
