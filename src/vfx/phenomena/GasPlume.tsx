import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { smoothProgress } from './phenomenonProgress';

const PUFF_COUNT = 96;
const fractional = (value: number) => value % 1;

const vertexShader = `
  attribute float puffAlpha;
  attribute float puffSeed;
  varying vec2 cloudUv;
  varying float cloudAlpha;
  varying float cloudSeed;

  void main() {
    cloudUv = uv;
    cloudAlpha = puffAlpha;
    cloudSeed = puffSeed;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform vec3 gasColor;
  uniform float driftTime;
  varying vec2 cloudUv;
  varying float cloudAlpha;
  varying float cloudSeed;

  float randomValue(vec2 corner) {
    return fract(sin(dot(corner, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 cell = floor(p), uv = fract(p);
    vec2 s = uv * uv * (3.0 - 2.0 * uv);
    return mix(mix(randomValue(cell), randomValue(cell + vec2(1.0, 0.0)), s.x),
      mix(randomValue(cell + vec2(0.0, 1.0)), randomValue(cell + vec2(1.0)), s.x), s.y);
  }

  void main() {
    if (cloudAlpha < 0.008) discard;
    vec2 p = cloudUv * 2.0 - 1.0;
    float angle = cloudSeed * 6.283 + driftTime * (cloudSeed - 0.5) * 0.84;
    float s = sin(angle), c = cos(angle);
    vec2 q = mat2(c, s, -s, c) * p;
    vec2 eddies = q * 2.05 + vec2(cloudSeed * 21.0, -driftTime * 0.52);
    vec2 fold = vec2(noise(eddies*1.08 + driftTime*0.29), noise(eddies.yx - driftTime*0.22));
    eddies += 1.07 * fold;
    eddies += 0.49 * vec2(noise(eddies + driftTime), noise(eddies.yx - driftTime * 0.5));
    float density = noise(eddies) * 0.53 + noise(eddies * 2.12 + q.yx) * 0.31 + noise(eddies * 4.37) * 0.16;
    float envelope = pow(max(0.0, 1.0 - dot(p, p)), 1.35);
    float alpha = envelope * smoothstep(0.23, 0.76, density) * cloudAlpha;
    if (alpha < 0.004) discard;
    vec3 tint = gasColor * mix(vec3(0.47, 0.30, 0.21), vec3(1.05, 1.02, 0.91), density);
    gl_FragColor = vec4(tint, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function GasPlume({ mouth, surface, elapsedMs, duration, intensity, color, narrow }: {
  mouth: number; surface: () => number; elapsedMs: () => number; duration: number;
  intensity: number; color: THREE.Color; narrow: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const opacity = useMemo(() => new THREE.InstancedBufferAttribute(new Float32Array(PUFF_COUNT), 1).setUsage(THREE.DynamicDrawUsage), []);
  const variants = useMemo(() => new THREE.InstancedBufferAttribute(Float32Array.from({ length: PUFF_COUNT }, (_, i) => fractional(i * 0.61803 + 0.37)), 1), []);
  const transform = useMemo(() => new THREE.Object3D(), []);
  const uniforms = useMemo(() => ({ gasColor: { value: color }, driftTime: { value: 0 } }), [color]);

  useFrame(({ camera }) => {
    if (!mesh.current || !material.current) return;
    const elapsed = elapsedMs() / 1000;
    const length = duration / 1000;
    mesh.current.visible = elapsed >= 0 && elapsed < length;
    if (!mesh.current.visible) return;
    material.current.uniforms.driftTime.value = elapsed;
    const level = surface();
    const headspace = Math.max(0, mouth - level);
    for (let i = 0; i < PUFF_COUNT; i++) {
      const seed = variants.getX(i);
      const birth = i / PUFF_COUNT * length * 0.57;
      const lifetime = Math.min(length - birth, length * (0.51 + 0.31 * seed));
      const age = (elapsed - birth) / lifetime;
      const active = age > 0 && age < 1;
      const fade = active ? smoothProgress(age, 0, 0.13) * (1 - smoothProgress(age, 0.43, 1)) : 0;
      const exit = .62 + .19 * seed;
      const outside = Math.max(0, (age - exit) / (1 - exit));
      const inside = Math.min(1, Math.max(0, age / exit));
      const spread = (narrow ? .011 : .112) * (.45 + seed) + .32 * outside;
      const curl = seed * 23 + 3.8 * age + Math.sin(2.7 * elapsed);
      const y = level + inside * headspace + outside * (.31 + seed * .26);
      transform.position.set(Math.sin(curl) * spread + (.14 + .28 * seed) * outside ** 2, y, Math.cos(curl) * spread * 0.72);
      transform.quaternion.copy(camera.quaternion);
      const size = active ? (narrow ? 0.12 : 0.35) * (0.64 + 0.36 * inside) + outside * (.49 + .28 * seed) : 0;
      transform.scale.set(size * (1.02 + 0.28 * seed), Math.min(size, Math.max(0, (y - level) * 1.9)), size);
      transform.updateMatrix();
      mesh.current.setMatrixAt(i, transform.matrix);
      opacity.setX(i, fade * (.146 + .079 * seed) * (.46 + .54 * intensity) / (1 + 1.45 * outside));
    }
    opacity.needsUpdate = true;
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[undefined, undefined, PUFF_COUNT]} visible={false} frustumCulled={false} renderOrder={4} raycast={() => null}>
    <planeGeometry args={[1, 1]}>
      <primitive attach="attributes-puffAlpha" object={opacity} />
      <primitive attach="attributes-puffSeed" object={variants} />
    </planeGeometry>
    <shaderMaterial ref={material} vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} transparent depthWrite={false} />
  </instancedMesh>;
}
