import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, Vector3, type Curve, type Mesh } from 'three';
import { JOINT } from '../app/store/heatingRig';
import { useLabStore } from '../app/store/labStore';
import { useMotion } from './MotionProvider';
import { smoothProgress } from '../vfx/phenomena/phenomenonProgress';

// Sweep annular walls along the same centreline sampled by the gas tracers.
// The final leg narrows to a vertical glass dip tube.
export function conduitWall(path: Curve<Vector3>, origin: Vector3) {
  const count = 144, sides = 32;
  const end = path.getPointAt(1);
  const start = path.getPointAt(0);
  // The free rig can face either way, including along the Z axis after a drag.
  const along = end.clone().sub(start).setY(0);
  const span = along.length();
  if (span < 1e-6) along.set(1, 0, 0);
  else along.normalize();
  const across = new Vector3(-along.z, 0, along.x);
  const geometry = new BufferGeometry();
  const vertices: number[] = [], indices: number[] = [], raised: number[] = [];
  const center = new Vector3(), normal = new Vector3();
  const stride = 2 * sides;
  let split = 0;
  for (let row = 0; row <= count; row++) {
    const t = row / count;
    path.getPointAt(t, center);
    const dir = path.getTangentAt(t);
    normal.crossVectors(across, dir).normalize();
    const glass = Math.hypot(center.x - end.x, center.z - end.z) < 0.0001 && center.y < end.y + 1.12;
    if (glass && !split) split = indices.length;
    const lift = 0.66 * smoothProgress((center.x - start.x) * along.x + (center.z - start.z) * along.z, 0.11, Math.max(0.12, span - 0.06));
    for (const radius of [glass ? JOINT.glassRadius : JOINT.hoseRadius, JOINT.bore]) {
      for (let col = 0; col < sides; col++) {
        const a = col * Math.PI * 2 / sides;
        const x = center.x + (normal.x * Math.cos(a) + across.x * Math.sin(a)) * radius - origin.x;
        const y = center.y + normal.y * Math.cos(a) * radius - origin.y;
        const z = center.z + (normal.z * Math.cos(a) + across.z * Math.sin(a)) * radius - origin.z;
        vertices.push(x, y, z);
        raised.push(x, y + lift, z);
      }
    }
    if (!row) continue;
    for (let col = 0; col < sides; col++) {
      const a = (row - 1) * stride + col, b = (row - 1) * stride + (col + 1) % sides;
      const c = a + stride, d = b + stride;
      indices.push(a, b, c, b, d, c, a + sides, c + sides, b + sides, b + sides, c + sides, d + sides);
      if (row === count) indices.push(c, d, c + sides, d, d + sides, c + sides);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  geometry.morphAttributes.position = [new Float32BufferAttribute(raised, 3)];
  geometry.addGroup(0, split, 0);
  geometry.addGroup(split, indices.length - split, 1);
  geometry.computeVertexNormals();
  return geometry;
}

export function GasConduit({ path, origin }: { path: Curve<Vector3>; origin: Vector3 }) {
  const geometry = useMemo(() => conduitWall(path, origin), [path, origin]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const mesh = useRef<Mesh>(null);
  const motion = useMotion();
  const complete = useLabStore(state => state.reactionStepIndex > 0);
  useFrame(() => {
    const weights = mesh.current?.morphTargetInfluences;
    if (weights) weights[0] = motion?.withdraw ?? (complete ? 1 : 0);
  });
  // Three initializes morphTargetInfluences in the mesh constructor. Passing
  // geometry later as an R3F prop leaves the first WebGL draw without weights.
  return <mesh ref={mesh} args={[geometry]} renderOrder={2}>
    <meshStandardMaterial attach="material-0" color="#55999d" transparent opacity={0.69} roughness={0.32} depthWrite={false} />
    <meshPhysicalMaterial attach="material-1" color="#80c2d2" transparent opacity={0.55} roughness={0.1} clearcoat={0.6} depthWrite={false} />
  </mesh>;
}
