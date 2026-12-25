import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { inspectGlass, innerRadius } from '../../scripts/check-precision-glassware.mjs';
import { getApparatusModel } from '../../src/assets/modelRegistry';
import { HOT_TUBE } from '../../src/app/store/heatingRig';
import { vesselProfile } from '../../src/scene/vesselVisuals';

it('按实际玻璃内壁的圆角截面核对杯底过渡区', () => {
  expect(innerRadius(0.05, true)).toBeCloseTo(0.34126, 7);
  expect(innerRadius(0.06, true)).toBeCloseTo(0.3415, 7);
});

for (const [id, stem] of [['beaker', 'precision-beaker'], ['test-tube', 'precision-tube']]) {
  it(id + ' 开口、内壁、低液位及装配位置与当前实验一致', async () => {
    const model = getApparatusModel(id);
    const profile = vesselProfile(id);
    const source = process.env.LAB_GLASS_CANDIDATE;
    const path = source ? join(source, stem + '.glb') : 'public' + model.publicPath;
    expect(model.snapPoints.find(p => p.role === 'mouth').position[1]).toBeCloseTo(profile.mouth, 6);
    const measurement = await inspectGlass(path, id, profile, HOT_TUBE);
    expect(measurement.mouthRays).toBe(192);
    expect(measurement.wallRays).toBe(id === 'beaker' ? 704 : 320);
    expect(measurement.liquidRays).toBe(768);
    expect(measurement.minGap).toBeGreaterThanOrEqual(0);
    expect(measurement.maxWallError).toBeLessThan(0.0003);
    expect(id === 'beaker' ? measurement.footRays : measurement.clampRays).toBe(64);
    if (source) {
      const qa = JSON.parse(readFileSync(join(source, stem + '.qa.json'), 'utf8'));
      expect(qa.audit.pass).toBe(true);
      expect(qa.audit.errors).toEqual([]);
      expect(qa.audit.warnings).toEqual([]);
      expect(qa.boundary_edges).toBe(0);
      expect(qa.volume).toBeGreaterThan(0);
      expect(measurement.triangles).toBe(qa.triangles);
    } else {
      expect(model.fileName).toBe(stem + '.glb');
      expect(readFileSync(path).equals(readFileSync(join('src/assets/models', model.fileName)))).toBe(true);
    }
    // Ordinary Vitest runs remain read-only. Each verified mesh has its own file.
    const reportDir = process.env.LAB_GLASS_REPORT_DIR;
    if (reportDir) {
      mkdirSync(reportDir, { recursive: true });
      writeFileSync(join(reportDir, stem + '.json'), JSON.stringify(measurement, null, 2), { flag: 'wx' });
    }
  }, 30000);
}
