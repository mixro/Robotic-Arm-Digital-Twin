import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Vec3 } from '../types/robot';

const textures = new Map<string, CanvasTexture>();

function textTexture(text: string, color: string, aspect: number): CanvasTexture {
  const key = `${text}|${color}|${aspect}`;
  const known = textures.get(key);
  if (known) return known;
  const c = document.createElement('canvas');
  c.height = 128;
  c.width = Math.round(128 * aspect);
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.font = '700 104px "IBM Plex Sans", system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, 70, c.width - 8);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  textures.set(key, t);
  return t;
}

/** Printed lettering on a surface. The plane faces +Z before `turn` is applied. */
export function Decal({
  text,
  size,
  at,
  turn = [0, 0, 0],
  color = '#ffffff',
}: {
  text: string;
  /** Width and height in mm. */
  size: [number, number];
  at: Vec3;
  turn?: Vec3;
  color?: string;
}) {
  return (
    <mesh position={at} rotation={turn}>
      <planeGeometry args={size} />
      <meshStandardMaterial
        map={textTexture(text, color, size[0] / size[1])}
        transparent
        roughness={0.5}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}
