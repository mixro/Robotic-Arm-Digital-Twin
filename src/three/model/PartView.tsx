import { useEffect, useMemo } from 'react';
import type { MeshStandardMaterial } from 'three';
import { createFinish, HIGHLIGHT_EMISSIVE, sharedFinish, type Finish } from './materials';
import type { PartModel } from './solid';

/** A fixed part that shares its materials with everything else. */
export function PartView({ model, shadow = true }: { model: PartModel; shadow?: boolean }) {
  return (
    <>
      {model.map(({ finish, geometry }) => (
        <mesh
          key={finish}
          geometry={geometry}
          material={sharedFinish(finish)}
          castShadow={shadow && finish !== 'glass'}
          receiveShadow
        />
      ))}
    </>
  );
}

/** Opacity of a housing in the X-ray view. */
const XRAY_OPACITY = 0.14;

/** A part with its own materials: it can light up when selected and turn see-through. */
export function PickablePart({
  model,
  selected,
  xray = false,
}: {
  model: PartModel;
  selected: boolean;
  xray?: boolean;
}) {
  const materials = useMemo(
    () =>
      new Map<Finish, MeshStandardMaterial>(model.map((m) => [m.finish, createFinish(m.finish)])),
    [model],
  );
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  useEffect(() => {
    materials.forEach((m, finish) => {
      if (!finish.startsWith('lamp')) m.emissive.setHex(selected ? HIGHLIGHT_EMISSIVE : 0);
      if (finish === 'glass') return;
      m.transparent = xray;
      m.opacity = xray ? XRAY_OPACITY * (selected ? 2.2 : 1) : 1;
      m.depthWrite = !xray;
      m.needsUpdate = true;
    });
  }, [materials, selected, xray]);
  return (
    <>
      {model.map(({ finish, geometry }) => (
        <mesh
          key={finish}
          geometry={geometry}
          material={materials.get(finish)}
          castShadow={finish !== 'glass'}
          receiveShadow={!xray}
        />
      ))}
    </>
  );
}
