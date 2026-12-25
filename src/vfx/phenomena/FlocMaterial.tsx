import { useMemo } from 'react';
import { Color } from 'three';

// A cluster of partly transparent, irregular lobes reads as hydrated flocs even at close range.
const vertexShader = `
  varying vec2 local;
  varying float seed;
  void main() {
    seed = fract(float(gl_InstanceID) * 0.61803399);
    float a = seed * 6.283185;
    local = mat2(cos(a), -sin(a), sin(a), cos(a)) * (uv - 0.5) * 2.0;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  varying vec2 local;
  varying float seed;
  uniform vec3 tint;
  void main() {
    vec2 q = local;
    float fiber = sin(9.0 * q.y + seed * 50.0) * cos(7.0 * q.x - seed * 31.0);
    float grain = sin(23.0*q.x + 2.0*fiber) * cos(18.0*q.y + 5.0*q.x);
    float m = 1.0 - smoothstep(0.15, 0.91, length(q) + 0.18*fiber + 0.085*grain);
    if (m < 0.02) discard;
    float light = 0.83 + 0.31*q.y + 0.19*seed + 0.09*grain;
    gl_FragColor = vec4(tint * light, m * (0.32 + 0.31 * seed));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function FlocMaterial({ color }: { color: string }) {
  const uniforms = useMemo(() => ({ tint: { value: new Color(color) } }), [color]);
  return <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} transparent depthWrite={false} />;
}
