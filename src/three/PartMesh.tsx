import { Edges, RoundedBox } from '@react-three/drei';
import { useMemo, type ReactNode } from 'react';
import { CanvasTexture } from 'three';
import type { PartShape } from '../types/workcell';

/**
 * How each kind of part looks. Local frame: mm, Z up, origin at the part's centre. The outlines
 * match the size used for gripping and collision checks; the rest is decoration.
 */
export function PartMesh({
  shape,
  dims,
  color,
}: {
  shape: PartShape;
  dims: [number, number, number];
  color: number;
}) {
  const [w, d, h] = dims;
  const paint = <meshStandardMaterial color={color} roughness={0.38} metalness={0.15} />;
  const metal = <meshStandardMaterial color={color} roughness={0.35} metalness={0.6} />;
  switch (shape) {
    case 'cylinder':
      return (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[w / 2, w / 2, h, 28]} />
            <meshStandardMaterial color={color} roughness={0.35} metalness={0.25} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, h / 2 - 2]}>
            <cylinderGeometry args={[w / 2 - 3, w / 2 - 3, 5, 28]} />
            <meshStandardMaterial color={0xd9dfe5} roughness={0.3} metalness={0.6} />
          </mesh>
        </group>
      );
    case 'wheel':
      return (
        <group>
          <mesh castShadow>
            <cylinderGeometry args={[w / 2, w / 2, d, 36]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
          <mesh>
            <cylinderGeometry args={[w * 0.32, w * 0.32, d + 2, 28]} />
            <meshStandardMaterial color={0xc4ccd4} roughness={0.25} metalness={0.8} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} rotation={[0, (i * 2 * Math.PI) / 5, 0]} position={[0, 0, 0]}>
              <boxGeometry args={[w * 0.6, d + 4, 5]} />
              <meshStandardMaterial color={0x8a949e} roughness={0.3} metalness={0.7} />
            </mesh>
          ))}
        </group>
      );
    case 'door':
      return (
        <group>
          <mesh castShadow>
            <boxGeometry args={[w, d, h]} />
            {paint}
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[-w * 0.3, (s * d) / 2, h * 0.24]}>
              <boxGeometry args={[18, 4, 5]} />
              <meshStandardMaterial color={0xd9dfe5} metalness={0.8} roughness={0.25} />
            </mesh>
          ))}
          <Edges color={0x20262c} />
        </group>
      );
    case 'cabin':
      return <Cabin dims={dims} color={color} />;
    case 'seat':
      return (
        <group>
          <RoundedBox args={[w, d, h * 0.4]} radius={5} position={[0, 0, -h * 0.3]} castShadow>
            {paint}
          </RoundedBox>
          <RoundedBox args={[w * 0.3, d, h]} radius={5} position={[-w * 0.35, 0, 0]} castShadow>
            {paint}
          </RoundedBox>
        </group>
      );
    case 'engine':
      return (
        <group>
          <mesh castShadow>
            <boxGeometry args={[w, d, h]} />
            {metal}
          </mesh>
          {[-0.36, -0.12, 0.12, 0.36].map((k) => (
            <mesh key={k} position={[k * w, 0, 0]}>
              <boxGeometry args={[w * 0.05, d + 2, h * 0.86]} />
              <meshStandardMaterial color={0x3b434c} roughness={0.7} />
            </mesh>
          ))}
        </group>
      );
    case 'chip':
      return (
        <group>
          <mesh castShadow>
            <boxGeometry args={[w, d, h]} />
            <meshStandardMaterial color={color} roughness={0.55} metalness={0.2} />
            <Edges color={0x0c0e11} />
          </mesh>
          <mesh position={[0, 0, h / 2 + 0.4]}>
            <planeGeometry args={[w * 0.62, d * 0.62]} />
            <meshStandardMaterial color={0xb8c2cc} metalness={0.6} roughness={0.35} />
          </mesh>
        </group>
      );
    case 'light':
      return (
        <mesh>
          <boxGeometry args={dims} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} />
        </mesh>
      );
    case 'chassis':
      return <Chassis dims={dims} color={color} />;
    case 'crate':
      return (
        <group>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[w, d, h]} />
            {paint}
            <Edges color={0x2a2520} />
          </mesh>
          {[
            [0, d / 2 - 4, w, 8],
            [0, -d / 2 + 4, w, 8],
            [w / 2 - 4, 0, 8, d],
            [-w / 2 + 4, 0, 8, d],
          ].map(([x, y, sx, sy], i) => (
            <mesh key={i} position={[x, y, h / 2 + 11]} castShadow>
              <boxGeometry args={[sx, sy, 22]} />
              {paint}
            </mesh>
          ))}
        </group>
      );
    case 'board':
      return <Board dims={dims} color={color} />;
    case 'frame':
    case 'panel':
      return (
        <mesh castShadow receiveShadow>
          <boxGeometry args={dims} />
          {shape === 'frame' ? metal : paint}
          <Edges color={0x2a3038} />
        </mesh>
      );
    default:
      return (
        <RoundedBox
          args={dims}
          radius={Math.min(2.5, Math.min(...dims) / 4)}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color={color} roughness={0.42} metalness={0.05} />
        </RoundedBox>
      );
  }
}

