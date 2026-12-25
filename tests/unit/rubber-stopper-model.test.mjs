import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BufferGeometry, BufferAttribute, DoubleSide, MeshBasicMaterial, Mesh, Vector3, Raycaster } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { JOINT, HOT_TUBE, onTube } from '../../src/app/store/heatingRig';
import { useLabStore } from '../../src/app/store/labStore';
import { gasTubePath, vesselProfile } from '../../src/scene/vesselVisuals';
import { openNeck } from '../../src/scene/openNeck';
import { conduitWall } from '../../src/scene/GasConduit';

const raw = readFileSync('src/assets/models/rubber-stopper.glb');
const { scene } = await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), '');
const assembly = scene.getObjectByName('Assembled');
const material = new MeshBasicMaterial({ side: DoubleSide });
for (const mesh of assembly.children) mesh.material = material;
const hits = (model, origin, dir) => new Raycaster(new Vector3(...origin), new Vector3(...dir)).intersectObject(model, true);

// Load only the indexed triangle data. No browser texture decoder is required.
function vesselGeometry(name) {
  const bytes = readFileSync('public/models/' + name + '.glb');
  const n = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + n));
  const primitive = json.meshes[0].primitives[0];
  const values = (index, width) => {
    const a = json.accessors[index], v = json.bufferViews[a.bufferView];
    const ArrayType = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    const offset = bytes.byteOffset + n + 28 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = (v.byteStride || width * ArrayType.BYTES_PER_ELEMENT) / ArrayType.BYTES_PER_ELEMENT;
    const data = new ArrayType(bytes.buffer, offset, stride * (a.count - 1) + width);
    return new ArrayType(Array.from({ length: width * a.count }, (_, i) => data[Math.floor(i / width) * stride + i % width]));
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(values(primitive.attributes.POSITION, 3), 3));
  geometry.setIndex(new BufferAttribute(values(primitive.indices, 1), 1));
  return geometry;
}

