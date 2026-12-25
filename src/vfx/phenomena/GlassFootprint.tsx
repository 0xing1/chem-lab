import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh } from 'three';

// Only a light pattern on the bench. Hide it when the glass is lifted onto a heat stand.
export function GlassFootprint({ radius, onTable }: { radius: number; onTable: boolean }) {
  const patch = useRef<Mesh>(null);
  useFrame(() => {
    const mesh = patch.current;
    if (mesh?.parent) mesh.visible = onTable && mesh.parent.position.y < 0.052;
  });
  return <mesh ref={patch} position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
    <planeGeometry args={[radius * 3.7, radius * 3.7]} />
    <shaderMaterial transparent depthWrite={false} vertexShader={`
      varying vec2 p;
      void main() {
        p = (uv - 0.5) * 3.7;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `} fragmentShader={`
      varying vec2 p;
      void main() {
        float r = length(p);
        float body = 1.0 - smoothstep(0.54, 1.57, length(p - vec2(-0.09,0.15)));
        float ring = exp(-pow(11.0 * abs(r-1.01), 2.0));
        float arc = exp(-pow(17.0 * abs(r-1.11), 2.0)) * smoothstep(0.1, 1.05, p.y - 0.35*p.x);
        gl_FragColor = vec4(mix(vec3(0.004,0.011,0.03), vec3(0.65,0.96,1.0), arc),
          0.28*body + 0.18*ring + 0.23*arc);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `} />
  </mesh>;
}
