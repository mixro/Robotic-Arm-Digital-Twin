import type { RobotPlacement, WorkcellDefinition } from '../../types/workcell';
import { invertRigid, multiply, rotation, translation, type Mat4 } from '../../utils/math';
import { degToRad } from '../../utils/units';
import { createObjects, type WorkObjectState } from '../workcell/objects';

/**
 * Mutual exclusion for shared areas of the cell (an interlock, as a cell PLC would provide):
 * a robot must own a zone before it moves into it, and other robots wait until it leaves.
 */
export class ZoneManager {
  private owners = new Map<string, string>();

  /** Take the zone for `robot` if it is free (or already its own). */
  acquire(zone: string, robot: string): boolean {
    const owner = this.owners.get(zone);
    if (owner && owner !== robot) return false;
    this.owners.set(zone, robot);
    return true;
  }

  owner(zone: string): string | null {
    return this.owners.get(zone) ?? null;
  }

  release(zone: string, robot: string): void {
    if (this.owners.get(zone) === robot) this.owners.delete(zone);
  }

  ownedBy(robot: string): string[] {
    const out: string[] = [];
    for (const [zone, owner] of this.owners) if (owner === robot) out.push(zone);
    return out;
  }

  releaseAll(robot: string): void {
    for (const [zone, owner] of this.owners) if (owner === robot) this.owners.delete(zone);
  }

  clear(): void {
    this.owners.clear();
  }

  snapshot(): Record<string, string> {
    return Object.fromEntries(this.owners);
  }
}

/** State the robots of one cell share: the stations, the parts, and the zone interlock. */
export interface SharedWorld {
  /** Stations and parts in world coordinates. */
  cell: WorkcellDefinition;
  /** Part poses in world coordinates (held parts: relative to the holder's TCP). */
  objects: WorkObjectState[];
  zones: ZoneManager;
  sharedStations: Set<string>;
  /** Robot names by id, for operator messages. */
  robotNames: Map<string, string>;
}

export function createSharedWorld(
  cell: WorkcellDefinition,
  sharedStations: string[] = [],
): SharedWorld {
  return {
    cell,
    objects: createObjects(cell),
    zones: new ZoneManager(),
    sharedStations: new Set(sharedStations),
    robotNames: new Map(),
  };
}

export const DEFAULT_PLACEMENT: RobotPlacement = {
  id: 'A',
  name: 'Robot A',
  position: [0, 0],
  yawDeg: 0,
};

/** World pose of a robot base. */
export const placementMatrix = (p: RobotPlacement): Mat4 =>
  multiply(translation(p.position[0], p.position[1], 0), rotation('z', degToRad(p.yawDeg)));

/**
 * The cell's stations expressed in a robot's base frame. Quarter-turn yaw keeps them
 * axis-aligned, so the same box tests work in every robot's frame.
 */
export function cellInFrame(cell: WorkcellDefinition, p: RobotPlacement): WorkcellDefinition {
  if (p.position[0] === 0 && p.position[1] === 0 && p.yawDeg === 0) return cell;
  const inv = invertRigid(placementMatrix(p));
  const swap = p.yawDeg === 90 || p.yawDeg === 270;
  return {
    ...cell,
    stations: cell.stations.map((s) => {
      const [x, y] = s.center;
      const lx = inv[0] * x + inv[1] * y + inv[3];
      const ly = inv[4] * x + inv[5] * y + inv[7];
      const [w, d, h] = s.size;
      return {
        ...s,
        center: [Math.round(lx * 1e6) / 1e6, Math.round(ly * 1e6) / 1e6],
        size: swap ? [d, w, h] : [w, d, h],
      };
    }),
  };
}
