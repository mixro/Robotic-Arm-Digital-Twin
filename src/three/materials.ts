import { MeshStandardMaterial } from 'three';
import type { MaterialKey } from '../types/robot';

const SPECS: Record<MaterialKey, { color: number; roughness: number; metalness: number }> = {
  orange: { color: 0xf26a1b, roughness: 0.42, metalness: 0.12 },
  graphite: { color: 0x2b3038, roughness: 0.5, metalness: 0.15 },
  steel: { color: 0x9aa3ad, roughness: 0.28, metalness: 0.75 },
  darkSteel: { color: 0x5a636e, roughness: 0.35, metalness: 0.5 },
};

/** Fresh material per link so a selected link can be highlighted on its own. */
export const createMaterial = (key: MaterialKey): MeshStandardMaterial =>
  new MeshStandardMaterial(SPECS[key]);

export const HIGHLIGHT_EMISSIVE = 0x4a1e00;