/** Glass house of the car: tapered windows with a painted roof and pillars. */
function Cabin({ dims: [w, d, h], color }: { dims: [number, number, number]; color: number }) {
  const slope = Math.PI / 5;
  const rise = h - 8;
  const pillar = (x: number, y: number, tilt: number): ReactNode => (
    <mesh key={`${x}:${y}`} position={[x, y, -3]} rotation={[0, tilt, 0]} castShadow>
      <boxGeometry args={[7, 6, rise / Math.cos(slope) - 4]} />
      <meshStandardMaterial color={color} roughness={0.38} metalness={0.15} />
    </mesh>
  );
  const glass = (
    <meshPhysicalMaterial
      color={0x7fb0d0}
      transparent
      opacity={0.42}
      roughness={0.08}
      metalness={0.1}
    />
  );
  const roof = w - 2 * rise * Math.tan(slope);
  const mid = (w + roof) / 4;
  return (
    <group>
      <RoundedBox args={[roof + 12, d - 6, 9]} radius={4} position={[0, 0, h / 2 - 4.5]} castShadow>
        <meshStandardMaterial color={color} roughness={0.38} metalness={0.15} />
      </RoundedBox>
      {[-1, 1].flatMap((s) => [
        pillar(mid, s * (d / 2 - 4), -slope),
        pillar(-mid, s * (d / 2 - 4), slope),
        <mesh key={s} position={[4, s * (d / 2 - 4), -3]}>
          <boxGeometry args={[7, 6, rise]} />
          <meshStandardMaterial color={color} roughness={0.38} metalness={0.15} />
        </mesh>,
      ])}
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * mid, 0, -3]} rotation={[0, -s * slope, 0]}>
          <boxGeometry args={[2, d - 14, rise / Math.cos(slope) - 4]} />
          {glass}
        </mesh>
      ))}
      {[1, -1].map((s) => (
        <mesh key={s} position={[0, s * (d / 2 - 4), -3]}>
          <boxGeometry args={[(w + roof) / 2 - 8, 2, rise]} />
          {glass}
        </mesh>
      ))}
    </group>
  );
}

/** Rolling chassis on its skid: floor, front and rear bays, sills, lights and axles. */
function Chassis({ dims: [w, d, h], color }: { dims: [number, number, number]; color: number }) {
  const paint = <meshStandardMaterial color={color} roughness={0.38} metalness={0.15} />;
  const dark = <meshStandardMaterial color={0x23282e} roughness={0.8} />;
  const floor = h / 2;
  const wall = (x: number, y: number, sx: number, sy: number, sz: number, key: string) => (
    <mesh key={key} position={[x, y, floor + sz / 2 - 1]} castShadow>
      <boxGeometry args={[sx, sy, sz]} />
      {paint}
    </mesh>
  );
  return (
    <group>
      {/* Skid */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, s * 38, -h / 2 + 6]} castShadow>
          <boxGeometry args={[w - 60, 12, 12]} />
          <meshStandardMaterial color={0xd28e05} roughness={0.6} />
        </mesh>
      ))}
      {[-120, 0, 120].map((x) => (
        <mesh key={x} position={[x, 0, -h / 2 + 20]}>
          <boxGeometry args={[12, 84, 18]} />
          <meshStandardMaterial color={0xd28e05} roughness={0.6} />
        </mesh>
      ))}
      {/* Axles */}
      {[138, -138].map((x) => (
        <mesh key={x} position={[x, 0, 14]}>
          <cylinderGeometry args={[6, 6, d + 14, 14]} />
          <meshStandardMaterial color={0x9aa3ad} metalness={0.7} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0, floor - 7]} castShadow receiveShadow>
        <boxGeometry args={[w - 10, d - 8, 14]} />
        {dark}
      </mesh>
      {/* Sills under the doors, bay walls front and rear */}
      {[-1, 1].flatMap((s) => [
        wall(4, s * (d / 2 - 3), 130, 6, 10, `sill${s}`),
        wall(143, s * (d / 2 - 3), 126, 6, 52, `front${s}`),
        wall(-143, s * (d / 2 - 3), 126, 6, 52, `rear${s}`),
      ])}
      {wall(w / 2 - 6, 0, 8, d - 6, 50, 'nose')}
      {wall(-w / 2 + 6, 0, 8, d - 6, 50, 'tail')}
      {wall(80, 0, 5, d - 12, 48, 'firewall')}
      {wall(-88, 0, 5, d - 12, 48, 'bulkhead')}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[w / 2 - 1, s * 50, floor + 34]}>
            <boxGeometry args={[4, 30, 13]} />
            <meshStandardMaterial color={0xfff6d8} emissive={0xfff1c0} emissiveIntensity={0.7} />
          </mesh>
          <mesh position={[-w / 2 + 1, s * 50, floor + 34]}>
            <boxGeometry args={[4, 30, 11]} />
            <meshStandardMaterial color={0xc02020} emissive={0xa01010} emissiveIntensity={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Printed circuit board with copper traces. */
function Board({ dims, color }: { dims: [number, number, number]; color: number }) {
  const texture = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 270;
    c.height = 180;
    const g = c.getContext('2d')!;
    g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    g.fillRect(0, 0, 270, 180);
    g.strokeStyle = '#c9a94a';
    g.lineWidth = 1.4;
    for (let i = 0; i < 26; i++) {
      const y = 8 + i * 6.6;
      const x = 20 + ((i * 53) % 90);
      g.beginPath();
      g.moveTo(8, y);
      g.lineTo(x, y);
      g.lineTo(x + 14, y + (i % 2 ? 10 : -10));
      g.lineTo(150 + ((i * 37) % 100), y + (i % 2 ? 10 : -10));
      g.stroke();
    }
    return new CanvasTexture(c);
  }, [color]);
  return (
    <group>
      <mesh castShadow receiveShadow>
        <boxGeometry args={dims} />
        <meshStandardMaterial color={color} roughness={0.5} />
        <Edges color={0x0f3d23} />
      </mesh>
      <mesh position={[0, 0, dims[2] / 2 + 0.3]}>
        <planeGeometry args={[dims[0] - 4, dims[1] - 4]} />
        <meshStandardMaterial map={texture} roughness={0.5} />
      </mesh>
    </group>
  );
}
