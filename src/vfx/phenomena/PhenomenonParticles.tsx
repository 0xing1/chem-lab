import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useMotion, useReactionPlayback } from '../../scene/MotionProvider';
import { smoothProgress } from './phenomenonProgress';

const vertexShader = `
  varying vec2 flameUv;
  varying float layer;
  void main() {
    flameUv = uv;
    layer = float(gl_InstanceID);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  varying vec2 flameUv;
  varying float layer;
  uniform float flicker, power;
  void main() {
    float h = flameUv.y;
    float sway = sin(flicker * 5.7 + h * 3.4) * 0.105 + sin(flicker * 9.7 - h * 5.4) * 0.077;
    float x = abs(flameUv.x * 2.0 - 1.0 - h * h * sway);
    float shape = 0.62 * pow(max(0.0, sin(3.14159 * pow(h, 0.72))), 0.65) * (1.0 - 0.57 * h);
    float core = 1.0 - smoothstep(shape * 0.48, shape + 0.10, x);
    float edge = smoothstep(0.0, 0.075, h) * (1.0 - smoothstep(0.82, 1.0, h));
    float cone = 1.0 - smoothstep(.0, .25, abs(x - shape * .63));
    float alpha = core * edge * power * (.73 + .27 * cone);
    vec3 blue = mix(vec3(0.02, 0.18, 0.98), vec3(0.32, 0.91, 1.0), h);
    vec3 amber = mix(vec3(1.0, 0.48, 0.04), vec3(1.0, 0.89, 0.32), h);
    vec3 tint = layer < 0.5 ? mix(blue, amber, smoothstep(.20, .67, h)) : blue;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(tint, alpha * (layer < 0.5 ? 0.82 : 0.95));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function WickFlame({ position, lit, thermal }: { position: [number, number, number]; lit: boolean; thermal: boolean }) {
  const motion = useMotion();
  const playback = useReactionPlayback();
  const flame = useRef<THREE.InstancedMesh>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const transform = useMemo(() => new THREE.Object3D(), []);
  const uniforms = useMemo(() => ({ flicker: { value: 0 }, power: { value: 0 } }), []);
  const heatRun = motion?.action === 'heat' || motion?.action === 'ignite';
  const flowing = thermal && playback.events?.some((e) => e.kind === 'gas-flow');
  useFrame(({ camera, clock }) => {
    if (!flame.current || !light.current || !material.current) return;
    const time = clock.elapsedTime;
    const power = lit ? 1 : heatRun ? motion.fire : flowing ? 1 - smoothProgress(playback.elapsed(), 2360, 3320) : 0;
    material.current.uniforms.power.value = power;
    material.current.uniforms.flicker.value = time;
    const flutter = 0.985 + .026 * Math.sin(time * 14) + .019 * Math.cos(time * 7.6) + .014 * Math.sin(time * 21.7);
    light.current.intensity = power * flutter * 0.34;
    flame.current.visible = power > 0.005;
    if (!flame.current.visible) return;
    for (let i = 0; i < 2; i++) {
      const h = (i ? .121 : thermal ? .279 : .253) * flutter * power;
      transform.quaternion.copy(camera.quaternion);
      transform.position.set(0, h * .484 - .002, 0);
      transform.scale.set((i ? 0.105 : 0.194) * power, h, 1);
      transform.updateMatrix();
      flame.current.setMatrixAt(i, transform.matrix);
    }
    flame.current.instanceMatrix.needsUpdate = true;
  });
  return <group position={position}>
    <instancedMesh ref={flame} args={[undefined, undefined, 2]} frustumCulled={false} visible={false} renderOrder={4} raycast={() => null}>
      <planeGeometry args={[1, 1]} />
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} transparent depthWrite={false} />
    </instancedMesh>
    <pointLight ref={light} position={[0, 0.135, 0]} color="#ffbc68" intensity={0} distance={0.64} />
  </group>;
}
