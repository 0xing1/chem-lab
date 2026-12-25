import { flocSeed } from '../../scene/instrumentMotion';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { useLabStore, type ApparatusInstance } from '../../app/store/labStore';
import type { PhenomenonEvent } from '../../chemistry/engine/types';
import { gasTubePath, vesselProfile } from '../../scene/vesselVisuals';
import { useMotion, useReactionPlayback } from '../../scene/MotionProvider';
import { GAS_FEED_START, GAS_TRANSIT, fluidHeight } from '../../scene/motion';
import { GAS_TRANSIT_MS } from '../../chemistry/engine/types';
import { substanceById } from '../../chemistry/substances/catalog';
import { BubbleMaterial } from './BubbleMaterial';
import { FlocMaterial } from './FlocMaterial';
import { GasPlume } from './GasPlume';
import { sedimentMotion, smoothProgress } from './phenomenonProgress';

type LabTheme = 'light' | 'dark';
type GasEvent = Extract<PhenomenonEvent, { kind: 'gas-bubbles' }>;
type DepositEvent = Extract<PhenomenonEvent, { kind: 'precipitate' }>;
type FlowEvent = Extract<PhenomenonEvent, { kind: 'gas-flow' }>;
const BUBBLES = 66;
const PRECIPITATE = 630;
const flocs = Array.from({length: PRECIPITATE}, (_, i) => flocSeed(i));
const FLOW = 19;
const BUBBLE_COLOR = { light: '#35647c', dark: '#afdae7' };
const GAS_TRACK_COLOR = { light: '#077987', dark: '#b6eee1' };
const bubbleSamples = Array.from({ length: BUBBLES }, (_, index) => {
  const sample = (salt: number) => THREE.MathUtils.euclideanModulo(Math.sin((index + 1) * 41.237 + salt) * 43758.5453, 1);
  return { radius: Math.sqrt(sample(1)), angle: sample(8) * Math.PI * 2, height: sample(16), size: sample(32), speed: sample(64), birth: sample(128) };
});

