import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, DoubleSide, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getApparatusModel } from '../../src/assets/modelRegistry';
import { vesselProfile } from '../../src/scene/vesselVisuals';

it('锥形瓶底圈、瓶肩、敞开瓶颈和液面轮廓对齐', async () => {
  const model = getApparatusModel('erlenmeyer-flask');
  const profile = vesselProfile('flask');
  const folder = process.env.LAB_FLASK_CANDIDATE;
  const data = readFileSync(folder ? folder + '/precision-flask.glb' : 'public' + model.publicPath);
  if (!folder) {
    expect(model.fileName).toBe('precision-flask.glb');
    expect(data.equals(readFileSync('src/assets/models/' + model.fileName))).toBe(true);
  }
  expect(data.readUInt32LE(8)).toBe(data.length);
  const { scene } = await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
  const box = new Box3().setFromObject(scene);
  expect(box.min.y).toBeCloseTo(0, 6);
  expect(box.max.y).toBeCloseTo(model.targetHeight, 5);
  expect(profile.mouth).toBeCloseTo(model.targetHeight, 5);
  let triangles = 0;
  scene.traverse(m => {
    if (!m.isMesh) return;
    m.material.side = DoubleSide;
    triangles += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3;
  });
  const ray = new Raycaster();
  function cast(x, y, z, direction) {
    ray.set(new Vector3(x, y, z), direction);
    return ray.intersectObject(scene, true).filter((v, i, a) => !i || v.distance - a[i-1].distance > 1e-7);
  }
  const down = new Vector3(0, -1, 0);
  const stats = { triangles, liquidChecks: 0, mouthChecks: 0, baseChecks: 0, minWall: 1, minGap: 1, maxGap: 0 };
  for (let i = 0; i < 64; i++) {
    const angle = 2 * Math.PI * (i + .287) / 64;
    const x = Math.cos(angle), z = Math.sin(angle);
    const dir = new Vector3(x, 0, z);
    for (const r of [.002, .045, .096]) {
      const h = cast(r*x, 2, r*z, down);
      expect(h).toHaveLength(2);
      expect(h[0].point.y).toBeCloseTo(profile.bottom, 5);
      stats.mouthChecks++;
    }
    expect(cast(.282*x, 2, .282*z, down).at(-1).point.y).toBeCloseTo(0, 6);
    stats.baseChecks++;
    for (const fraction of [.00001,.0005,.001,.002,.004,.008,.03,.12,.28,.48,.68,.9,.9999,1]) {
      const fill = fraction * profile.maxFill;
      const hits = cast(0, profile.bottom + fill, 0, dir);
      expect(hits).toHaveLength(2);
      const gap = hits[0].distance - (profile.radius - profile.taper * fill);
      stats.minGap = Math.min(stats.minGap, gap);
      stats.maxGap = Math.max(stats.maxGap, gap);
      stats.minWall = Math.min(stats.minWall, hits[1].distance - hits[0].distance);
      stats.liquidChecks++;
    }
  }
  expect(stats.minWall).toBeGreaterThan(.015);
  expect(stats.minGap).toBeGreaterThan(0);
  expect(stats.maxGap).toBeLessThan(.004);
  if (folder) {
    const report = JSON.parse(readFileSync(folder + '/precision-flask.qa.json', 'utf8'));
    expect(report.audit.errors).toEqual([]);
    expect(report.audit.warnings).toEqual([]);
    expect(report.audit.pass).toBe(true);
    expect(report.triangles).toBe(triangles);
    writeFileSync(folder + '/flask-check.json', JSON.stringify(stats, null, 2), { flag: 'wx' });
  }
}, 30000);
