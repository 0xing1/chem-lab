import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

const root = process.cwd();
const modelsDir = path.join(root, 'public', 'models');

function readGlb(filePath) {
  const buffer = fs.readFileSync(filePath);
  const magic = buffer.toString('ascii', 0, 4);
  if (magic !== 'glTF') throw new Error(`${path.basename(filePath)}: invalid magic ${magic}`);
  const version = buffer.readUInt32LE(4);
  const length = buffer.readUInt32LE(8);
  if (version !== 2 || length !== buffer.length) throw new Error(`${path.basename(filePath)}: invalid GLB header version=${version} length=${length}`);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset < buffer.length) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.toString('ascii', offset + 4, offset + 8);
    const chunk = buffer.subarray(offset + 8, offset + 8 + chunkLength);
    if (chunkType === 'JSON') json = JSON.parse(chunk.toString('utf8').replace(/\u0000+$/g, '').trim());
    if (chunkType.startsWith('BIN')) bin = chunk;
    offset += 8 + chunkLength;
  }
  if (!json || !bin) throw new Error(`${path.basename(filePath)}: missing JSON or BIN chunk`);
  return { json, bin, bytes: buffer.length };
}

function accessorBounds(asset, accessorIndex) {
  const accessor = asset.json.accessors[accessorIndex];
  const normalizeBounds = (values) => {
    if (!accessor.normalized) return values.slice(0, 3);
    const signed = accessor.componentType === 5120 || accessor.componentType === 5122;
    const bits = accessor.componentType === 5120 || accessor.componentType === 5121 ? 8 : accessor.componentType === 5122 || accessor.componentType === 5123 ? 16 : 32;
    const divisor = signed ? 2 ** (bits - 1) : 2 ** bits - 1;
    return values.slice(0, 3).map((value) => signed ? Math.max(-1, value / divisor) : value / divisor);
  };
  if (accessor.min && accessor.max) return { min: normalizeBounds(accessor.min), max: normalizeBounds(accessor.max) };
  const view = asset.json.bufferViews[accessor.bufferView];
  const componentSize = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[accessor.componentType];
  const componentCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type];
  if (!componentSize || !componentCount) throw new Error(`Unsupported accessor ${accessorIndex}`);
  const stride = view.byteStride || componentSize * componentCount;
  const base = (view.byteOffset || 0) + (accessor.byteOffset || 0);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < accessor.count; i++) {
    for (let c = 0; c < Math.min(3, componentCount); c++) {
      const at = base + i * stride + c * componentSize;
      let value;
      if (accessor.componentType === 5126) value = asset.bin.readFloatLE(at);
      else if (accessor.componentType === 5125) value = asset.bin.readUInt32LE(at);
      else if (accessor.componentType === 5123) value = asset.bin.readUInt16LE(at);
      else value = asset.bin.readUInt8(at);
      min[c] = Math.min(min[c], value);
      max[c] = Math.max(max[c], value);
    }
  }
  return { min, max };
}

function nodeMatrix(node) {
  if (node.matrix) return new THREE.Matrix4().fromArray(node.matrix);
  const position = new THREE.Vector3(...(node.translation || [0, 0, 0]));
  const scale = new THREE.Vector3(...(node.scale || [1, 1, 1]));
  const quaternion = new THREE.Quaternion(...(node.rotation || [0, 0, 0, 1]));
  return new THREE.Matrix4().compose(position, quaternion, scale);
}

function inspect(fileName) {
  const asset = readGlb(path.join(modelsDir, fileName));
  const { json } = asset;
  const nodes = json.nodes || [];
  const meshes = json.meshes || [];
  const parent = new Map();
  nodes.forEach((node, index) => (node.children || []).forEach((child) => parent.set(child, index)));
  const world = new Map();
  function worldMatrix(index) {
    if (world.has(index)) return world.get(index);
    const local = nodeMatrix(nodes[index]);
    const p = parent.get(index);
    const matrix = p === undefined ? local : worldMatrix(p).clone().multiply(local);
    world.set(index, matrix);
    return matrix;
  }
  const globalMin = new THREE.Vector3(Infinity, Infinity, Infinity);
  const globalMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const meshLines = [];
  nodes.forEach((node, nodeIndex) => {
    if (node.mesh === undefined) return;
    const mesh = meshes[node.mesh];
    const nodeMin = new THREE.Vector3(Infinity, Infinity, Infinity);
    const nodeMax = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const primitive of mesh.primitives || []) {
      const positionAccessor = primitive.attributes?.POSITION;
      if (positionAccessor === undefined) continue;
      const bounds = accessorBounds(asset, positionAccessor);
      const corners = [];
      for (const x of [bounds.min[0], bounds.max[0]]) for (const y of [bounds.min[1], bounds.max[1]]) for (const z of [bounds.min[2], bounds.max[2]]) {
        corners.push(new THREE.Vector3(x, y, z).applyMatrix4(worldMatrix(nodeIndex)));
      }
      corners.forEach((corner) => { nodeMin.min(corner); nodeMax.max(corner); globalMin.min(corner); globalMax.max(corner); });
    }
    const meshName = mesh.name || `mesh-${node.mesh}`;
    const nodeName = node.name || `node-${nodeIndex}`;
    meshLines.push({ nodeName, meshName, min: nodeMin.toArray(), max: nodeMax.toArray(), size: nodeMax.clone().sub(nodeMin).toArray() });
  });
  return {
    fileName,
    bytes: asset.bytes,
    nodes: nodes.map((node, index) => `${index}:${node.name || '(unnamed)'}`),
    meshes: meshLines,
    bbox: { min: globalMin.toArray(), max: globalMax.toArray(), size: globalMax.clone().sub(globalMin).toArray() },
  };
}

const files = fs.readdirSync(modelsDir).filter((file) => file.endsWith('.glb')).sort();
for (const file of files) console.log(JSON.stringify(inspect(file)));