export function VesselEffects({ item, theme }: { item: ApparatusInstance; theme: LabTheme }) {
  const { events = [], elapsed: elapsedMs } = useReactionPlayback();
  const motion = useMotion();
  const action = motion?.run.targetVesselId === item.id ? motion : null;
  const feed = action?.action === 'gas-feed' ? action : null;
  const flow = events.find((event): event is FlowEvent => event.kind === 'gas-flow' && event.toVesselId === item.id);
  const form = events.find((event): event is DepositEvent => event.kind === 'precipitate' && event.vesselId === item.id && event.mode === 'form');
  const dissolve = events.find((event): event is DepositEvent => event.kind === 'precipitate' && event.vesselId === item.id && event.mode === 'dissolve');
  const gas = events.find((event): event is GasEvent => event.kind === 'gas-bubbles' && event.vesselId === item.id);
  const bubbles = useRef<THREE.InstancedMesh>(null);
  const deposit = useRef<THREE.InstancedMesh>(null);
  const transform = useMemo(() => new THREE.Object3D(), []);
  const profile = vesselProfile(item.kind);
  const volume = useLabStore((state) => state.vessels[item.id]?.solutionVolumeMl ?? 0);
  const gasTint = gas?.color ?? (feed?.run.substanceId && substanceById.get(feed.run.substanceId)?.appearance.color);
  const gasColor = useMemo(() => new THREE.Color(gasTint || '#ffffff'), [gasTint]);
  const coloredGas = gasTint === substanceById.get('nitrogen-dioxide')?.appearance.color || gasTint === substanceById.get('chlorine')?.appearance.color;
  const height = () => action ? action.surface - action.bottom : fluidHeight(volume, profile.maxFill);
  const start = gas?.startMs ?? (flow ? flow.startMs + GAS_TRANSIT_MS : 0);
  const duration = gas?.durationMs ?? (flow ? flow.durationMs - GAS_TRANSIT_MS + 410 : 1680);
  const fromSurface = form && form.color !== substanceById.get('calcium-carbonate')?.appearance.color;
  const gasAge = () => feed ? (feed.time - GAS_FEED_START - GAS_TRANSIT) * 1000 : elapsedMs() - start;

  useFrame(({ clock, camera }) => {
    const elapsed = elapsedMs();
    const age = gasAge();
    const fill = height();
    const bubbleMesh = bubbles.current;
    if (bubbleMesh) {
      bubbleMesh.visible = age > 0 && age < duration && fill > 0.02;
      if (bubbleMesh.visible) {
        for (let index = 0; index < BUBBLES; index++) {
          const seed = bubbleSamples[index];
          const birth = seed.birth * 665;
          const seconds = (age - birth) / 1000;
          const period = 0.49 + 0.84 * (1 - seed.size) + seed.speed * 0.20;
          const u = Math.max(0, seconds / period) % 1;
          const rise = u * (0.76 + 0.24 * u);
          const r = profile.radius - profile.taper * fill * rise;
          const spread = feed || flow ? .032 + .52 * Math.sqrt(rise) : .32 + .29 * rise;
          const radius = Math.min(r * .71, r * spread * seed.radius + .005 * Math.sin(19 * u + seed.angle));
          const angle = seed.angle + 0.47 * Math.sin(6.1 * u + seed.birth * 5) + 0.16 * Math.sin(13.8 * seconds);
          const fade = smoothProgress(u, 0, 0.12) * (1 - smoothProgress(u, 0.91, 1)) * (1 - smoothProgress(age / duration, 0.78, 1));
          const scale = fade * (.14 + seed.size ** 2 * .54) * (.73 + .27 * rise);
          const outlet = feed || flow ? Math.min(fill * 0.65, 0.055) : 0.015;
          transform.position.set(Math.sin(angle) * radius, profile.bottom + outlet + (fill - outlet) * rise, Math.cos(angle) * radius);
          const wobble = 1 + .08 * rise + .09 * Math.sin(18 * u + seed.angle);
          transform.scale.set(wobble, 1 / wobble, 1).multiplyScalar(seconds > 0 && seed.speed < 0.49 + 0.51 * (gas?.intensity ?? 1) ? scale * 0.89 : 0);
          transform.updateMatrix();
          bubbleMesh.setMatrixAt(index, transform.matrix);
        }
        bubbleMesh.instanceMatrix.needsUpdate = true;
      }
    }
    const depositMesh = deposit.current;
    if (depositMesh) {
      const { amount, forming, dissolving, settle } = sedimentMotion(form, dissolve, elapsed);
      depositMesh.visible = amount > 0.002;
      if (depositMesh.visible) {
        for (let index = 0; index < PRECIPITATE; index++) {
          const grain = flocs[index];
          const growth = smoothProgress(forming, .26 * grain.birth, .25 + .27 * grain.birth);
          const reach = smoothProgress(forming, .02 + .08 * grain.birth, .54 + .13 * grain.birth);
          const lifted = Math.sin(Math.PI * dissolving) * (.14 + .18 * grain.speed);
          const falling = 1 - smoothProgress(settle, .08 + .27 * grain.speed, .68 + .32 * grain.speed);
          const suspended = Math.min(1, falling + lifted);
          const swirl = grain.angle + grain.height * 2.1 + clock.elapsedTime * (.89 + .6 * grain.speed);
          const source = fromSurface ? .89 : .095;
          const depth = THREE.MathUtils.lerp(source, .06 + .79 * grain.height, reach);
          const shelf = .015 + (.008 + .041 * (1 - grain.radius)) * grain.height;
          const y = Math.min(.93 * fill, shelf + suspended * fill * (depth + .028 * Math.sin(swirl)));
          const boundary = profile.radius - profile.taper * y;
          const drift = suspended * (.20 * Math.sin(swirl) + .57 * Math.sin(reach * Math.PI));
          const angle = grain.angle + drift;
          const radius = boundary * grain.radius * (.09 + .89 * reach);
          const eroded = grain.birth < (dissolve?.remainingFraction ?? 0) ? 1
            : 1 - smoothProgress(dissolving, .32 * grain.size, .53 + .47 * grain.size);
          const loading = Math.min(1, Math.sqrt(Math.max(0, form?.amount ?? dissolve?.amount ?? .002) / .002));
          const size = growth * eroded * (.27 + grain.size * .69) * (.54 + .46 * loading);
          const scale = Math.min(size, Math.max(0, Math.min(boundary - radius, fill - y, y)) / .038);
          const origin = fromSurface && item.kind !== 'flask' ? 1 - reach : 0;
          transform.position.set(Math.sin(angle) * radius - .045 * origin, profile.bottom + y,
            Math.cos(angle) * radius + .025 * origin);
          transform.quaternion.copy(camera.quaternion);
          transform.scale.set(scale * 1.09, scale * (.51 + suspended * .58), scale);
          transform.updateMatrix();
          depositMesh.setMatrixAt(index, transform.matrix);
        }
        depositMesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return <>
    {(gas || flow || feed) && <instancedMesh ref={bubbles} args={[undefined, undefined, BUBBLES]} visible={false} frustumCulled={false} renderOrder={3} raycast={() => null}>
      <sphereGeometry args={[0.036, 12, 9]} /><BubbleMaterial color={BUBBLE_COLOR[theme]} />
    </instancedMesh>}
    {coloredGas && <GasPlume mouth={profile.mouth} narrow={item.kind === 'flask'} surface={() => profile.bottom + height()}
      elapsedMs={gasAge} duration={duration} intensity={gas?.intensity ?? 0.55} color={gasColor} />}
    {(form || dissolve) && <instancedMesh ref={deposit} args={[undefined, undefined, PRECIPITATE]} visible={false} frustumCulled={false} renderOrder={2} raycast={() => null}>
      <planeGeometry args={[0.065, 0.060]} /><FlocMaterial color={form?.color ?? dissolve?.color ?? '#e7e6d8'} />
    </instancedMesh>}
  </>;
}

function GasFlowParticles({ path, event, theme }: {
  path: THREE.Curve<THREE.Vector3>; event?: FlowEvent; theme: LabTheme;
}) {
  const motion = useMotion();
  const playback = useReactionPlayback();
  const mesh = useRef<THREE.InstancedMesh>(null);
  const transform = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    if (!mesh.current) return;
    const elapsed = event ? playback.elapsed() - event.startMs : ((motion?.time ?? 0) - GAS_FEED_START) * 1000;
    const duration = event?.durationMs ?? 2180;
    mesh.current.visible = elapsed > 0 && elapsed < duration;
    if (!mesh.current.visible) return;
    for (let index = 0; index < FLOW; index++) {
      const phase = (elapsed - index * (duration - GAS_TRANSIT_MS) / (FLOW - 1)) / GAS_TRANSIT_MS;
      path.getPointAt(THREE.MathUtils.clamp(phase, 0, 1), transform.position);
      transform.scale.setScalar(phase > 0 && phase <= 1 ? 0.88 + (index % 3) * 0.12 : 0);
      transform.updateMatrix();
      mesh.current.setMatrixAt(index, transform.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[undefined, undefined, FLOW]} visible={false} frustumCulled={false} renderOrder={3}>
    <sphereGeometry args={[0.010, 10, 8]} /><BubbleMaterial color={GAS_TRACK_COLOR[theme]} />
  </instancedMesh>;
}

export function ReactionTimelineVfx({ theme }: { theme: LabTheme }) {
  const apparatus = useLabStore((state) => state.apparatus);
  const motion = useMotion();
  const playback = useReactionPlayback();
  const flow = playback.events?.find((event): event is FlowEvent => event.kind === 'gas-flow');
  const feed = motion?.action === 'gas-feed' ? motion : null;
  const temporary = feed && apparatus.tube?.toVesselId !== feed.run.targetVesselId;
  const pipe = useMemo(() => {
    const tube = apparatus.tube;
    if (!tube) return null;
    const inlet = temporary && feed ? {
      ...tube, position: [feed.x - 0.91, feed.mouth - 0.06, feed.z - 0.32] as ApparatusInstance['position'],
      fromVesselId: null, toVesselId: feed.run.targetVesselId,
    } : tube;
    const path = gasTubePath(inlet, apparatus);
    return { path, points: path.getPoints(56) };
  }, [apparatus, temporary, feed]);
  if (!pipe || (!flow && !feed)) return null;
  return <>
    {temporary && <Line points={pipe.points} transparent opacity={0.92} color="#70a7ae" lineWidth={4} />}
    <GasFlowParticles path={pipe.path} event={flow} theme={theme} />
  </>;
}
