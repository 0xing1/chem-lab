// Export a watertight, hollow rubber stopper and hollow glass delivery tube as a GLB.
import fs from 'node:fs';
import { JOINT as j } from '../src/app/store/heatingRig.ts';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

class NodeFileReader {
  result = null;
  onloadend = null;
  onerror = null;
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((value) => { this.result = value; this.onloadend?.({ target: this }); }, (error) => this.onerror?.(error)); }
  readAsDataURL(blob) { blob.arrayBuffer().then((value) => { this.result = 'data:' + (blob.type || 'application/octet-stream') + ';base64,' + Buffer.from(value).toString('base64'); this.onloadend?.({ target: this }); }, (error) => this.onerror?.(error)); }
}
globalThis.FileReader = NodeFileReader;

// Each profile traces the outside toward the flask and returns down the inside.
// Revolving the closed cross-section leaves both ends of the lumen open.
const rubber = new THREE.MeshStandardMaterial({ name: 'Graphite rubber', color: '#303a40', roughness: 0.53 });
const glass = new THREE.MeshPhysicalMaterial({ name: 'Borosilicate', color: '#ace1e8', roughness: 0.09,
  ior: 1.47, transmission: 0.53, thickness: 0.009, transparent: true, opacity: 0.87, depthWrite: false });
const hose = new THREE.MeshStandardMaterial({ name: 'Silicone socket', color: '#38818b', roughness: 0.32 });
const full = new THREE.Group();
const section = new THREE.Group();
full.name = 'Assembled';
section.name = 'Cutaway';
const segments = 96;
function shell(name, profile, material, tint) {
  for (const group of [full, section]) {
    const cut = group === section;
    const n = cut ? segments / 2 : segments;
    const positions = [];
    const indices = [];
    const rings = cut ? n + 1 : n;
    for (const [z, radius] of profile) {
      for (let i = 0; i < rings; i++) {
        const a = i * 2 * Math.PI / segments;
        positions.push(radius * Math.cos(a), radius * Math.sin(a), z);
      }
    }
    for (let row = 0; row < profile.length; row++) {
      const here = row * rings;
      const next = (row + 1) % profile.length * rings;
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % rings;
        indices.push(here + i, here + k, next + i, here + k, next + k, next + i);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const finish = cut && material === glass
      ? new THREE.MeshStandardMaterial({ name: 'Bore interior', color: '#23495a', roughness: 0.44 })
      : material;
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.name = name + (cut ? '_section' : '');
    group.add(mesh);
    if (!cut) continue;
    // Use the same contour for the two exposed cut faces. Nothing crosses the axis.
    const face = new THREE.MeshBasicMaterial({ name: name + '_cut', color: tint, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const contour = profile.map(([z, radius]) => new THREE.Vector2(radius * side, z));
      const surface = new THREE.ShapeGeometry(new THREE.Shape(contour));
      surface.rotateX(Math.PI / 2);
      const strip = new THREE.Mesh(surface, face);
      strip.name = name + (side < 0 ? '_cut_left' : '_cut_right');
      group.add(strip);
    }
  }
}
const r = j.glassRadius;
const b = j.bore;
shell('Rubber_Stopper_Through_Bore', [
  [j.seat, 0.097], [j.seat + 0.004, 0.104], [-0.049, 0.106], [-0.021, 0.107],
  [-0.003, 0.108], [0, 0.109], [0.001, 0.121], [0.003, 0.125], [0.007, 0.127],
  [0.055, 0.132], [0.061, 0.131], [0.065, 0.127], [0.066, 0.122], [0.066, r + 0.003],
  [0.064, r], [j.seat, r],
], rubber, '#3a4651');
shell('Glass_Outlet_Hollow_Bore', [
  [j.inlet, r - 0.001], [j.inlet + 0.002, r], [j.glassEnd - 0.002, r], [j.glassEnd, r - 0.001],
  [j.glassEnd, b], [j.inlet, b],
], glass, '#a9ebff');
shell('Overlapping_Silicone_Socket', [
  [j.sleeveStart, 0.033], [j.sleeveStart + 0.003, 0.036], [j.sleeveStart + 0.01, 0.036],
  [j.sleeveStart + 0.013, 0.034], [j.glassEnd, 0.034], [j.glassEnd + 0.009, j.hoseRadius],
  [j.outlet, j.hoseRadius], [j.outlet, b], [j.glassEnd, b], [j.glassEnd, r], [j.sleeveStart, r],
], hose, '#55a7aa');
const scene = new THREE.Scene();
scene.add(full, section);
const exporter = new GLTFExporter();
const result = await exporter.parseAsync(scene, { binary: true, trs: false });
const bytes = Buffer.from(result);
if (bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(8) !== bytes.length) throw Error('Invalid GLB');
for (const folder of ['src/assets/models', 'public/models']) {
  const target = new URL('../' + folder + '/rubber-stopper.glb', import.meta.url);
  fs.writeFileSync(target, bytes);
  console.log(target.pathname, bytes.length);
}
