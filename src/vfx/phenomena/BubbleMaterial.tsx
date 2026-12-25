import { useMemo } from 'react';
import { Color } from 'three';

const vertexShader = `
  varying vec3 bubbleNormal;
  varying vec3 bubbleView;
  void main() {
    vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    bubbleNormal = normalize(normalMatrix * normal);
    bubbleView = -p.xyz;
    gl_Position = projectionMatrix * p;
  }
`;

const fragmentShader = `
  uniform vec3 bubbleColor;
  varying vec3 bubbleNormal;
  varying vec3 bubbleView;
  void main() {
    vec3 n = normalize(bubbleNormal);
    float rim = pow(1.0 - max(0.0, dot(n, normalize(bubbleView))), 1.95);
    float sparkle = pow(max(0.0, dot(n, normalize(vec3(-0.43, 0.63, 0.65)))), 19.0);
    float alpha = 0.05 + rim * 0.70 + sparkle * 0.62;
    gl_FragColor = vec4(mix(bubbleColor, vec3(1.0), sparkle * 0.9), min(0.93, alpha));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function BubbleMaterial({ color }: { color: string }) {
  const uniforms = useMemo(() => ({ bubbleColor: { value: new Color(color) } }), [color]);
  return <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} transparent depthWrite={false} />;
}
