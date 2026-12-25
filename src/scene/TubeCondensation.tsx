import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HOT_TUBE } from '../app/store/heatingRig';
import { useLabStore } from '../app/store/labStore';
import { useMotion, useReactionPlayback } from './MotionProvider';

// Condensation requires a water-producing reaction in the hot generator.
// Positions are relative to the unscaled tube assembly. The inner radius is
// 0.1485 * 0.64. Droplets adhere to the cooler wall and creep towards the lip.
export function TubeCondensation({ vesselId }: { vesselId: string }) {
  const motion = useMotion();
  const playback = useReactionPlayback();
  const decision = useLabStore(state => state.reactionDecision);
  const result = motion?.run.prediction ?? decision;
  const producesWater = result?.status === 'reaction' && result.reactions.some(r =>
    r.vesselId === vesselId && r.products.some(p => p.substanceId === 'water' && p.amountMol > 0));
  const ref = useRef<THREE.InstancedMesh>(null);
  const obj = useMemo(() => new THREE.Object3D(), []);
  const samples = useMemo(() => Array.from({ length: 36 }, (_, i) => ({
    angle: (i * 2.39996) % (2 * Math.PI),
    axial: .57 + .77 * ((i * .7231) % 1),
    size: .0045 + .007 * ((i * .3521) % 1),
    lag: .24 + 2.3 * ((i * .618) % 1),
  })), []);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const sec = motion ? motion.time - motion.contact : playback.elapsed() / 1000;
    mesh.visible = !!producesWater && sec > .23;
    if (!mesh.visible) return;
    for (let i = 0; i < samples.length; i++) {
      const { angle, axial, size, lag } = samples[i];
      const age = Math.max(0, sec - lag);
      const radius = size * THREE.MathUtils.smoothstep(age, 0, 1.32);
      const offset = .0948 - .61 * radius;
      const y = Math.min(HOT_TUBE.length - .16, axial + .056 * THREE.MathUtils.smoothstep(age, 1.0, 3.85));
      obj.position.set(Math.cos(angle) * offset, y, Math.sin(angle) * offset);
      obj.rotation.set(0, -angle, 0);
      obj.scale.set(radius * .58, radius * 1.28, radius);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, samples.length]} visible={false} frustumCulled={false} raycast={() => null} renderOrder={3}>
    <sphereGeometry args={[1, 10, 7]} />
    <meshPhysicalMaterial color="#91c4d8" roughness={.07} ior={1.333} clearcoat={.84} transparent opacity={.67} depthWrite={false} />
  </instancedMesh>;
}
