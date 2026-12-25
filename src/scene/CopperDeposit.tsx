import { useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useLabStore } from '../app/store/labStore';
import { useMotion, useReactionPlayback } from './MotionProvider';
import { coatingScale, copperAmount } from './deposition';

interface Props {
  vesselId: string;
  host: RefObject<THREE.InstancedMesh | null>;
  count: number;
  floor: number;
  radius: number;
}

// Sample the updated fragment matrices so copper stays attached while stirring.
export function CopperDeposit({vesselId, host, count, floor, radius}: Props) {
  const layer = useRef<THREE.InstancedMesh>(null);
  const motion = useMotion();
  const action = motion?.run.targetVesselId === vesselId ? motion : null;
  const playback = useReactionPlayback();
  const decision = useLabStore(s => s.reactionDecision);
  const contents = useLabStore(s => s.vessels[vesselId]?.contents);
  const result = action?.run.prediction ?? decision;
  const amounts = useMemo(() => copperAmount(vesselId, contents ?? [], result?.status === 'reaction' ? result.reactions : []),
    [vesselId, contents, result]);
  const scratch = useMemo(() => ({ hostMatrix: new THREE.Matrix4(), shape: new THREE.Object3D(), extent: new THREE.Vector3() }), []);
  const quantity = Math.max(amounts.retained, amounts.produced);
  useFrame(() => {
    const mesh = layer.current;
    const base = host.current;
    if (!base || !mesh) return;
    const age = amounts.produced <= 1e-9 ? 3 : action ? action.time - action.contact : playback.elapsed() / 1000;
    mesh.visible = base.visible && age > 0 && quantity > 1e-9;
    if (!mesh.visible) return;
    const {hostMatrix, shape, extent} = scratch;
    for (let i = 0; i < count; i++) {
      base.getMatrixAt(i, hostMatrix);
      extent.setFromMatrixScale(hostMatrix);
      const seed = ((i + 1) * .618033989) % 1;
      const ratio = coatingScale(age, quantity, seed);
      const size = Math.min(.031, Math.max(.006, extent.x * .82));
      shape.position.setFromMatrixPosition(hostMatrix);
      const margin = Math.max(0, radius - Math.hypot(shape.position.x, shape.position.z));
      const width = Math.min(size, margin * .8) * ratio;
      shape.position.y = Math.max(floor + .004, shape.position.y + Math.min(.014, extent.y * .80));
      shape.rotation.set(.13 * Math.sin(i), i * 2.39996, .19 * Math.cos(i * 4.31));
      shape.scale.set(width, width * (.19 + .19 * seed), width * (.42 + .38 * seed));
      shape.updateMatrix();
      mesh.setMatrixAt(i, shape.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  if (quantity <= 1e-9) return null;
  return <instancedMesh ref={layer} args={[undefined, undefined, count]} frustumCulled={false} visible={false} raycast={() => null}>
    <icosahedronGeometry args={[1, 0]} />
    <meshStandardMaterial color="#bf5429" roughness={.47} metalness={.33} />
  </instancedMesh>;
}
