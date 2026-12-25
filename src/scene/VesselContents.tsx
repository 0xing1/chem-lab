import { CopperDeposit } from './CopperDeposit';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useLabStore, type ApparatusInstance } from '../app/store/labStore';
import { substanceById } from '../chemistry/substances/catalog';
import { HOT_TUBE } from '../app/store/heatingRig';
import { vesselProfile } from './vesselVisuals';
import { useMotion, useReactionPlayback } from './MotionProvider';
import { fluidHeight, powderSamples } from './motion';
import { applyLiquidOptics, CLEAR_SOLUTION, liquidUniforms } from '../vfx/phenomena/liquidOptics';
import { eventProgress, sedimentMotion } from '../vfx/phenomena/phenomenonProgress';
import type { PhenomenonEvent } from '../chemistry/engine/types';

const CLEAR_COLOR = new THREE.Color(CLEAR_SOLUTION);
const HEAT_GLOW = new THREE.Color('#ef9751');
const SOLID_PIECES = powderSamples.length;

export function VesselContents({ item }: { item: ApparatusInstance }) {
  const vessel = useLabStore((state) => state.vessels[item.id]);
  const motion = useMotion();
  const action = motion?.run.targetVesselId === item.id ? motion : null;
  const playback = useReactionPlayback();
  const profile = vesselProfile(item.kind);
  const liquid = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>>(null);
  const solids = useRef<THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(null);
  const transform = useMemo(() => new THREE.Object3D(), []);
  const cylinder = useMemo(() => {
    const points = [new THREE.Vector2(0, -0.5), new THREE.Vector2(0.98, -0.5), new THREE.Vector2(1, -0.472), new THREE.Vector2(1, 0.494)];
    for (let i = 44; i >= 0; i--) points.push(new THREE.Vector2(i / 44, 0.5));
    return new THREE.LatheGeometry(points, 80);
  }, []);
  const original = useMemo(() => cylinder.attributes.position.clone(), [cylinder]);
  useEffect(() => () => cylinder.dispose(), [cylinder]);
  const color = useMemo(() => new THREE.Color(), []);
  const baseColor = useRef(CLEAR_COLOR.clone());
  const transition = useRef<{ event: PhenomenonEvent; from: THREE.Color } | null>(null);
  const uniforms = useMemo(liquidUniforms, []);
  const compile = useCallback<THREE.MeshPhysicalMaterial['onBeforeCompile']>((shader) => applyLiquidOptics(shader, uniforms), [uniforms]);
  const height = useRef(0);
  const solidScale = useRef(0);
  const metal = useRef(false);
  const events = playback.events;
  const liquidEvent = events?.find((event) => event.kind === 'liquid-color' && event.vesselId === item.id);
  const form = events?.find((event) => event.kind === 'precipitate' && event.vesselId === item.id && event.mode === 'form');
  const dissolve = events?.find((event) => event.kind === 'precipitate' && event.vesselId === item.id && event.mode === 'dissolve');
  const heat = events?.find((event) => event.kind === 'heat' && event.vesselId === item.id);
  const content = vessel?.contents.find((amount) => amount.phase === 'solid' && amount.amountMol > 1e-9
    && (!(form || dissolve) || !['calcium-carbonate', 'copper-hydroxide', 'ferric-hydroxide'].includes(amount.substanceId)));
  const colored = vessel?.contents.find((amount) => ['copper-nitrate', 'copper-sulfate', 'ferrous-sulfate', 'ferric-chloride', 'potassium-permanganate'].includes(amount.substanceId));
  const indicator = vessel?.contents.map((amount) => substanceById.get(amount.substanceId)?.indicatorRange).find(Boolean);
  const pH = vessel?.pH;
  const colorTarget = liquidEvent?.kind === 'liquid-color' ? liquidEvent.color
    : indicator && pH != null ? pH < indicator.lowPh ? indicator.acidicColor : pH > indicator.highPh ? indicator.basicColor : indicator.transitionColor
      : colored ? substanceById.get(colored.substanceId)?.appearance.color : null;

  useFrame(({ clock }, delta) => {
    if (!liquid.current || !solids.current) return;
    const dt = Math.min(delta, 0.1);
    const elapsed = playback.elapsed();
    const fill = action ? action.surface - action.bottom : fluidHeight(vessel?.solutionVolumeMl ?? 0, profile.maxFill);
    const next = action ? fill : THREE.MathUtils.damp(height.current, fill, 9, dt);
    const mesh = liquid.current;
    if (Math.abs(next - height.current) > 0.0001) {
      height.current = next;
      const positions = cylinder.attributes.position;
      for (let index = 0; index < positions.count; index++) {
        const fraction = (original.getY(index) + 0.5) * next;
        const radius = profile.radius - profile.taper * fraction;
        positions.setXYZ(index, original.getX(index) * radius, profile.bottom + fraction, original.getZ(index) * radius);
      }
      positions.needsUpdate = true;
      cylinder.computeVertexNormals();
    }
    mesh.visible = height.current > 0.002;
    const levelMotion = Math.max(action?.ripple ?? 0, Math.min(1, Math.abs(fill - height.current) * 3));
    const { haze, settle, amount: sedimentMass } = sedimentMotion(form, dissolve, elapsed);
    if (colorTarget) color.set(colorTarget);
    else color.copy(CLEAR_COLOR);
    if (liquidEvent?.kind === 'liquid-color') {
      if (transition.current?.event !== liquidEvent) {
        transition.current = { event: liquidEvent, from: baseColor.current.clone() };
      }
      const { from } = transition.current;
      const dye = eventProgress(liquidEvent, elapsed);
      uniforms.dyeFrom.value.copy(from);
      uniforms.dyeTo.value.copy(color);
      uniforms.dyeAdvance.value = dye;
      uniforms.surfaceEntry.value = liquidEvent.origin === 'surface' ? 1 : 0;
      if (action) uniforms.entryPoint.value.set(action.impactX, action.impactZ);
      baseColor.current.copy(from).lerp(color, dye);
      uniforms.surfaceRipple.value = Math.max(levelMotion, Math.sin(Math.PI * dye) * (liquidEvent.origin === 'surface' ? 0.44 : 0.08));
    } else {
      transition.current = null;
      baseColor.current.lerp(color, 1 - Math.exp(-dt * 6));
      uniforms.dyeFrom.value.copy(baseColor.current);
      uniforms.dyeAdvance.value = 0;
      uniforms.entryPoint.value.set(action?.impactX ?? 0, action?.impactZ ?? 0);
      uniforms.surfaceRipple.value = levelMotion;
    }
    uniforms.fluidTime.value = clock.elapsedTime;
    uniforms.swirl.value = THREE.MathUtils.damp(uniforms.swirl.value, action?.spin ?? 0, action?.spin ? 8 : 2.4, dt);
    if (action?.action === 'stir') uniforms.swirlPhase.value = action.stirAngle;
    uniforms.topRadius.value = profile.radius - profile.taper * height.current;
    uniforms.mixedHeight.value.set(profile.bottom, height.current);
    uniforms.vesselRadius.value = profile.radius;
    const depositAmount = form?.kind === 'precipitate' ? form.amount : dissolve?.kind === 'precipitate' ? dissolve.amount : 0;
    const loading = Math.min(1, Math.sqrt(Math.max(0, depositAmount) / .002));
    uniforms.suspendedChalk.value = haze * loading;
    const sediment = form ?? dissolve;
    if (sediment?.kind === 'precipitate') uniforms.sedimentTint.value.set(sediment.color);
    uniforms.sedimentMass.value = sedimentMass * loading;
    uniforms.settledFraction.value = settle;
    const saturation = Math.max(baseColor.current.r, baseColor.current.g, baseColor.current.b) - Math.min(baseColor.current.r, baseColor.current.g, baseColor.current.b);
    mesh.material.opacity = THREE.MathUtils.clamp(0.32 + saturation * 0.55, 0.32, 0.73);
    mesh.material.emissive.copy(HEAT_GLOW);
    mesh.material.emissiveIntensity = (Math.sin(eventProgress(heat, elapsed) * Math.PI) * 0.08) + (action?.fire ?? 0) * 0.025;

    const particles = solids.current;
    const shade = content && substanceById.get(content.substanceId)?.appearance.color;
    if (shade) {
      particles.material.color.set(shade);
      metal.current = content.substanceId === 'copper' || content.substanceId === 'iron';
      particles.material.metalness = metal.current ? 0.56 : 0;
    }
    const consumed = action?.run.prediction?.status === 'reaction' && action.run.prediction.reactions.some((reaction) =>
      reaction.vesselId === item.id && reaction.reactantsConsumed.some((change) => change.substanceId === content?.substanceId));
    const amount = content ? Math.min(1, 0.62 + content.amountMol * 3) : 0;
    const erosion = consumed ? THREE.MathUtils.clamp(elapsed / 2400, 0, 1) : 0;
    if (action?.action === 'scoop-solid' && !content && action.received >= 1) solidScale.current = 0.68;
    else solidScale.current = THREE.MathUtils.damp(solidScale.current, amount * (1 - erosion), content ? 10 : 2.5, dt);
    particles.visible = solidScale.current > 0.005 && !(action?.action === 'scoop-solid' && !content);
    if (!particles.visible) return;
    for (let index = 0; index < SOLID_PIECES; index++) {
      const spin = uniforms.swirl.value;
      const sample = powderSamples[index];
      const angle = sample.angle + spin * Math.sin(index + clock.elapsedTime * 2.6) * 0.23;
      const radius = profile.radius * 0.55 * sample.distance;
      const grain = sample.scale;
      transform.position.set(Math.sin(angle) * radius, profile.bottom + 0.014 + grain * 0.7 + spin * (index % 4) * 0.007, Math.cos(angle) * radius);
      if (item.id === 'beakerA' && item.kind === 'test-tube') {
        const side = sample.z * 0.058;
        transform.position.set(Math.sqrt(0.09 ** 2 - side ** 2) - grain - (1 - sample.distance) * 0.019,
          HOT_TUBE.sample + sample.x * 0.134, side);
      }
      transform.rotation.set(metal.current ? 0.08 * (index % 5) : index, sample.angle * 3.7, metal.current ? 0.16 : 0.21 * index);
      transform.scale.set(metal.current ? 2.4 : 1, metal.current ? 0.24 : 0.88, 1.18).multiplyScalar(grain * solidScale.current / 0.68);
      transform.updateMatrix();
      particles.setMatrixAt(index, transform.matrix);
    }
    particles.instanceMatrix.needsUpdate = true;
  });

  return <>
    <mesh ref={liquid} geometry={cylinder} renderOrder={1} visible={false} frustumCulled={false} raycast={() => null}>
      <meshPhysicalMaterial onBeforeCompile={compile} roughness={0.1} ior={1.333} clearcoat={0.32} transparent opacity={0.35} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
    <CopperDeposit vesselId={item.id} host={solids} count={SOLID_PIECES} floor={profile.bottom} radius={profile.radius} />
    <instancedMesh ref={solids} args={[undefined, undefined, SOLID_PIECES]} visible={false} frustumCulled={false}>
      <icosahedronGeometry args={[1, 0]} /><meshStandardMaterial color="#bd6e41" roughness={0.54} />
    </instancedMesh>
  </>;
}
