import { GlassLink } from './GlassLink';
import { TubeCondensation } from './TubeCondensation';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { FREE_RIG, useLabStore, type ApparatusInstance } from '../app/store/labStore';
import { reactionScenarioById } from '../app/store/reactionScenarios';
import { substanceById } from '../chemistry/substances/catalog';
import { WickFlame } from '../vfx/phenomena/PhenomenonParticles';
import { VesselEffects } from '../vfx/phenomena/ReactionTimelineVfx';
import { HOT_TUBE, JOINT } from '../app/store/heatingRig';
import { GasConduit } from './GasConduit';
import { useToolMotion } from './toolMotion';
import { ModelAsset } from './ModelAsset';
import { VesselContents } from './VesselContents';
import { gasTubePath, isVessel, vesselModels, vesselProfile } from './vesselVisuals';
import { GlassFootprint } from '../vfx/phenomena/GlassFootprint';
import { apparatusModelRegistry, type ApparatusModelId } from '../assets/modelRegistry';

interface ApparatusNodeProps {
  section?: boolean;
  theme: 'light' | 'dark';
  item: ApparatusInstance;
  allApparatus: Record<string, ApparatusInstance>;
  labels: RefObject<HTMLDivElement>;
}

const toolModels: Partial<Record<ApparatusInstance['kind'], ApparatusModelId>> = {
  stand: 'retort-stand', lamp: 'alcohol-lamp', tripod: 'tripod', thermometer: 'thermometer',
  dropper: 'dropper', 'reagent-rack': 'reagent-rack', 'glass-rod': 'glass-rod',
};

function nearestVessel(position: THREE.Vector3, items: Record<string, ApparatusInstance>, skipId: string) {
  return Object.values(items).filter((item) => item.id !== skipId && !item.stowed && isVessel(item.kind))
    .map((item) => ({ item, distance: Math.hypot(item.position[0] - position.x, item.position[2] - position.z) }))
    .filter(({ distance }) => distance < 0.86).sort((a, b) => a.distance - b.distance)[0]?.item;
}

function TubeModel({ item, allApparatus }: Pick<ApparatusNodeProps, 'item' | 'allApparatus'>) {
  const origin = useMemo(() => new THREE.Vector3(...item.position), [item.position]);
  const path = useMemo(() => gasTubePath(item, allApparatus), [item, allApparatus]);
  const points = useMemo(() => path.getPoints(48).map((point) => point.sub(origin)), [path, origin]);
  if (item.fromVesselId && item.toVesselId) {
    return <GasConduit path={path} origin={origin} />;
  }
  const connected = !!item.fromVesselId || !!item.toVesselId;
  return connected ? <GlassLink points={points} /> : <ModelAsset model="conduit" />;
}

function DipTubeClip() {
  return <group position={[0, vesselProfile('beaker').mouth, 0]}>
    <mesh position={[0, 0.215, FREE_RIG.dipZ]}>
      <cylinderGeometry args={[0.038, 0.034, 0.092, 24, 1, true]} />
      <meshStandardMaterial color="#38888c" roughness={0.36} side={THREE.DoubleSide} />
    </mesh>
    <mesh position={[0, 0.042, FREE_RIG.dipZ]} rotation={[Math.PI / 2, 0, 0]}>
      <torusGeometry args={[0.036, 0.013, 12, 28]} /><meshStandardMaterial color="#385674" />
    </mesh>
    <mesh position={[0, 0.042, -0.322]}>
      <boxGeometry args={[0.059, 0.026, 0.196]} /><meshStandardMaterial color="#71899c" metalness={0.5} />
    </mesh>
    {[-0.405, -0.337].map(z => <mesh key={z} position={[0, -0.014, z]}>
      <boxGeometry args={[0.06, 0.104, 0.023]} /><meshStandardMaterial color="#385674" />
    </mesh>)}
  </group>;
}

// Reuse the weighted foot and upright. Swap the original ring clamp for a lined open cradle.
const ringParts = ['Boss', 'CrossArm', 'Adjuster', 'Wing', 'SupportRing', 'Insulator'];

