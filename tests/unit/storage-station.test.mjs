import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { getApparatusModel } from '../../src/assets/modelRegistry';

const model = getApparatusModel('storage-station');
const source = readFileSync('src/assets/models/' + model.fileName);
const publicCopy = readFileSync('public' + model.publicPath);

describe('Blender-built organized storage station', () => {
  it('keeps identical compressed offline copies and decodes the whole station', async () => {
    expect(source.equals(publicCopy)).toBe(true);
    expect(source.subarray(0, 4).toString('ascii')).toBe('glTF');
    expect(source.readUInt32LE(4)).toBe(2);
    expect(source.readUInt32LE(8)).toBe(source.length);
    expect(statSync('public' + model.publicPath).size).toBeLessThan(5_000_000);

    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const { scene } = await loader.parseAsync(source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength), '');
    scene.updateMatrixWorld(true);
    const nodeByName = (name) => {
      const node = scene.getObjectByName(name);
      expect(node, 'missing GLB node ' + name).toBeDefined();
      return node;
    };
    const meshByName = (name) => {
      const node = nodeByName(name);
      if (node.isMesh) return node;
      let mesh;
      node.traverse((child) => { if (!mesh && child instanceof Mesh) mesh = child; });
      expect(mesh, 'missing descendant mesh ' + name).toBeInstanceOf(Mesh);
      return mesh;
    };

    const tubes = [];
    const beakers = [];
    scene.traverse((object) => {
      if (/^RackTube_\d{2}$/.test(object.name)) tubes.push(object);
      if (/^Beaker_\d+ml$/.test(object.name)) beakers.push(object);
    });
    expect(tubes).toHaveLength(8);
    expect(beakers).toHaveLength(3);
    const tubeCenters = tubes.map((tube) => new Box3().setFromObject(tube).getCenter(new Vector3()).x).sort((a, b) => a - b);
    for (let index = 1; index < tubeCenters.length; index++) {
      expect(tubeCenters[index] - tubeCenters[index - 1]).toBeCloseTo(.23, 2);
    }

    const upper = meshByName('TestTubeRack_DrilledUpperRail');
    const lower = meshByName('TestTubeRack_DrilledLowerRail');
    const raycaster = new Raycaster();
    const probeAt = (x, y) => {
      raycaster.set(new Vector3(x, 1.2, y), new Vector3(0, -1, 0));
      return raycaster.intersectObject(upper, true).length;
    };
    const centers = tubes.map((tube) => new Box3().setFromObject(tube).getCenter(new Vector3()));
    expect(centers.every((center) => probeAt(center.x, center.z) === 0)).toBe(true);
    expect(probeAt((centers[3].x + centers[4].x) / 2, centers[3].z)).toBeGreaterThan(0);
    expect(lower.name).toContain('DrilledLowerRail');
    expect(scene.getObjectByName('TestTubeRack_EndSupport_1_1')).toBeDefined();

    for (const id of ['HCl_Dilute', 'HCl_Concentrated', 'HNO3_Dilute', 'HNO3_Concentrated']) {
      expect(meshByName(id + '_GlassBody')).toBeDefined();
      expect(meshByName(id + '_GroundGlassStopper')).toBeDefined();
      expect(meshByName(id + '_Label_CN')).toBeDefined();
      expect(meshByName(id + '_Label_Formula')).toBeDefined();
    }
    expect(meshByName('HNO3_Dilute_OxidizerWord')).toBeDefined();
    expect(meshByName('HNO3_Concentrated_OxidizerWord')).toBeDefined();
    expect(meshByName('AlkaliIndicator_ShelfPost_1')).toBeDefined();
    expect(meshByName('SodiumHydroxide_Stock_GroundGlassStopper')).toBeDefined();
    expect(meshByName('Phenolphthalein_Stock_GroundGlassStopper')).toBeDefined();
    expect(nodeByName('CleaningBay_RinseTray')).toBeDefined();
    expect(nodeByName('CleaningBay_DryingPeg_4')).toBeDefined();
    expect(nodeByName('StoredDropper')).toBeDefined();
    expect(nodeByName('StoredMicroSpoon')).toBeDefined();
    expect(nodeByName('StoredGlassRod')).toBeDefined();
  });
});
