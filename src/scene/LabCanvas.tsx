import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box3, Fog, PerspectiveCamera, PMREMGenerator, Vector3 } from 'three';
import { HOT_TUBE, onTube } from '../app/store/heatingRig';
import { operationAction, storagePositions, useLabStore } from '../app/store/labStore';
import { ApparatusNode } from './ApparatusNode';
import { ModelAsset } from './ModelAsset';
import { OperationAnimator } from './OperationAnimator';
import { MotionProvider, Pickup, useMotion } from './MotionProvider';
import { guidedPowderJar, liquidJar, powderJar, stockFlask } from './toolMotion';
import { smoothProgress } from '../vfx/phenomena/phenomenonProgress';
import { ReactionTimelineVfx } from '../vfx/phenomena/ReactionTimelineVfx';

const operationLabels: Record<string, string> = {
  add: '取料并投放', 'scoop-solid': '药匙取固体倒入', pour: '倾倒液体',
  drop: '胶头滴管滴加', heat: '点燃酒精灯加热', ignite: '点燃酒精灯', stir: '玻璃棒搅拌',
};

type LabTheme = 'cool' | 'warm' | 'dark';
type View = 'overview' | 'experiment';

const zones = [
  { label: '试管架', detail: '上层为铁架台、三脚架、酒精灯与导管，下层放置试管', x: -2.39, width: 2.22 },
  { label: '玻璃器皿', detail: '锥形瓶与温度计 · 烧杯从左到右为 100、250、400 mL', x: -0.61, width: 1.85 },
  { label: '试剂区', detail: '下层为盐酸、硝酸，各按稀、浓排列。上层为氢氧化钠和酚酞', x: 1.18, width: 2.01 },
  { label: '清洗与工具', detail: '清洗槽与晾干架 · 胶头滴管、药匙和玻璃棒分开放置', x: 2.77, width: 1.68 },
];

const rackLabels = [
  [['铁架台', -3.06, 1.52], ['三脚架', -2.52, 1.21], ['酒精灯', -2.06, 1.12], ['导管', -1.59, 1.00]],
  [['100 mL', -1.01, -0.03], ['250 mL', -0.62, -0.03], ['400 mL', -0.19, -0.03]],
  [['氢氧化钠', 0.55, 0.97], ['酚酞', 0.93, 0.97], ['稀盐酸', 0.52, 0.56], ['浓盐酸', 0.94, 0.56], ['稀硝酸', 1.36, 0.56], ['浓硝酸', 1.78, 0.56]],
  [['清洗槽', 2.48, 0.12], ['晾干架', 2.59, 0.60], ['药匙', 2.86, 0.26], ['滴管', 3.03, 0.92], ['玻璃棒', 3.24, 0.69]],
] as const;

function StorageRack() {
  const apparatus = useLabStore((state) => state.apparatus);
  const run = useLabStore((state) => state.activeOperation);
  const action = run && operationAction(run);
  const hidden = [
    !apparatus.beakerA.stowed && (apparatus.beakerA.kind === 'test-tube' ? 'RackTube_05' : 'Beaker_250ml'),
    !apparatus.dropper.stowed && 'StoredDropper', !apparatus.glassRod.stowed && 'StoredGlassRod',
    action === 'scoop-solid' && 'StoredMicroSpoon',
  ].filter((name): name is string => !!name);
  return <>
    <ModelAsset model="storage-station" position={[0, 0.04, -1.55]} scale={0.94} hiddenParts={hidden} />
    <mesh position={[-1.60, 0.835, -1.56]} castShadow receiveShadow>
      <boxGeometry args={[3.62, 0.05, 0.43]} /><meshStandardMaterial color="#456673" metalness={0.4} roughness={0.33} />
    </mesh>
    {[-3.36, -1.5, 0.16].map((x) => <mesh key={x} position={[x, 0.455, -1.75]} castShadow>
      <boxGeometry args={[0.046, 0.75, 0.07]} /><meshStandardMaterial color="#68818d" metalness={0.5} />
    </mesh>)}
    <mesh position={[-0.17, 0.89, -1.56]} castShadow>
      <cylinderGeometry args={[0.035, 0.062, 0.06, 24]} /><meshStandardMaterial color="#294c5d" />
    </mesh>
    {apparatus.stand.stowed && <ModelAsset model="retort-stand" position={storagePositions.stand} scale={0.38} />}
    {apparatus.tripod.stowed && <ModelAsset model="tripod" position={storagePositions.tripod} scale={0.38} />}
    {apparatus.lamp.stowed && <ModelAsset model="alcohol-lamp" position={storagePositions.lamp} scale={0.38} />}
    {apparatus.tube.stowed && <ModelAsset model="conduit" position={storagePositions.tube} scale={0.38} />}
    {apparatus.flaskB.stowed && <ModelAsset model="erlenmeyer-flask" glass position={storagePositions.flask} scale={0.38} />}
    {action !== 'pour' && <ModelAsset model="erlenmeyer-flask" glass position={storagePositions.stock} scale={0.31} />}
    {apparatus.thermometer.stowed && <ModelAsset model="thermometer" position={storagePositions.thermometer} scale={0.38} />}
  </>;
}

