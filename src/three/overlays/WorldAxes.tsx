import { useMemo } from 'react';
import { ArrowHelper, Group, Vector3 } from 'three';

/** Base-frame axes drawn beside the robot (mm, Z-up): X red, Y green, Z blue. */
export function WorldAxes({ origin = [-420, -420, 1] as [number, number, number], length = 220 }) {
  const group = useMemo(() => {
    const g = new Group();
    const o = new Vector3(...origin);
    (
      [
        [new Vector3(1, 0, 0), 0xff5a5a],
        [new Vector3(0, 1, 0), 0x58d68d],
        [new Vector3(0, 0, 1), 0x4ea1ff],
      ] as const
    ).forEach(([dir, color]) => g.add(new ArrowHelper(dir, o, length, color, 34, 16)));
    return g;
  }, [origin, length]);
  return <primitive object={group} />;
}
