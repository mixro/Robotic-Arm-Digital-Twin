import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute, Line, LineDashedMaterial } from 'three';
import { forwardKinematics } from '../../simulation/kinematics/fk';
import { linearPoseAt } from '../../simulation/trajectory/linear';
import { sampleJointMove } from '../../simulation/trajectory/profiles';
import { useRobotStore } from '../../store/robotStore';
import { useUiStore } from '../../store/uiStore';
import { getPosition } from '../../utils/math';

const SAMPLES = 80;

/** Dashed preview of the TCP path the active motion will follow. */
export function PlannedPath() {
  const motion = useRobotStore((s) => s.activeMotion);
  const def = useRobotStore((s) => s.definition);
  const visible = useUiStore((s) => s.showPath);

  const line = useMemo(() => {
    if (!motion) return null;
    const pts: number[] = [];
    for (let k = 0; k <= SAMPLES; k++) {
      const u = k / SAMPLES;
      const p =
        motion.kind === 'linear'
          ? getPosition(linearPoseAt(motion.plan, u))
          : forwardKinematics(def, sampleJointMove(motion.plan, u * motion.plan.duration).q)
              .position;
      pts.push(...p);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pts, 3));
    const l = new Line(
      g,
      new LineDashedMaterial({
        color: motion.kind === 'linear' ? 0x4ea1ff : 0x58d68d,
        dashSize: 12,
        gapSize: 8,
      }),
    );
    l.computeLineDistances();
    l.frustumCulled = false;
    return l;
  }, [motion, def]);

  useEffect(
    () => () => {
      if (!line) return;
      line.geometry.dispose();
      (line.material as LineDashedMaterial).dispose();
    },
    [line],
  );

  if (!line || !visible) return null;
  return <primitive object={line} />;
}
