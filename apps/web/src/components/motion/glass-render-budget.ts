/** Raster budget affects only the decorative shader, never text or card layout. */
export function glassRenderBudget(width: number, height: number, profile: { dpr: number; compact: boolean; lowPower: boolean }) {
  const area = Math.max(1, width * height);
  const pixels = profile.lowPower ? 100_000 : profile.compact ? 140_000 : 300_000;
  const ratio = Math.min(Math.max(0.1, profile.dpr), profile.compact ? 1 : 1.25, Math.sqrt(pixels / area));
  return { width: Math.max(1, Math.round(width * ratio)), height: Math.max(1, Math.round(height * ratio)), frameMs: 1000 / (profile.lowPower ? 15 : profile.compact ? 20 : 24) };
}
