import { readFileSync } from 'node:fs';
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// The fillet ends at 0.053. Linear interpolation matches the actual mesh rings.
const heel = [[0.045, 0.3402], [0.046, 0.3406], [0.048, 0.3411], [0.053, 0.3415]];
export function innerRadius(y, beaker) {
  if (!beaker) return 0.1485;
  for (let i = 1; i < heel.length; i++) {
    const [a, start] = heel[i - 1];
    const [b, end] = heel[i];
    if (y <= b) return start + (end - start) * (y - a) / (b - a);
  }
  return 0.3415;
}

export async function inspectGlass(path, id, profile, thermal) {
  const beaker = id === 'beaker';
  const outer = beaker ? 0.358 : 0.16635;
  const bytes = readFileSync(path);
  function check(ok, detail) {
    if (!ok) throw new Error(id + ' — ' + detail);
  }
  check(bytes.toString('ascii', 0, 4) === 'glTF' && bytes.readUInt32LE(4) === 2 &&
    bytes.readUInt32LE(8) === bytes.length, 'invalid GLB header or length');
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  const bounds = new Box3().setFromObject(scene);
  let triangles = 0, marks = 0, glass = 0;
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    check(mesh.geometry.hasAttribute('normal'), 'missing normals');
    mesh.material.side = DoubleSide;
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
    if (mesh.material.name.startsWith('FiredGraduation')) marks++;
    if (mesh.material.name.startsWith('BoroShell')) glass++;
  });
  check(glass === 1 && marks === Number(beaker), 'shell or graduation missing');
  check(Math.abs(bounds.min.y) < 1e-5 && Math.abs(bounds.max.y - profile.mouth) < 1e-5, 'base or mouth datum');
  if (beaker) check(-bounds.min.x - bounds.max.x > 0.05, 'missing pour lip');
  const ray = new Raycaster();
  const down = new Vector3(0, -1, 0);
  const origin = new Vector3();
  function cast(x, y, z, vector) {
    ray.set(origin.set(x, y, z), vector);
    // Collapse only shared edges at the same distance, never opposite material surfaces.
    return ray.intersectObject(scene, true).filter((hit, i, a) => !i || hit.distance - a[i - 1].distance > 1e-7);
  }
  const floor = cast(0, 2, 0, down);
  check(floor.length === 2 && Math.abs(floor[0].point.y - (beaker ? 0.045 : 0.022)) < 0.0001,
    'closed mouth or missing bottom');
  const sections = beaker ? [0.0464, 0.0477, 0.0483, 0.05, 0.0519, 0.054, 0.133, 0.259, 0.433, 0.593, 0.763]
    : [0.161, 0.31, 0.453, 0.825, 1.015];
  const result = { id, triangles, bytes: bytes.length, wallRays: 0, mouthRays: 0, liquidRays: 0,
    footRays: 0, clampRays: 0, minWall: 1, minGap: 1, maxWallError: 0, maxClampError: 0 };
  const samples = [0.00001, 0.00015, 0.0009, 0.002, 0.004, 0.005, 0.007, 0.009, 0.018,
    0.25 * profile.maxFill, 0.7 * profile.maxFill, profile.maxFill];
  for (let i = 0; i < 64; ++i) {
    const angle = 2 * Math.PI * (i + 0.287) / 64;
    const x = Math.cos(angle), z = Math.sin(angle);
    const dir = new Vector3(x, 0, z);
    for (const r of [0.02, profile.radius * 0.84, profile.radius]) {
      const column = cast(r * x, 2, r * z, down);
      check(column.length === 2 && column[0].point.y <= profile.bottom + 0.00001,
        'obstructed mouth or fluid below floor ' + JSON.stringify({ r, y: column[0]?.point.y, profile }));
      result.mouthRays++;
    }
    if (beaker) {
      const foot = cast(0.326 * x, 2, 0.326 * z, down).at(-1);
      check(foot && Math.abs(foot.point.y) < 1e-5, 'support ring off worktop');
      result.footRays++;
    } else {
      const seat = cast(0, thermal.clamp * profile.mouth / thermal.length, 0, dir);
      check(seat.length === 2, 'tube wall count at clamp');
      const err = Math.abs(seat[1].distance * 0.64 - 0.10646);
      check(err < 0.00005, 'clamp seating error ' + err);
      result.maxClampError = Math.max(result.maxClampError, err);
      result.clampRays++;
    }
    for (const y of sections) {
      const walls = cast(0, y, 0, dir);
      check(walls.length === 2, 'wall count at height ' + y);
      const err = Math.max(Math.abs(walls[0].distance - innerRadius(y, beaker)), Math.abs(walls[1].distance - outer));
      check(err < 0.0003, 'wall at ' + y + ' deviation ' + err);
      result.maxWallError = Math.max(result.maxWallError, err);
      result.minWall = Math.min(result.minWall, walls[1].distance - walls[0].distance);
      result.wallRays++;
    }
    for (const h of samples) {
      const inside = cast(0, profile.bottom + h, 0, dir);
      const clearance = inside[0]?.distance - (profile.radius - profile.taper * h);
      check(inside.length === 2 && clearance >= 0 && clearance < 0.004,
        'liquid clearance ' + clearance + ' at ' + h + ' profile ' + JSON.stringify(profile));
      result.minGap = Math.min(result.minGap, clearance);
      result.liquidRays++;
    }
  }
  check(result.minWall > 0.015, 'wall below minimum thickness');
  return result;
}
