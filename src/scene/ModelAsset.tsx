import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useState } from 'react';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { getApparatusModel, type ApparatusModelId } from '../assets/modelRegistry';
import basisTranscoderJsUrl from '../assets/models/basis/basis_transcoder.js?url';
import basisTranscoderWasmUrl from '../assets/models/basis/basis_transcoder.wasm?url';

interface ModelAssetProps {
  model: ApparatusModelId;
  glass?: boolean;
  section?: boolean;
  coupled?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  visible?: boolean;
  hiddenParts?: string[];
}

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; object: THREE.Object3D }
  | { status: 'error'; message: string };

function asPhysicalGlass(material: THREE.Material, axis: THREE.Vector4) {
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#d7f2ff', normalMap: (material as THREE.MeshStandardMaterial).normalMap ?? null,
    roughness: 0.075, ior: 1.47, transmission: 0.68, thickness: 0.035,
    attenuationColor: new THREE.Color('#97dce8'), attenuationDistance: 0.63,
    clearcoat: 0.64, clearcoatRoughness: 0.09, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  glass.name = (material.name || 'glass') + ':borosilicate';
  glass.onBeforeCompile = (shader) => {
    // The GLBs have different up axes. Bake the normalized local height before the tool can tilt.
    shader.uniforms.vesselAxis = { value: axis };
    shader.vertexShader = 'uniform vec4 vesselAxis; varying float glassLevel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n glassLevel = dot(vesselAxis, vec4(position, 1.0));');
    shader.fragmentShader = 'varying float glassLevel;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 incident = normalize(vViewPosition);
      float cosine = abs(dot(normal, incident));
      float edge = pow(1.0 - min(cosine, 1.0), 1.8);
      float aa = clamp(fwidth(glassLevel), 0.002, 0.015);
      float lip = smoothstep(0.986-aa, 0.997, glassLevel);
      float foot = 1.0 - smoothstep(0.015, 0.054+aa, glassLevel);
      float bead = 1.0 - smoothstep(0.002, 0.004+aa, abs(glassLevel-0.982));
      float inset = 1.0 - smoothstep(0.002, 0.006+aa, abs(glassLevel-0.043));
      vec3 reflection = reflect(-incident, normal);
      float sweep = reflection.x + 0.045 * reflection.y;
      float panel = exp(-pow(abs(sweep + 0.86) * 15.0, 2.0)) * smoothstep(0.0, 0.24, reflection.z)
                  + 0.74 * exp(-pow(abs(sweep - 0.68) * 37.0, 2.0)) * smoothstep(-0.25, 0.5, reflection.z);
      float bright = clamp(panel * (0.42 + 0.43 * glassLevel) + 0.61*bead + 0.56*inset, 0.0, 1.0);
      float border = clamp(1.28*edge + lip*0.96 + 0.68*foot, 0.0, 1.0);
      outgoingLight = mix(outgoingLight, vec3(0.018, 0.085, 0.145), border*0.98);
      outgoingLight = mix(outgoingLight, vec3(2.3, 2.8, 3.1), bright*0.82);
      diffuseColor.a = clamp(0.042 + (1.0 - opacity) + border*0.64 + bright*0.38, 0.0, 0.83) * (gl_FrontFacing ? 1.0 : 0.52);
      #include <opaque_fragment>
    `);
  };
  return glass;
}

function isStorageGlassPart(name: string) {
  return /^RackTube_\d+$/.test(name)
    || /^Beaker_\d+ml$/.test(name)
    || /^(?:HCl|HNO3)_(?:Dilute|Concentrated)_GlassBody$/.test(name)
    || name === 'Phenolphthalein_Stock_Body';
}

function normalizeModel(object: THREE.Object3D, targetHeight: number, glass: boolean, model: ApparatusModelId) {
  const initialBounds = new THREE.Box3().setFromObject(object);
  const initialSize = initialBounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(initialSize.y) || initialSize.y <= 0) {
    throw new Error(`模型包围盒高度无效: ${initialSize.y}`);
  }
  object.scale.multiplyScalar(targetHeight / initialSize.y);
  const scaledBounds = new THREE.Box3().setFromObject(object);
  const center = scaledBounds.getCenter(new THREE.Vector3());
  // The body axis is authored at the origin. The asymmetric spout shifts only the bounding box.
  if (model === 'beaker' || model === 'test-tube' || model === 'erlenmeyer-flask') {
    center.x = 0;
    center.z = 0;
  }
  // The bowl and the jar are authored about their working axes. Ignore the
  // asymmetric handle, engraving and label when computing tool-tip locations.
  if (model === 'spoon') center.x = .328;
  if (model === 'dose-jar') center.z = 0;
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= scaledBounds.min.y;

  object.updateMatrixWorld(true);
  object.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return;
    const mesh = child as THREE.Mesh;
    const storageGlass = model === 'storage-station' && isStorageGlassPart(mesh.name);
    const physicalGlass = glass || storageGlass;
    mesh.castShadow = !physicalGlass && model !== 'storage-station' && !mesh.name.includes('LabBench');
    mesh.receiveShadow = !physicalGlass && model !== 'storage-station';
    if (!glass && mesh.material instanceof THREE.MeshStandardMaterial && mesh.material.name.startsWith('Studio')) {
      const material = mesh.material;
      if (material.transparent) {
        material.depthWrite = false;
        material.side = THREE.DoubleSide;
        if (material.name.startsWith('StudioGlass')) { material.color.set('#9cc4d3'); material.opacity = .32; }
        if (material.name.startsWith('StudioSpirit')) { material.color.set('#98c0cb'); material.opacity = .36; }
        mesh.renderOrder = material.name.startsWith('StudioGlass') ? 2 : 1;
        mesh.castShadow = false;
      }
      return;
    }
    if (!physicalGlass) {
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        const finish = mesh.material;
        const name = finish.name.replace(/_/g, ' ');
        if ((name.startsWith('Bench Graphite Composite') || name.startsWith('Bench blue graphite solid surface'))) {
          finish.color.set('#4a5f6b');
          finish.roughness = .58;
          finish.metalness = .07;
        }
        if ((name.startsWith('Bench Deep Teal Panels') || name.startsWith('Bench mineral teal enamel'))) finish.color.set('#214756');
        if (name.startsWith('Bench Safety Accent')) finish.color.set('#7c9fbc');
        if (finish.name === 'Teal stripe') { finish.polygonOffset = true; finish.polygonOffsetFactor = -1; finish.polygonOffsetUnits = -2; }
      }
      return;
    }
    if (storageGlass) {
      // The station combines vessels of different heights in a single model.
      const box = new THREE.Box3().setFromObject(mesh);
      const m = mesh.matrixWorld.elements;
      const axis = new THREE.Vector4(m[1], m[5], m[9], m[13] - box.min.y).multiplyScalar(1 / (box.max.y - box.min.y));
      const replace = (material: THREE.Material) => {
        const finish = asPhysicalGlass(material, axis);
        if (mesh.name.startsWith('HNO3') || mesh.name.startsWith('Phenolphthalein')) {
          finish.color.set('#99501b');
          finish.attenuationColor.set('#bc7529');
          finish.attenuationDistance = 0.05;
          finish.transmission = 0.42;
          finish.opacity = 0.85;
        }
        return finish;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(replace) : replace(mesh.material);
      mesh.renderOrder = 2;
      return;
    }
    const m = mesh.matrixWorld.elements;
    const axis = new THREE.Vector4(m[1], m[5], m[9], m[13]).multiplyScalar(1 / targetHeight);
    const toGlass = (material: THREE.Material) => material.name.startsWith('FiredGraduation')
      ? material : asPhysicalGlass(material, axis);
    // Single-material glTF primitives have no groups for a material array to render.
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(toGlass) : toGlass(mesh.material);
    mesh.renderOrder = 2;
  });
}

function selectRenderable(scene: THREE.Object3D, nodeName?: string) {
  const source = nodeName ? scene.getObjectByName(nodeName) : scene;
  if (!source) throw new Error(`GLB 中找不到节点 ${nodeName}`);
  return source.clone(true);
}

const scenesByRenderer = new WeakMap<THREE.WebGLRenderer, Map<string, Promise<THREE.Object3D>>>();
const prototypesByScene = new WeakMap<THREE.Object3D, Map<string, THREE.Object3D>>();

function cachedScene(url: string, renderer: THREE.WebGLRenderer) {
  let cache = scenesByRenderer.get(renderer);
  if (!cache) {
    cache = new Map();
    scenesByRenderer.set(renderer, cache);
  }
  const hit = cache.get(url);
  if (hit) return hit;

  const manager = new THREE.LoadingManager();
  manager.setURLModifier((path) => {
    if (path.endsWith('basis_transcoder.js')) return basisTranscoderJsUrl;
    if (path.endsWith('basis_transcoder.wasm')) return basisTranscoderWasmUrl;
    return path;
  });
  const draco = new DRACOLoader(manager).setDecoderPath('draco/');
  const ktx2 = new KTX2Loader(manager).setTranscoderPath('basis/').detectSupport(renderer);
  const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
  const request = loader.loadAsync(url).then(({ scene }) => scene).catch((error: unknown) => {
    cache.delete(url);
    throw error;
  }).finally(() => {
    draco.dispose();
    ktx2.dispose();
  });
  cache.set(url, request);
  return request;
}

async function instantiateModel(model: ApparatusModelId, glass: boolean, renderer: THREE.WebGLRenderer) {
  const definition = getApparatusModel(model);
  const scene = await cachedScene(definition.bundledUrl, renderer);
  let prototypes = prototypesByScene.get(scene);
  if (!prototypes) {
    prototypes = new Map();
    prototypesByScene.set(scene, prototypes);
  }
  const key = model + (glass ? '-glass' : '');
  let prototype = prototypes.get(key);
  if (!prototype) {
    prototype = selectRenderable(scene, definition.nodeName);
    // The hollow bore runs along glTF Z from the stopper plug into the outlet.
    // Rotate before measuring so the plug seats at the vessel mouth and the
    // glass end remains exposed for the gas tube connection.
    if (model === 'rubber-stopper') prototype.rotation.x = -Math.PI / 2;
    // Turn the scale away from the dip tube in the receiver view.
    if (model === 'erlenmeyer-flask') prototype.rotation.y = -0.65;
    normalizeModel(prototype, definition.targetHeight, glass, model);
    prototypes.set(key, prototype);
  }
  // Instances have independent transforms and share the immutable geometry and materials.
  return prototype.clone(true);
}

export function ModelAsset({ model, hiddenParts, glass = false, section = false, coupled = true, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, visible = true }: ModelAssetProps) {
  const gl = useThree((store) => store.gl);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    instantiateModel(model, glass, gl).then((object) => {
      if (!cancelled) setState({ status: 'ready', object });
    }, (error: unknown) => {
      if (cancelled) return;
      const definition = getApparatusModel(model);
      const cause = error instanceof Error ? error.message : String(error);
      const message = '[' + model + '] ' + (definition.publicPath || definition.fileName) + ' · ' + cause;
      console.error('模型加载失败', message, error);
      setState({ status: 'error', message });
    });
    return () => { cancelled = true; };
  }, [glass, gl, model]);
  useLayoutEffect(() => {
    if (model !== 'rubber-stopper' || state.status !== 'ready') return;
    const full = state.object.getObjectByName('Assembled');
    const cut = state.object.getObjectByName('Cutaway');
    if (!full || !cut) throw new Error('rubber-stopper.glb 缺少装配或剖视节点');
    full.visible = !section;
    cut.visible = section;
    state.object.traverse((node) => {
      if (node.name.startsWith('Overlapping_Silicone_Socket')) node.visible = coupled;
    });
  }, [state, model, section, coupled]);

  useLayoutEffect(() => {
    if (state.status !== 'ready' || !hiddenParts?.length) return;
    const parts = hiddenParts.map((name) => state.object.getObjectByName(name));
    for (const part of parts) if (part) part.visible = false;
    return () => { for (const part of parts) if (part) part.visible = true; };
  }, [state, hiddenParts]);

  if (state.status === 'error') {
    return <group name="pending-model"><Html center position={position}>
      <div className="model-load-error" role="alert">模型加载失败<br /><small>{state.message}</small></div>
    </Html></group>;
  }
  if (state.status !== 'ready') return <group name="pending-model" />;
  // Keep normalization on the asset. JSX transforms belong to its parent.
  return <group position={position} rotation={rotation} scale={scale} visible={visible}>
    <primitive object={state.object} />
  </group>;
}