// The exact GLB worktop is at y = 0.04, matching the apparatus placement datum.
const overview = new Box3(new Vector3(-3.63, -0.79, -2.03), new Vector3(3.63, 1.77, 2.03));
const eyeDirection = new Vector3(0.20, 0.49, 1).normalize();
const sideDirection = new Vector3(0.14, 0.09, 1).normalize();

function frameBounds(camera: PerspectiveCamera, bounds: Box3, aspect: number, direction: Vector3) {
  const cameraRight = new Vector3().crossVectors(new Vector3(0, 1, 0), direction).normalize();
  const cameraUp = new Vector3().crossVectors(direction, cameraRight);
  const target = bounds.getCenter(new Vector3());
  const offset = new Vector3();
  const tanY = Math.tan(camera.fov * Math.PI / 360) * 0.88;
  let distance = 0;
  for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
    offset.set(x, y, z).sub(target);
    distance = Math.max(distance, offset.dot(direction) + Math.max(
      Math.abs(offset.dot(cameraRight)) / (tanY * aspect), Math.abs(offset.dot(cameraUp)) / tanY,
    ));
  }
  return { target, eye: target.clone().addScaledVector(direction, Math.max(2.6, distance)) };
}

function SceneCamera({ controlsRef, frameView, section, zone }: {
  zone: number | null;
  section: boolean;
  controlsRef: RefObject<OrbitControlsImpl | null>;
  frameView: RefObject<((view: View) => void) | null>;
}) {
  const { camera, size } = useThree();
  const scenarioId = useLabStore((state) => state.reactionScenarioId);
  const fetching = useLabStore((state) => state.takingOut.length > 0);
  const empty = useLabStore((state) => Object.values(state.apparatus).every((item) => item.stowed));
  const view = useRef<View>(scenarioId ? 'experiment' : 'overview');
  const motion = useMotion();
  const transition = useRef<{ eye: Vector3; target: Vector3; from: Vector3; focus: Vector3; time: number } | null>(null);
  const follow = useRef<{ wide: ReturnType<typeof frameBounds>; close: ReturnType<typeof frameBounds> } | null>(null);
  const initialized = useRef(false);
  const lastAction = useRef(motion?.action);
  const previousRun = useRef(motion?.run.id);
  const lastScenario = useRef(scenarioId);
  const wasFetching = useRef(fetching);
  useLayoutEffect(() => {
    const setView = (mode: View, automatic = false) => {
      if (!(camera instanceof PerspectiveCamera) || !controlsRef.current || !size.width || !size.height) return;
      const state = useLabStore.getState();
      view.current = mode;
      const bounds = mode === 'overview' ? overview : new Box3();
      follow.current = null;
      if (mode === 'experiment' && zone !== null) {
        const { x, width } = zones[zone];
        const top = zone === 0 ? 1.91 : zone === 1 ? 1.57 : 1.32;
        bounds.set(new Vector3(x - width / 2, -0.12, -1.95), new Vector3(x + width / 2, top, -1.08));
      } else if (mode === 'experiment' && scenarioId === 'thermal-gas-cascade') {
        bounds.set(new Vector3(-2.02, -0.06, -0.34), new Vector3(1.72, 2.32, 0.38));
      } else if (mode === 'experiment') {
        const targetId = motion?.run.targetVesselId ?? (state.apparatus[state.selectedVesselId]?.stowed
          ? Object.keys(state.vessels).find((id) => !state.apparatus[id].stowed) ?? state.selectedVesselId : state.selectedVesselId);
        const targets = new Set([targetId]);
        for (const edge of state.connections) {
          if (edge.kind === 'gas-flow' && [edge.from.port, edge.to.port].includes(targetId)) {
            targets.add(edge.from.port).add(edge.to.port);
          }
        }
        Object.values(state.apparatus).filter((item) => !item.stowed && targets.has(item.id)).forEach(({ position: [x, y, z] }) => {
          const high = motion?.action === 'heat' ? Math.max(2.34, y + 1.78)
            : y + (motion?.action === 'stir' ? 2.54 : motion?.action === 'gas-feed' || scenarioId === 'carbon-dioxide-limewater'
              ? 1.78 : !motion && scenarioId && scenarioId !== 'copper-concentrated-nitric' ? 1.46 : 2.03);
          bounds.expandByPoint(new Vector3(x - 0.99, -0.08, z - 0.42));
          bounds.expandByPoint(new Vector3(x + 0.99, high, z + 0.44));
        });
        // The current reagent is labelled at the front of its rack. Keep both in the guided shot.
        const rack = state.apparatus.reagentRack;
        if (scenarioId && !rack.stowed) {
          const [x, y, z] = rack.position;
          bounds.expandByPoint(new Vector3(x + 0.60, y, z - 0.20));
        }
      }
      const heating = mode === 'experiment' && (lastAction.current === 'heat' || scenarioId === 'thermal-gas-cascade');
      const direction = zone !== null ? new Vector3(0, 0.28, 1).normalize() : heating ? sideDirection : eyeDirection;
      const aspect = size.width / size.height;
      const close = frameBounds(camera, bounds.isEmpty() ? overview : bounds, aspect, direction);
      if (automatic && motion && mode === 'experiment') {
        const home = motion.action === 'scoop-solid' ? (motion.run.scenario ? guidedPowderJar : powderJar) : motion.action === 'pour' ? stockFlask
          : motion.action === 'drop' ? state.apparatus.dropper?.position : motion.action === 'stir' ? state.apparatus.glassRod?.position
            : motion.action === 'heat' && !motion.run.scenario ? state.apparatus.tripod?.position : null;
        if (home) {
          const include = ([x, y, z]: number[], margin: number) => {
            bounds.expandByPoint(new Vector3(x - margin, y - 0.055, z + 0.18));
            bounds.expandByPoint(new Vector3(x + margin, y + 1.02, z - 0.18));
          };
          include(home, motion.action === 'stir' ? 0.58 : 0.26);
          if (motion.action === 'drop') {
            include(liquidJar(!!motion.run.scenario), 0.23);
            include(storagePositions.dropper, 0.26);
          }
          const wide = frameBounds(camera, bounds, aspect, direction);
          if (wide.eye.distanceTo(close.eye) > 0.35 || aspect < 1) follow.current = { wide, close };
        }
      }
      const pose = follow.current?.wide ?? close;
      if (section && mode === 'experiment' && !motion) {
        pose.target.set(...onTube(HOT_TUBE.length + 0.05));
        pose.eye.copy(pose.target).add(new Vector3(0, 0, Math.max(0.68, 0.68 / aspect)));
      }
      if (!initialized.current) {
        camera.position.copy(pose.eye);
        controlsRef.current.target.copy(pose.target);
        controlsRef.current.update();
        initialized.current = true;
      } else {
        transition.current = { ...pose, from: camera.position.clone(), focus: controlsRef.current.target.clone(), time: 0 };
      }
    };
    frameView.current = setView;
    const finished = previousRun.current !== undefined && !motion;
    previousRun.current = motion?.run.id;
    if (motion) lastAction.current = motion.action;
    else if (!finished) lastAction.current = undefined;
    const switched = lastScenario.current !== scenarioId;
    lastScenario.current = scenarioId;
    if (switched || fetching || wasFetching.current || empty) {
      view.current = zone !== null || (!fetching && !empty) ? 'experiment' : 'overview';
    }
    wasFetching.current = fetching;
    if (controlsRef.current && (empty || fetching || switched || !finished || follow.current || (scenarioId && view.current === 'experiment'))) {
      setView(motion || section ? 'experiment' : view.current, true);
    }
    const controls = controlsRef.current;
    const interrupt = () => { transition.current = null; follow.current = null; };
    controls?.addEventListener('start', interrupt);
    return () => { frameView.current = null; controls?.removeEventListener('start', interrupt); };
  }, [camera, controlsRef, frameView, size.width, size.height, scenarioId, motion, section, fetching, empty, zone]);
  useFrame(({ scene }, delta) => {
    const tween = transition.current;
    const controls = controlsRef.current;
    if (!controls) return;
    // Keep the rear shelving subdued when viewing a clear vessel from the front.
    if (scene.fog instanceof Fog) {
      const depth = camera.position.distanceTo(controls.target);
      const close = view.current === 'experiment' && zone === null && !fetching && !section;
      scene.fog.near = section ? depth + 0.22 : close ? depth + 0.47 : 12;
      scene.fog.far = section ? depth + 1.18 : close ? depth + 2.56 : 40;
    }
    if (!tween && follow.current && motion) {
      const { wide, close } = follow.current;
      const approach = motion.action === 'drop' ? 1.2 : 0.74;
      const returning = motion.action === 'drop' ? smoothProgress(motion.time, 3.4, motion.duration - 0.32)
        : !motion.run.scenario && motion.action !== 'heat' && smoothProgress(motion.time, motion.duration - 1.0, motion.duration - 0.12);
      const t = smoothProgress(motion.time, approach, approach + 0.93) * (1 - Number(returning));
      camera.position.lerpVectors(wide.eye, close.eye, t);
      controls.target.lerpVectors(wide.target, close.target, t);
      controls.update();
      return;
    }
    if (!tween) return;
    tween.time += Math.min(delta, 0.24);
    const t = smoothProgress(tween.time, 0, fetching ? 0.38 : 0.74);
    camera.position.lerpVectors(tween.from, tween.eye, t);
    controls.target.lerpVectors(tween.focus, tween.target, t);
    controls.update();
    if (t >= 1) transition.current = null;
  }, -1);
  return null;
}

