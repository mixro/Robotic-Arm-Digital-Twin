import { MeshPhysicalMaterial, MeshStandardMaterial, type Material } from 'three';

/** Surface finishes of every modelled part, from painted castings to circuit boards. */
export type Finish =
  | 'paint'
  | 'cast'
  | 'steel'
  | 'dark'
  | 'black'
  | 'rubber'
  | 'copper'
  | 'brass'
  | 'pcb'
  | 'yellow'
  | 'red'
  | 'blue'
  | 'green'
  | 'white'
  | 'grey'
  | 'profile'
  | 'wood'
  | 'glass'
  | 'mesh'
  | 'lampRed'
  | 'lampAmber'
  | 'lampGreen'
  | 'lampBlue'
  | 'lampWhite';

interface Spec {
  color: number;
  roughness: number;
  metalness: number;
  clearcoat?: number;
  emissive?: number;
  opacity?: number;
}

const SPECS: Record<Finish, Spec> = {
  paint: { color: 0xf0600f, roughness: 0.42, metalness: 0, clearcoat: 0.55 },
  cast: { color: 0x3a3f45, roughness: 0.62, metalness: 0.35 },
  steel: { color: 0xc3c9cf, roughness: 0.28, metalness: 0.92 },
  dark: { color: 0x6b737c, roughness: 0.38, metalness: 0.85 },
  black: { color: 0x1b1e22, roughness: 0.55, metalness: 0.05 },
  rubber: { color: 0x15171a, roughness: 0.92, metalness: 0 },
  copper: { color: 0xc8713a, roughness: 0.32, metalness: 0.9 },
  brass: { color: 0xc9a24a, roughness: 0.32, metalness: 0.9 },
  pcb: { color: 0x14633c, roughness: 0.5, metalness: 0.05 },
  yellow: { color: 0xf2b705, roughness: 0.5, metalness: 0 },
  red: { color: 0xc22a2a, roughness: 0.42, metalness: 0 },
  blue: { color: 0x1f5fae, roughness: 0.5, metalness: 0 },
  green: { color: 0x2f8f5b, roughness: 0.5, metalness: 0 },
  white: { color: 0xe6e9ec, roughness: 0.45, metalness: 0 },
  grey: { color: 0x8d959d, roughness: 0.55, metalness: 0.1 },
  profile: { color: 0xaeb6be, roughness: 0.42, metalness: 0.75 },
  wood: { color: 0xb98550, roughness: 0.88, metalness: 0 },
  glass: { color: 0x9cc4dc, roughness: 0.06, metalness: 0, opacity: 0.22 },
  mesh: { color: 0x20242a, roughness: 0.6, metalness: 0.4 },
  lampRed: { color: 0x70201f, roughness: 0.3, metalness: 0, emissive: 0xff2a20 },
  lampAmber: { color: 0x7a5312, roughness: 0.3, metalness: 0, emissive: 0xffa31a },
  lampGreen: { color: 0x1d5c38, roughness: 0.3, metalness: 0, emissive: 0x25e07a },
  lampBlue: { color: 0x1c4a78, roughness: 0.3, metalness: 0, emissive: 0x3d9dff },
  lampWhite: { color: 0xd9dee3, roughness: 0.3, metalness: 0, emissive: 0xffffff },
};

/** A new material, for parts that are highlighted or faded on their own. */
export function createFinish(key: Finish): MeshStandardMaterial {
  const { clearcoat, opacity, emissive, ...s } = SPECS[key];
  const m = clearcoat
    ? new MeshPhysicalMaterial({ ...s, clearcoat, clearcoatRoughness: 0.28 })
    : new MeshStandardMaterial(s);
  if (emissive !== undefined) m.emissive.setHex(emissive);
  if (opacity !== undefined) {
    m.transparent = true;
    m.opacity = opacity;
    m.depthWrite = false;
  }
  return m;
}

const shared = new Map<Finish, Material>();

/** One material for every fixed object with this finish. Do not change or dispose it. */
export function sharedFinish(key: Finish): Material {
  let m = shared.get(key);
  if (!m) shared.set(key, (m = createFinish(key)));
  return m;
}

export const HIGHLIGHT_EMISSIVE = 0x5a2a08;