function HoseStand() {
  const rail = FREE_RIG.saddleHeight - JOINT.hoseRadius - 0.04;
  const { arm } = FREE_RIG;
  return <>
    <group scale={[0.72, 1, 0.72]}>
      <ModelAsset model="retort-stand" hiddenParts={ringParts} position={[0.18, 0, 0.098 - arm / 0.72]} />
    </group>
    <mesh position={[0, rail, -arm]} castShadow>
      <cylinderGeometry args={[0.062, 0.062, 0.108, 24]} /><meshStandardMaterial color="#23536a" metalness={0.45} />
    </mesh>
    <mesh position={[0, rail, -arm / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.022, 0.022, arm + 0.01, 20]} /><meshStandardMaterial color="#b3c5d4" metalness={0.58} roughness={0.24} />
    </mesh>
    <mesh position={[0.074, rail, -arm]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.028, 0.028, 0.049, 12]} /><meshStandardMaterial color="#c49b59" metalness={0.55} />
    </mesh>
    <mesh position={[0, rail, 0]}>
      <boxGeometry args={[0.118, 0.041, 0.055]} /><meshStandardMaterial color="#28495b" />
    </mesh>
    {[-0.04, 0.04].map(x => <mesh key={x} position={[x, FREE_RIG.saddleHeight, 0]} rotation={[Math.PI, Math.PI / 2, 0]}>
      <torusGeometry args={[JOINT.hoseRadius + 0.013, 0.013, 12, 28, Math.PI]} />
      <meshStandardMaterial color="#27475a" roughness={0.42} />
    </mesh>)}
  </>;
}

function ToolModel({ item, labels }: Pick<ApparatusNodeProps, 'item' | 'labels'>) {
  const scenarioId = useLabStore((state) => state.reactionScenarioId);
  const step = useLabStore((state) => state.reactionStepIndex);
  const model = item.kind === 'stand' && scenarioId === 'thermal-gas-cascade'
    ? 'thermal-stand' : toolModels[item.kind];
  if (!model) return null;
  const flame = apparatusModelRegistry['alcohol-lamp'].snapPoints.find((point) => point.role === 'flame')!.position;
  const scenario = scenarioId && item.kind === 'reagent-rack' ? reactionScenarioById.get(scenarioId) : undefined;
  const active = useLabStore((state) => state.activeOperation);
  const reagent = scenario && (active?.scenario?.step.operation ?? scenario.steps[Math.min(step, scenario.steps.length - 1)].operation);
  const reagentLabel = reagent?.substanceId ? substanceById.get(reagent.substanceId)?.name : undefined;
  return <>
    <ModelAsset model={model} position={item.kind === 'tripod' ? [0, 0, -0.038] : undefined} />
    {item.kind === 'lamp' && <WickFlame position={flame} lit={item.snappedTo === 'lit'} thermal={scenarioId === 'thermal-gas-cascade'} />}
    {reagentLabel && <Html position={[0, 0.06, 0.35]} portal={labels} center style={{ pointerEvents: 'none' }}>
      <span className="apparatus-tag">{reagent?.concentrationTier === 'concentrated' ? '浓' : reagent?.substanceId === 'hydrochloric-acid' ? '稀' : ''}{reagentLabel}</span>
    </Html>}
  </>;
}

