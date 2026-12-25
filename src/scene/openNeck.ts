import { BufferGeometry, Vector3 } from 'three';

// Both downloaded meshes have a triangulated film across their mouth. Only the
// mounted instances need an opening. Keep the original vertices, rim and UVs.
export function openNeck(source: BufferGeometry, tube: boolean) {
  const result = source.clone();
  const indices = source.index;
  if (!indices) throw new Error('气体装置需要带索引的玻璃器皿模型');
  result.computeBoundingBox();
  const box = result.boundingBox!;
  const center = box.getCenter(new Vector3());
  const height = box.max.y - box.min.y;
  const radius = (box.max.x - box.min.x) * (tube ? 0.396 : 0.31);
  const pos = source.getAttribute('position');
  const inside = (i: number) => pos.getY(i) > box.max.y - 0.035 * height
    && Math.hypot(pos.getX(i) - center.x, pos.getZ(i) - center.z) < radius;
  const faces = [];
  for (let i = 0; i < indices.count; i += 3) {
    const a = indices.getX(i), b = indices.getX(i + 1), c = indices.getX(i + 2);
    if (!inside(a) && !inside(b) && !inside(c)) faces.push(a, b, c);
  }
  if (faces.length === indices.count || !faces.length) throw new Error('气体装置的瓶口网格与预期不符');
  return result.setIndex(faces);
}