function LabWorld({ controlsRef, frameView, labels, theme, section, zone }: {
  zone: number | null;
  section: boolean;
  controlsRef: RefObject<OrbitControlsImpl | null>;
  frameView: RefObject<((view: View) => void) | null>;
  labels: RefObject<HTMLDivElement>;
  theme: LabTheme;
}) {
  const apparatus = useLabStore((state) => state.apparatus);
  const scenarioId = useLabStore((state) => state.reactionScenarioId);
  const operating = useLabStore((state) => state.activeOperation !== null);
  const isLight = theme !== 'dark';
  const warm = theme === 'warm';
  const contrast = isLight ? 'light' : 'dark';
  const backdrop = warm ? '#ded7ca' : isLight ? '#c7d2dd' : '#1c2a39';
  const { gl, scene } = useThree();
  // Adapt only the 3D buffer after sustained frame drops. Keep the DOM labels and controls at native resolution.
  const slowFrames = useRef(0), smoothFrames = useRef(0);
  useFrame(({ viewport, setDpr }, dt) => {
    slowFrames.current = dt > 0.14 ? slowFrames.current + 1 : 0;
    smoothFrames.current = dt < 1 / 35 ? smoothFrames.current + 1 : 0;
    if (slowFrames.current === 5 && viewport.dpr > 0.7) setDpr(0.7);
    if (smoothFrames.current === 120 && viewport.dpr < viewport.initialDpr) setDpr(viewport.initialDpr);
  });
  useLayoutEffect(() => {
    // Bake a small studio reflection map locally, including when opened over file://.
    const room = new RoomEnvironment();
    const generator = new PMREMGenerator(gl);
    const atlas = generator.fromScene(room, 0.018, 0.1, 100, { size: 128 });
    scene.environment = atlas.texture;
    gl.transmissionResolutionScale = 0.65;
    generator.dispose();
    room.dispose();
    return () => { scene.environment = null; atlas.dispose(); };
  }, [gl, scene]);
  useLayoutEffect(() => { scene.environmentIntensity = isLight ? 0.66 : 0.56; }, [scene, isLight]);
  return <>
    <color attach="background" args={[backdrop]} />
    <fog attach="fog" args={[backdrop, 12, 40]} />
    <hemisphereLight intensity={isLight ? 0.62 : 0.58} color={warm ? '#fff5e7' : isLight ? '#e5f2ff' : '#d6edff'} groundColor={warm ? '#887867' : isLight ? '#768398' : '#7c8da5'} />
    <directionalLight position={[-3.2, 6, 3.5]} intensity={isLight ? 2.04 : 1.63} color={warm ? '#ffe7cc' : '#fffaf3'} castShadow
      shadow-mapSize={[1024, 1024]} shadow-radius={3} shadow-camera-left={-5.5} shadow-camera-right={5.5}
      shadow-camera-top={4.6} shadow-camera-bottom={-4.6} shadow-normalBias={0.003} shadow-bias={-0.0002} />
    <directionalLight position={[4, 2.5, -2.5]} intensity={isLight ? 1.06 : 1.21} color={warm ? '#fff4e5' : '#c3e2fa'} />
    <mesh position={[0, -0.783, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[120, 120]} /><meshStandardMaterial color={backdrop} roughness={1} />
    </mesh>
    <ModelAsset model="lab-bench" position={[0, -0.78, 0]} />
    <StorageRack />
    {zone !== null && rackLabels[zone].map(([text, x, y]) =>
      <Html key={text} position={[x, y, -1.53]} portal={labels} center style={{ pointerEvents: 'none' }}>
        <span className="shelf-tag">{text}</span>
      </Html>)}
    <MotionProvider>
      {Object.values(apparatus).filter((item) => !item.stowed).map((item) =>
        <Pickup key={(scenarioId ?? 'free') + item.id} id={item.id} slot={item.kind} target={item.position}>
          <ApparatusNode item={item} allApparatus={apparatus} section={section} labels={labels} theme={contrast} />
        </Pickup>)}
      {operating && <OperationAnimator />}
      <ReactionTimelineVfx theme={contrast} />
      <OrbitControls ref={controlsRef} makeDefault enableDamping dampingFactor={0.08}
        minDistance={section ? 0.46 : 2.6} maxDistance={35} minPolarAngle={Math.PI * 0.12} maxPolarAngle={Math.PI * 0.49} />
      <SceneCamera zone={zone} section={section} controlsRef={controlsRef} frameView={frameView} />
    </MotionProvider>
  </>;
}

export function LabCanvas({ theme = 'cool' }: { theme?: LabTheme }) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const frameView = useRef<((view: View) => void) | null>(null);
  // The label layer mounts before the WebGL tree that uses it as a portal.
  const labels = useRef<HTMLDivElement>(null!);
  const activeOperation = useLabStore((state) => state.activeOperation);
  const apparatus = useLabStore((state) => state.apparatus);
  const scenarioId = useLabStore((state) => state.reactionScenarioId);
  const fetching = useLabStore((state) => state.takingOut.length > 0);
  const [zone, setZone] = useState<number | null>(null);
  useLayoutEffect(() => { if (fetching || scenarioId) setZone(null); }, [fetching, scenarioId]);
  const guided = scenarioId !== null;
  const thermal = scenarioId === 'thermal-gas-cascade';
  const [inspect, setInspect] = useState(false);
  const section = inspect && thermal && !activeOperation && !fetching;
  const coupled = !!apparatus.tube?.fromVesselId;
  useLayoutEffect(() => {
    if (activeOperation || fetching || !thermal) setInspect(false);
  }, [activeOperation, fetching, thermal]);
  useLayoutEffect(() => {
    if (activeOperation && window.matchMedia('(max-width: 900px)').matches) {
      canvasRef.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }
  }, [activeOperation]);
  const activeLabel = activeOperation && (activeOperation.scenario?.step.label ?? operationLabels[activeOperation.kind]);
  const ids = Object.values(apparatus).filter((item) => !item.stowed).map((item) => item.id);

  return <>
    <div className="scene-toolbar">
      <div className="scene-name"><strong>实验台</strong><span>{ids.length ? ids.length + ' 件器材' : '空台'}</span></div>
      <div className="scene-views">
        {thermal && <button type="button" aria-pressed={section} disabled={!!activeOperation || fetching}
          onClick={() => setInspect(!section)}>{section ? '返回装置' : '接口剖视'}</button>}
        <button type="button" onClick={() => { setZone(null); setInspect(false); frameView.current?.('overview'); }}>全貌视角</button>
        {ids.length ? <button type="button" onClick={() => { setInspect(false); frameView.current?.('experiment'); }}>近看容器</button>
          : <button type="button" onClick={() => setZone(zone === null ? 1 : null)}>{zone === null ? '查看收纳' : '结束查看'}</button>}
      </div>
    </div>
    <div ref={canvasRef} className="lab-canvas" aria-label="可交互的 3D 化学实验台" data-apparatus={ids.join(' ')}
      data-stage={fetching ? 'retrieving' : activeOperation ? 'operating' : 'ready'}>
      {!ids.length && <div className="storage-zones" role="group" aria-label="查看器材分区">
        {zones.map((area, index) => <button type="button" key={area.label} aria-pressed={zone === index}
          onClick={() => setZone(zone === index ? null : index)}>{area.label}</button>)}
      </div>}
      <div className="lab-labels" ref={labels} aria-hidden="true" />
      {section && <div className="apparatus-tag section-route">
        <span data-vessel="beakerA">{apparatus.beakerA.label}</span>
        {coupled ? ' → ' : ' · 已断开 · '}
        <span data-vessel="flaskB">{apparatus.flaskB.label}</span>
      </div>}
      <Canvas shadows dpr={[1, 1.6]} camera={{ position: [2, 4, 8], fov: 43 }} gl={{ antialias: true }}>
        <LabWorld zone={zone} section={section} controlsRef={controlsRef} frameView={frameView} labels={labels} theme={theme} />
      </Canvas>
      {(activeLabel || fetching) && <div className="operation-overlay" role="status" aria-live="polite">
        <span className="operation-live-dot" /><strong>{fetching ? '取用器材' + (activeLabel ? ' · ' + activeLabel : '') : activeLabel + '进行中'}</strong>
      </div>}
    </div>
    <div className="scene-caption">{zone !== null ? zones[zone].detail : section ? (coupled ? '剖视 · 浅蓝色中空玻璃管穿过橡皮塞，右端伸入青绿色软管。深色中线为气体通道。' : '剖视 · 玻璃管仍穿过塞体，外端与软管已断开。') : guided ? '在步骤面板操作器材 · 拖动旋转 · 滚轮或双指缩放' : coupled ? '托架承托软管 · 如需拉开容器，请先断开导管' : ids.length ? '拖动器材摆放 · 拖动空白处旋转 · 滚轮或双指缩放' : '选择实验或执行操作即可取用器材 · 点击分区查看收纳'}</div>
  </>;
}
