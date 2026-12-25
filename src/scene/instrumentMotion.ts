// Shared by the dose animation and the renderer. The Blender mesh vertices are
// already in apparatus coordinates. Scale about the neck and wet tip, not the origin.
export function dropperPose(squeeze: number, charge: number) {
  const pressure = Math.min(1, Math.max(0, squeeze));
  const wet = Math.min(1, Math.max(0, charge));
  const width = 1 - .245 * pressure;
  const length = 1 + .042 * pressure;
  const fill = .012 + .988 * wet;
  return { width, length, bulbY: .53 * (1 - length), fill, columnY: .012 * (1 - fill) };
}

// Local section of the new 1.12 high transfer flask. The wide interior narrows
// to a 0.0975 neck. Keep the free surface inside the wall at every tilt.
export function stockRadius(y: number) {
  return Math.max(.095, .296 - .33 * Math.max(0, y - .09));
}

// Stable groups of nearby grains give an irregular floc boundary. Keep each
// seed independent from the camera so orbiting never redistributes the solids.
export function flocSeed(index: number) {
  const cluster = Math.floor(index / 7);
  const hash = (n: number) => { const v = Math.sin(n * 71.731 + 1.912) * 31415.9265; return v - Math.floor(v); };
  const azimuth = cluster * 2.3999632297 + hash(cluster) * .64;
  const r = Math.sqrt(hash(cluster + 177)) * .79;
  const offset = index % 7 === 0 ? 0 : .034 + hash(index + 83) * .086;
  const local = index * 2.3999632297;
  const x = Math.cos(azimuth) * r + Math.cos(local) * offset;
  const z = Math.sin(azimuth) * r + Math.sin(local) * offset;
  return {
    radius: Math.hypot(x, z), angle: Math.atan2(x, z),
    birth: .84 * hash(cluster + 521) + .16 * hash(index + 306),
    height: .87 * hash(cluster + 76) + .13 * hash(index + 410),
    size: .16 + .52 * hash(cluster + 19) + .32 * hash(index + 24),
    speed: .82 * hash(cluster + 425) + .18 * hash(index + 313),
  };
}