export function ApparatusNode({ item, allApparatus, labels, theme, section }: ApparatusNodeProps) {
  const group = useRef<THREE.Group>(null);
  const scenarioId = useLabStore((state) => state.reactionScenarioId);
  useToolMotion(group, item, allApparatus.tripod?.snappedTo);
  const dragging = useRef(false);
  const offset = useMemo(() => new THREE.Vector3(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0)), []);
  const controls = useThree((state) => state.controls) as { enabled: boolean } | null;
  const snapApparatus = useLabStore((state) => state.snapApparatus);
  const setSelectedVessel = useLabStore((state) => state.setSelectedVessel);
  const isMoving = useLabStore((state) => !!state.activeOperation || state.takingOut.length > 0);
  const vessel = isVessel(item.kind);
  const thermal = scenarioId === 'thermal-gas-cascade';
  const generator = thermal && item.id === 'beakerA';
  const connectedTube = item.kind === 'tube' && !!(item.fromVesselId && item.toVesselId);

  useEffect(() => () => { if (dragging.current && controls) controls.enabled = true; }, [controls]);

  const onPointerDown = (event: ThreeEvent<PointerEvent>) => {
    // Three raycasts invisible descendants too, including uninitialized instance matrices.
    if (event.button !== 0 || !group.current || !event.object.visible || isMoving) return;
    if (vessel) {
      event.stopPropagation();
      setSelectedVessel(item.id);
    }
    if (scenarioId || connectedTube || item.snappedTo === 'hose-support') return;
    event.stopPropagation();
    plane.constant = -item.position[1];
    if (!event.ray.intersectPlane(plane, hit)) return;
    dragging.current = true;
    offset.copy(hit).sub(group.current.position);
    (event.target as Element).setPointerCapture(event.pointerId);
    if (controls) controls.enabled = false;
  };

  const onPointerMove = (event: ThreeEvent<PointerEvent>) => {
    if (!dragging.current || !group.current || !event.ray.intersectPlane(plane, hit)) return;
    event.stopPropagation();
    group.current.position.x = THREE.MathUtils.clamp(hit.x - offset.x, -3.14, 3.14);
    group.current.position.z = THREE.MathUtils.clamp(hit.z - offset.z, -0.74, 1.61);
    if (vessel && allApparatus.tube.fromVesselId) {
      snapApparatus(item.id, group.current.position.toArray());
    }
  };

  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    if (!dragging.current || !group.current) return;
    event.stopPropagation();
    // Pointer moves can be coalesced between renders. Commit the release point itself.
    if (event.ray.intersectPlane(plane, hit)) {
      group.current.position.x = THREE.MathUtils.clamp(hit.x - offset.x, -3.14, 3.14);
      group.current.position.z = THREE.MathUtils.clamp(hit.z - offset.z, -0.74, 1.61);
    }
    dragging.current = false;
    if (controls) controls.enabled = true;
    (event.target as Element).releasePointerCapture(event.pointerId);
    const target = !vessel && (item.kind === 'tube' || item.kind === 'lamp' || item.kind === 'stand')
      ? nearestVessel(group.current.position, allApparatus, item.id) : undefined;
    const position = group.current.position.toArray() as ApparatusInstance['position'];
    if (target && item.kind === 'lamp') position.splice(0, 3, target.position[0], 0.04, target.position[2] + 0.61);
    if (target && item.kind === 'stand') position.splice(0, 3, target.position[0] - 0.42, 0.04, target.position[2] - 0.5);
    snapApparatus(item.id, position, target?.id);
  };

  return <group ref={group} position={item.position} rotation={item.rotation}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
    onLostPointerCapture={() => { dragging.current = false; if (controls) controls.enabled = true; }}>
    {item.kind === 'tube' ? <TubeModel item={item} allApparatus={allApparatus} /> : vessel ? <>
      {generator ? <>
        <group scale={[0.64, HOT_TUBE.length / vesselProfile(item.kind).mouth, 0.64]}>
          <ModelAsset model="test-tube" glass />
        </group>
        <TubeCondensation vesselId={item.id} />
        <ModelAsset model="rubber-stopper" position={[0, HOT_TUBE.length + JOINT.inlet, 0]}
          section={section} coupled={allApparatus.tube?.fromVesselId === item.id} />
      </> : <ModelAsset model={vesselModels[item.kind as keyof typeof vesselModels]} glass />}
      {item.kind === 'flask' && allApparatus.tube.fromVesselId === item.id &&
        <ModelAsset model="rubber-stopper" position={[0, vesselProfile(item.kind).mouth + JOINT.inlet, 0]} />}
      {item.kind === 'beaker' && allApparatus.tube.fromVesselId === 'flaskB' && <DipTubeClip />}
      {generator && section && <>
        <Html position={[-0.166, HOT_TUBE.length + 0.001, 0]} portal={labels} center style={{ pointerEvents: 'none' }}>
          <span className="apparatus-tag">单孔橡皮塞</span>
        </Html>
        <Html position={[0.074, HOT_TUBE.length - 0.166, 0]} portal={labels} center style={{ pointerEvents: 'none' }}>
          <span className="apparatus-tag">玻璃管内端</span>
        </Html>
        <Html position={[0.078, HOT_TUBE.length + 0.165, 0]} portal={labels} center style={{ pointerEvents: 'none' }}>
          <span className="apparatus-tag">{allApparatus.tube?.fromVesselId ? '软管套口' : '出气口已断开'}</span>
        </Html>
      </>}
      <GlassFootprint radius={vesselProfile(item.kind).radius} onTable={item.position[1] < 0.1} />
      <VesselContents item={item} />
      <VesselEffects item={item} theme={theme} />
      {!section && (item.kind !== 'test-tube' || generator) && <Html position={item.position[1] > 0.5 || (isMoving && !scenarioId) ? [-0.49, 0.08, 0.32] : [0, 0.05, 0.52]} portal={labels} center style={{ pointerEvents: 'none' }}>
        <span className="apparatus-tag" data-vessel={item.id}>{item.label}</span>
      </Html>}
    </> : item.snappedTo === 'hose-support' ? <HoseStand /> : <ToolModel item={item} labels={labels} />}
  </group>;
}
