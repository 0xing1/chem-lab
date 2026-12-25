import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getApparatusModel } from '../../src/assets/modelRegistry';
import { gasRigLayout, HOT_TUBE, onTube } from '../../src/app/store/heatingRig';

it('热分解铁夹的三个衬垫围绕倾斜试管，夹持中心与装配挂点一致', async () => {
  const model = getApparatusModel('thermal-stand');
  const bytes = readFileSync('src/assets/models/' + model.fileName);
  expect(bytes.equals(readFileSync('public' + model.publicPath))).toBe(true);
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  const box = new Box3().setFromObject(scene);
  const base = box.getCenter(new Vector3());
  base.y = box.min.y;
  const scale = model.targetHeight / (box.max.y - box.min.y);
  const seat = new Vector3(...onTube(HOT_TUBE.clamp)).sub(new Vector3(...gasRigLayout.stand));
  expect(seat.distanceTo(new Vector3(...model.snapPoints.find(p => p.role === 'clamp').position))).toBeLessThan(1e-5);
  const up = new Vector3(Math.sin(HOT_TUBE.tilt), Math.cos(HOT_TUBE.tilt), 0);
  for (const name of ['Left', 'Right', 'Lower']) {
    const liner = scene.getObjectByName('Liner_' + name);
    const pos = liner.geometry.attributes.position;
    const distances = [];
    for (let i = 0; i < pos.count; i++) {
      const pt = new Vector3().fromBufferAttribute(pos, i).applyMatrix4(liner.matrixWorld).sub(base).multiplyScalar(scale).sub(seat);
      distances.push(Math.hypot(pt.dot(up), pt.z));
    }
    // The measured tube surface at the grip is between 0.1052 and 0.1074.
    expect(Math.min(...distances)).toBeCloseTo(0.1065, 4);
  }
});