describe('热分解装置实物网格与气路', () => {
  it('离线与 public GLB 字节一致，正视与剖视独立', () => {
    expect(raw.toString('ascii', 0, 4)).toBe('glTF');
    expect(raw.readUInt32LE(4)).toBe(2);
    expect(raw.readUInt32LE(8)).toBe(raw.length);
    expect(raw.equals(readFileSync('public/models/rubber-stopper.glb'))).toBe(true);
    expect(assembly.children).toHaveLength(3);
    expect(scene.getObjectByName('Cutaway').children).toHaveLength(9);
  });
  it('从内外两侧检测中心及接近内壁的光线，任何封口三角面都会失败', () => {
    for (const sign of [-1, 1]) for (const r of [0, JOINT.bore * 0.98]) {
      for (let i = 0; i < 16; i++) {
        const a = Math.PI * i / 8;
        expect(hits(assembly, [r * Math.cos(a), r * Math.sin(a), -sign], [0, 0, sign])).toHaveLength(0);
      }
    }
  });
  it('玻璃穿过塞体且在两端露出，套管与玻璃外壁贴合', () => {
    const cross = (name, z) => hits(assembly.getObjectByName(name), [0, 0, z], [0.8, 0.6, 0]).map(hit => hit.distance);
    for (const z of [-0.104, -0.074, -0.018, 0.027, 0.081, 0.124, 0.146]) {
      const glass = cross('Glass_Outlet_Hollow_Bore', z);
      expect(glass).toHaveLength(2);
      expect(glass[0]).toBeCloseTo(JOINT.bore, 4);
      expect(glass[1]).toBeCloseTo(JOINT.glassRadius, 4);
      if (z > JOINT.seat && z < 0.065) expect(cross('Rubber_Stopper_Through_Bore', z)[0]).toBeCloseTo(glass[1], 5);
      if (z > JOINT.sleeveStart) expect(cross('Overlapping_Silicone_Socket', z)[0]).toBeCloseTo(glass[1], 5);
    }
    expect(cross('Overlapping_Silicone_Socket', 0.193)[0]).toBeCloseTo(JOINT.bore, 4);
  });
  it.each(['test_tube', 'erlenmeyer_flask'])('%s 去除原始网格的封口，底面和原件不变', (name) => {
    const source = vesselGeometry(name);
    const mouth = openNeck(source, name === 'test_tube');
    const center = mouth.boundingBox.getCenter(new Vector3());
    for (const x of [-0.037, 0, 0.037]) {
      const ray = [center.x + x, 3, center.z];
      expect(hits(new Mesh(source, material), ray, [0, -1, 0]).some(hit => hit.point.y > center.y)).toBe(true);
      const open = hits(new Mesh(mouth, material), ray, [0, -1, 0]);
      expect(open.length).toBeGreaterThan(0);
      expect(open.every(hit => hit.point.y < center.y)).toBe(true);
    }
  });
  it('自由模式挪动容器后软管从塞顶垂直引出，玻璃直管从杯口上方进入', () => {
    const lab = useLabStore.getState;
    lab().resetLab();
    lab().connectGasFlow();
    lab().snapApparatus('flaskB', [1.1, 0.04, 1.15]);
    const { apparatus } = lab();
    const path = gasTubePath(apparatus.tube, apparatus);
    const origin = new Vector3(...apparatus.flaskB.position);
    origin.y += vesselProfile('flask').mouth + JOINT.outlet;
    expect(path.getPointAt(0).distanceTo(origin)).toBeLessThan(1e-6);
    expect(path.getTangentAt(0).y).toBeCloseTo(1, 5);
    const cradle = new Vector3(...apparatus.stand.position);
    cradle.y += 1.53;
    const arc = path.curves[1];
    expect(arc.getPoint(1).distanceTo(cradle)).toBeLessThan(1e-6);
    expect(path.curves[2].getPoint(0).distanceTo(cradle)).toBeLessThan(1e-6);
    expect(arc.getTangent(1).dot(path.curves[2].getTangent(0))).toBeCloseTo(1, 5);
    const end = path.getPointAt(1);
    expect(end.y).toBeCloseTo(0.04 + vesselProfile('beaker').bottom + 0.055, 5);
    const wall = conduitWall(path, new Vector3());
    const pos = wall.attributes.position;
    const glass = wall.groups[1];
    expect(glass.count).toBeGreaterThan(0);
    expect(pos.getY(wall.index.getX(glass.start))).toBeGreaterThan(0.04 + vesselProfile('beaker').mouth);
    for (let i = pos.count - 64; i >= 0 && pos.getY(i) < 1.12; i -= 64) {
      expect(Math.hypot(pos.getX(i) - end.x, pos.getZ(i) - end.z)).toBeCloseTo(JOINT.glassRadius, 5);
    }
    lab().resetLab();
  });
  it('首环与接头同轴，末端穿过瓶颈中心，撤离时只有接收端抬起', () => {
    useLabStore.getState().selectReactionScenario('thermal-gas-cascade');
    const { apparatus } = useLabStore.getState();
    const path = gasTubePath(apparatus.tube, apparatus);
    const origin = new Vector3(...onTube(HOT_TUBE.length + JOINT.outlet));
    expect(path.getPointAt(0).distanceTo(origin)).toBeLessThan(1e-6);
    expect(path.getTangentAt(0).dot(new Vector3(Math.cos(HOT_TUBE.tilt), -Math.sin(HOT_TUBE.tilt), 0))).toBeCloseTo(1, 5);
    const wall = conduitWall(path, new Vector3());
    const pos = wall.attributes.position, raised = wall.morphAttributes.position[0];
    expect(new Vector3().fromBufferAttribute(pos, 0).distanceTo(origin)).toBeCloseTo(JOINT.hoseRadius, 5);
    expect(new Vector3().fromBufferAttribute(pos, 32).distanceTo(origin)).toBeCloseTo(JOINT.bore, 5);
    expect(raised.getY(0)).toBe(pos.getY(0));
    const end = pos.count - 1;
    expect(pos.getX(end)).toBeCloseTo(apparatus.flaskB.position[0] + JOINT.bore * Math.cos(Math.PI / 16), 4);
    expect(pos.getY(end)).toBeLessThan(0.71);
    expect(raised.getY(end)).toBeGreaterThan(0.71);
    expect(raised.getY(end)).toBeLessThan(1.16);
  });
});
