import { readFileSync } from 'node:fs';
import { Box3, Vector3, Raycaster } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { getApparatusModel } from '../../src/assets/modelRegistry';
import { TABLE_Y } from '../../src/app/store/heatingRig';

it('精修实验台与离线副本一致，工作区的垂直射线均命中器材落点高度', async () => {
  const model = getApparatusModel('lab-bench');
  const bytes = readFileSync('public' + model.publicPath);
  expect(bytes.toString('ascii', 0, 4)).toBe('glTF');
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  expect(bytes.equals(readFileSync('src/assets/models/' + model.fileName))).toBe(true);
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  const box = new Box3().setFromObject(scene);
  const size = box.getSize(new Vector3());
  const scale = model.targetHeight / size.y;
  const center = box.getCenter(new Vector3());
  expect(size.x * scale).toBeCloseTo(7.4, 4);
  expect(size.z * scale).toBeCloseTo(4.1, 4);
  const mountedBaseY = -0.78;
  for (const x of [-3.18, 0, 3.18]) for (const z of [-1.55, 0, 1.55]) {
    const ray = new Raycaster(new Vector3(center.x + x / scale, box.max.y + 1, center.z + z / scale), new Vector3(0, -1, 0));
    const [hit] = ray.intersectObject(scene, true);
    expect(hit.object.name).toContain('Bench_Worktop');
    expect(mountedBaseY + (hit.point.y - box.min.y) * scale).toBeCloseTo(TABLE_Y, 5);
  }
});
