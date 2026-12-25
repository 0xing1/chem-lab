import { stockRadius } from './instrumentMotion';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { smoothProgress as ease } from '../vfx/phenomena/phenomenonProgress';
import { ModelAsset } from './ModelAsset';
import { POUR_END, POUR_START, POUR_TRAVEL, type Motion, type Point } from './motion';

const SIZE = 0.72;
const HEIGHT = 1.12 * SIZE;
const RIM = 0.108 * SIZE;
const SEGMENTS = 28;
const SIDES = 16;
const mix = THREE.MathUtils.lerp;

function streamGeometry() {
  const geometry = new THREE.BufferGeometry();
  const vertices = new THREE.BufferAttribute(new Float32Array((SEGMENTS + 1) * SIDES * 3), 3);
  geometry.setAttribute('position', vertices.setUsage(THREE.DynamicDrawUsage));
  const indices = [];
  for (let i = 0; i < SEGMENTS; i++) {
    for (let j = 0; j < SIDES; j++) {
      const a = i * SIDES + j;
      const b = i * SIDES + (j + 1) % SIDES;
      indices.push(a, b, a + SIDES, a + SIDES, b, b + SIDES);
    }
  }
  geometry.setIndex(indices);
  return geometry;
}

// Deform cross sections of the liquid, clipping the high side at a horizontal plane.
// The closing chords across adjacent sections are the free surface when pouring.
function updateStock(geometry: THREE.BufferGeometry, tilt: number, remaining: number) {
  const position = geometry.attributes.position;
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const plane = mix(0.058 + 0.47 * remaining, HEIGHT * c - RIM * s + 0.018 + remaining * 0.014, ease(tilt, 0.36, 1.51));
  const slices = 42, around = 36;
  for (let i = 0; i <= slices; i++) {
    const y = mix(.0902 * SIZE, HEIGHT, i / slices);
    const r = stockRadius(y / SIZE) * SIZE;
    const minX = THREE.MathUtils.clamp((y * c - plane) / Math.max(0.0001, s), -r, r);
    const arc = Math.acos(minX / r);
    for (let j = 0; j < around; j++) {
      const u = j / (around - 1);
      const f = (u * 2 - 1) * arc;
      position.setXYZ(i * around + j, r * Math.cos(f), y, r * Math.sin(f));
    }
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
}

function stockGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(43 * 36 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const indices = [];
  for (let i = 0; i < 42; i++) for (let j = 0; j < 36; j++) {
    const a = i * 36 + j, b = i * 36 + (j + 1) % 36;
    indices.push(a, a + 36, b, b, a + 36, b + 36);
  }
  for (let j = 1; j < 35; j++) indices.push(0, j, j + 1);
  geometry.setIndex(indices);
  updateStock(geometry, 0, 1);
  return geometry;
}

export function PourTransfer({ motion, source, color }: { motion: Motion | null; source: Point; color: string }) {
  const bottle = useRef<THREE.Group>(null);
  const stream = useRef<THREE.Mesh>(null);
  const fluid = useRef<THREE.Mesh>(null);
  const jet = useMemo(streamGeometry, []);
  const stock = useMemo(stockGeometry, []);
  const last = useRef({ tilt: -1, remaining: 1 });
  const available = useRef(1);
  useEffect(() => () => { jet.dispose(); stock.dispose(); }, [jet, stock]);
  useFrame(() => {
    if (!bottle.current || !stream.current || !fluid.current) return;
    const m = motion?.action === 'pour' ? motion : null;
    const t = m?.time ?? 0;
    const tilt = m?.tilt ?? 0;
    const lift = ease(t, 0.18, 0.96) * (1 - ease(t, 3.46, 4.12));
    const reach = ease(t, 0.44, 1.46) * (1 - ease(t, 3.33, 3.94));
    if (!m) available.current = last.current.remaining;
    const charge = mix(available.current, 1, ease(t, 0, 0.72));
    const remaining = m ? charge * (1 - 0.82 * ease(t, POUR_START, POUR_END)) : available.current;
    const startX = m ? m.x + m.impactX - (m.profile.taper ? 0.077 : 0.18) : source[0];
    const startY = m ? m.mouth + 0.23 : 0;
    const startZ = m ? m.z + m.impactZ : source[2];
    // Pivot about the lower edge of the lip. The stream is in world space, never a child of the tilt.
    bottle.current.position.set(mix(source[0] + RIM, startX, reach),
      mix(source[1] + HEIGHT, startY + 0.54 * (1 - ease(tilt, 0.1, 1.48)), lift), mix(source[2], startZ, reach));
    bottle.current.rotation.z = -tilt;
    if (last.current.tilt !== tilt || last.current.remaining !== remaining) {
      updateStock(stock, tilt, remaining);
      last.current.tilt = tilt;
      last.current.remaining = remaining;
    }
    fluid.current.visible = remaining > 0.005;
    stream.current.visible = !!m && t > POUR_START && t < POUR_END + POUR_TRAVEL;
    if (!m || !stream.current.visible) return;
    const attr = jet.attributes.position;
    const head = Math.min(1, (t - POUR_START) / POUR_TRAVEL);
    const tail = Math.max(0, (t - POUR_END) / POUR_TRAVEL);
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = mix(tail, head, i / SEGMENTS);
      const age = t - u * POUR_TRAVEL;
      const thickness = 0.026 / Math.sqrt(1 + 3.6 * u) * (0.95 + 0.06 * Math.sin(age * 23) + 0.045 * Math.cos(age * 17 + u * 9))
        * ease(age, POUR_START, POUR_START + 0.125) * (1 - ease(age, POUR_END - 0.12, POUR_END));
      const x = mix(startX, m.x + m.impactX, u);
      const y = mix(startY, m.surface, u * (0.14 + 0.86 * u));
      for (let j = 0; j < SIDES; j++) {
        const angle = j * Math.PI * 2 / SIDES;
        attr.setXYZ(i * SIDES + j, x + Math.cos(angle) * thickness, y, startZ + Math.sin(angle) * thickness + Math.sin(age * 14) * 0.004 * u);
      }
    }
    attr.needsUpdate = true;
    jet.computeVertexNormals();
  });
  return <>
    <group ref={bottle} position={[source[0] + RIM, source[1] + HEIGHT, source[2]]}>
      <group position={[-RIM, -HEIGHT, 0]}>
        <ModelAsset model="erlenmeyer-flask" glass scale={SIZE} />
        <mesh ref={fluid} geometry={stock} renderOrder={1} frustumCulled={false}>
          <meshPhysicalMaterial color={color} transparent opacity={0.49} roughness={0.18} clearcoat={0.52} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      </group>
    </group>
    <mesh ref={stream} geometry={jet} visible={false} frustumCulled={false} renderOrder={3}>
      <meshPhysicalMaterial color={color} transparent opacity={0.52} roughness={0.06} ior={1.333} clearcoat={0.95} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  </>;
}
