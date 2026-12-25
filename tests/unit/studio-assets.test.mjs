import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getApparatusModel } from '../../src/assets/modelRegistry';
import { WICK_X, WICK_Y } from '../../src/app/store/heatingRig';

const parts = {
  'alcohol-lamp': ['CottonWick', 'Snuffer', 'LampReservoir'], tripod: ['TopRing', 'CeramicCentre'],
  'retort-stand': ['Upright', 'Insulator'], 'reagent-rack': ['Bottle0', 'Bottle1', 'Bottle2'],
  dropper: ['SqueezeBulb', 'PipetteCharge', 'Pipette'], thermometer: ['Bulb', 'Column'],
  'dose-jar': ['StorageGlass'], 'glass-rod': ['AnnealedRod'], spoon: ['DishedSteel'], conduit: ['OpenBore'],
};
for (const [id, labels] of Object.entries(parts)) {
  it('装配和公开副本 · ' + id, async () => {
    const model = getApparatusModel(id);
    const bytes = readFileSync('public' + model.publicPath);
    expect(bytes.equals(readFileSync('src/assets/models/' + model.fileName))).toBe(true);
    expect(bytes.readUInt32LE(8)).toBe(bytes.length);
    const {scene} = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
    const box = new Box3().setFromObject(scene);
    const height = box.max.y - box.min.y;
    const scale = model.targetHeight / height;
    expect(Math.abs(scale - 1)).toBeLessThan(.015);
    for (const key of labels) {
      const node = scene.children.find(o => o.name === key || o.name.startsWith(key + '.'));
      expect(node, id + ' ' + key).toBeDefined();
      const b = new Box3().setFromObject(node);
      if (key === 'CottonWick') {
        expect((b.getCenter(new Vector3()).x - box.getCenter(new Vector3()).x) * scale).toBeCloseTo(WICK_X, 3);
        expect((b.max.y - box.min.y) * scale).toBeCloseTo(WICK_Y, 3);
      }
      if (key === 'TopRing') expect(b.max.y).toBeLessThanOrEqual(.81);
      if (key === 'Pipette') expect(b.min.y).toBeCloseTo(0, 5);
      if (key === 'PipetteCharge') expect(b.min.y).toBeCloseTo(.012, 5);
      if (key === 'SqueezeBulb') expect(b.min.y).toBeCloseTo(.53, 5);
    }
    scene.traverse(m => {
      if (!m.isMesh) return;
      expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      expect(m.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
    });
  });
}
