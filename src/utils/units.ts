export const DEG = Math.PI / 180;
export const degToRad = (deg: number): number => deg * DEG;
export const radToDeg = (rad: number): number => rad / DEG;
export const degArrayToRad = (deg: readonly number[]): number[] => deg.map(degToRad);
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Fixed-decimal display that never shows "-0.0". */
export const fmt = (v: number, digits = 1): string => {
  const s = v.toFixed(digits);
  return Number(s) === 0 ? (0).toFixed(digits) : s;
};
