import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { operationAction, useLabStore } from '../app/store/labStore';
import { substanceById } from '../chemistry/substances/catalog';
import { smoothProgress as ease } from '../vfx/phenomena/phenomenonProgress';
import { ModelAsset } from './ModelAsset';
import { PourTransfer } from './PourTransfer';
import { Pickup, useMotion } from './MotionProvider';
import { GRAIN_RELEASE, GRAIN_TRAVEL, GRAVITY, powderSamples, type Point } from './motion';
import { guidedPowderJar, liquidJar, powderJar, stockFlask } from './toolMotion';

const mix = THREE.MathUtils.lerp;
const grainCount = powderSamples.length;

function ReagentJar({ source, color, solid }: { source: Point; color: string; solid?: boolean }) {
  return <group position={source}>
    <ModelAsset model="dose-jar" />
    <mesh position={[0, 0.142, 0]} renderOrder={1}>
      <cylinderGeometry args={[0.178, 0.178, 0.224, 40]} />
      <meshStandardMaterial color={color} roughness={solid ? 0.9 : 0.16} transparent={!solid} opacity={solid ? 1 : 0.6} depthWrite={!!solid} />
    </mesh>
  </group>;
}

function SolidTransfer({ color, source }: { color: string; source: Point }) {
  const motion = useMotion();
  const spoon = useRef<THREE.Group>(null);
  const grains = useRef<THREE.InstancedMesh>(null);
  const scratch = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    if (!spoon.current || !grains.current) return;
    const m = motion?.action === 'scoop-solid' ? motion : null;
    const t = m?.time ?? 0;
    const lift = ease(t, 0.55, 1.20) * (1 - ease(t, 3.29, 3.84));
    const move = ease(t, 0.92, 1.65) * (1 - ease(t, 2.92, 3.54));
    const dip = ease(t, 0.1, 0.48) * (1 - ease(t, 0.53, 0.86));
    const [sx, sy, sz] = source;
    const tip = spoon.current;
    tip.position.set(mix(sx - 0.025 * dip, (m?.x ?? sx) + 0.047, move),
      mix(sy + 0.273 - 0.08 * dip, (m?.mouth ?? 1) + 0.23, lift) + Math.sin(move * Math.PI) * 0.1, mix(sz, m?.z ?? sz, move));
    tip.rotation.z = mix(1.23, 0.048, ease(t, 0.73, 1.43) * (1 - ease(t, 2.99, 3.57))) + (m?.tilt ?? 0);
    grains.current.visible = !!m && t > 0.42;
    if (!m || !grains.current.visible) return;
    const narrow = m.profile.taper > 0;
    for (let i = 0; i < grainCount; i++) {
      const sample = powderSamples[i];
      const flight = t - GRAIN_RELEASE - sample.delay;
      const fall = THREE.MathUtils.clamp(flight / GRAIN_TRAVEL, 0, 1);
      const grain = scratch.position;
      if (flight <= 0) {
        grain.set(sample.x * 0.077, 0.04 + 0.017 * (1 - Math.abs(sample.x)), sample.z * 0.042);
        grain.applyQuaternion(tip.quaternion).add(tip.position);
      } else {
        const spread = mix(narrow ? 0.036 : 0.062, m.profile.radius * 0.55, ease(fall, narrow ? 0.78 : 0.43, 1));
        const bounce = Math.max(0, flight - GRAIN_TRAVEL);
        grain.set(m.x + sample.x * spread, mix(m.mouth + 0.24, m.bottom + 0.017 + sample.scale * 0.7, fall * fall)
          + 0.041 * Math.abs(Math.sin(bounce * 23)) * Math.exp(-bounce * 12), m.z + sample.z * spread);
      }
      scratch.scale.setScalar(sample.scale * ease(t, 0.42, 0.64));
      scratch.rotation.set(i, i * 0.72 + fall * 8, i * 0.25);
      scratch.updateMatrix();
      grains.current.setMatrixAt(i, scratch.matrix);
    }
    grains.current.instanceMatrix.needsUpdate = true;
  });
  return <>
    <Pickup id="jar" slot="jar" target={source}><ReagentJar source={source} color={color} solid /></Pickup>
    <Pickup id="spoon" slot="spoon" target={source}>
      <group ref={spoon}><ModelAsset model="spoon" position={[0.328, 0, 0]} /></group>
    </Pickup>
    <instancedMesh ref={grains} args={[undefined, undefined, grainCount]} visible={false} frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} /><meshStandardMaterial color={color} roughness={0.82} />
    </instancedMesh>
  </>;
}

function TransferDrops({ color }: { color: string }) {
  const motion = useMotion();
  const drops = useRef<THREE.InstancedMesh>(null);
  const scratch = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    if (!drops.current) return;
    const m = motion?.action === 'drop' ? motion : null;
    drops.current.visible = !!m;
    if (!m) return;
    m.drops.forEach(({ release, impact }, index) => {
      const elapsed = m.time - release;
      const grow = ease(elapsed, -0.18, 0);
      const gravityDrop = GRAVITY * Math.max(0, elapsed) ** 2 / 2;
      const stretch = 1.1 + 0.57 * (1 - ease(elapsed, 0, 0.14));
      const splash = ease(m.time, impact, impact + 0.06);
      scratch.position.set(m.x + m.impactX, Math.max(m.surface, m.tip - grow * 0.045 - gravityDrop), m.z + m.impactZ);
      scratch.scale.set(1 + splash, stretch * (1 - splash), 1 + splash).multiplyScalar(0.031 * grow * (1 - splash));
      scratch.updateMatrix();
      drops.current!.setMatrixAt(index, scratch.matrix);
    });
    drops.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={drops} args={[undefined, undefined, 3]} visible={false} frustumCulled={false} renderOrder={3}>
    <sphereGeometry args={[1, 16, 12]} />
    <meshPhysicalMaterial color={color} transparent opacity={0.79} roughness={0.09} clearcoat={1} depthWrite={false} />
  </instancedMesh>;
}

export function OperationAnimator() {
  const m = useMotion();
  const run = useLabStore((state) => state.activeOperation);
  if (!run) return null;
  const action = operationAction(run);
  const reagent = run.substanceId && substanceById.get(run.substanceId);
  const guided = !!run.scenario;
  if (action === 'scoop-solid') return <SolidTransfer color={reagent ? reagent.appearance.color : '#ebe9da'}
    source={guided ? guidedPowderJar : powderJar} />;
  const color = reagent && reagent.category !== 'indicator' ? reagent.appearance.color : '#82c6df';
  if (action === 'pour') return <Pickup id="stock" slot="stock" target={stockFlask}>
    <PourTransfer motion={m} source={stockFlask} color={color} />
  </Pickup>;
  if (action !== 'drop') return null;
  const jar = liquidJar(guided);
  return <>
    <Pickup id="jar" slot="jar" target={jar}><ReagentJar source={jar} color={color} /></Pickup>
    <TransferDrops color={color} />
  </>;
}
