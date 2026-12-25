import { Color, Vector2 } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';

export const CLEAR_SOLUTION = '#e3edf0';

export function liquidUniforms() {
  return {
    dyeFrom: { value: new Color(CLEAR_SOLUTION) },
    dyeTo: { value: new Color(CLEAR_SOLUTION) },
    dyeAdvance: { value: 0 },
    mixedHeight: { value: new Vector2(0.05, 0.5) },
    vesselRadius: { value: 0.3 },
    topRadius: { value: 0.3 },
    entryPoint: { value: new Vector2() },
    swirl: { value: 0 },
    swirlPhase: { value: 0 },
    surfaceEntry: { value: 1 },
    sedimentTint: { value: new Color('#ebece7') },
    sedimentMass: { value: 0 },
    suspendedChalk: { value: 0 },
    settledFraction: { value: 0 },
    fluidTime: { value: 0 },
    surfaceRipple: { value: 0 },
  };
}

export function applyLiquidOptics(shader: WebGLProgramParametersWithUniforms, uniforms: ReturnType<typeof liquidUniforms>) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      varying vec3 liquidLocal;
      uniform vec2 mixedHeight, entryPoint;
      uniform float topRadius, swirl, swirlPhase, surfaceRipple, fluidTime;
    `)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      liquidLocal = transformed;
      float atTop = smoothstep(0.94, 1.0, (position.y - mixedHeight.x) / max(0.002, mixedHeight.y));
      vec2 uvTop = position.xz / max(0.02, topRadius);
      float r = length(uvTop);
      float d = length(position.xz - entryPoint) / max(0.02, topRadius);
      float wave = (sin(24.0 * d - fluidTime * 16.0) + 0.42 * sin(35.0 * d - fluidTime * 11.2))
        * exp(-1.35 * d) * surfaceRipple * 0.022;
      float gutter = 0.009 * pow(min(1.0, r), 20.0);
      float whirl = -0.078 * exp(-r * r * 5.3) + r * r * 0.017 + 0.014 * dot(uvTop, vec2(cos(swirlPhase), sin(swirlPhase)));
      transformed.y += atTop * (wave + gutter + swirl * whirl) * smoothstep(0.0, 0.12, mixedHeight.y);
    `);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 liquidLocal;
      uniform vec3 dyeFrom, dyeTo, sedimentTint;
      uniform float sedimentMass;
      uniform vec2 mixedHeight, entryPoint;
      uniform float swirl, swirlPhase, topRadius;
      uniform float dyeAdvance, vesselRadius, surfaceEntry, suspendedChalk, settledFraction, fluidTime, surfaceRipple;
    `)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float depth = clamp((liquidLocal.y - mixedHeight.x) / max(0.02, mixedHeight.y), 0.0, 1.0);
      float widthAtDepth = mix(vesselRadius, topRadius, depth);
      vec2 xz = (liquidLocal.xz - entryPoint) / max(0.02, widthAtDepth);
      float spin = swirl * (3.6 * depth + 1.55 * length(xz) - swirlPhase);
      xz = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * xz;
      float spindle = depth - surfaceEntry;
      float radial = length(xz);
      float phase = fluidTime * 1.15 + spindle * 7.8;
      vec2 curl = vec2(sin(phase + xz.y * 4.1), cos(phase * 0.78 + xz.x * 7.1));
      vec2 stalk = xz * (0.88 - abs(spindle) * 0.29) + (0.09 + 0.19 * abs(spindle)) * curl;
      float reach = length(vec3(stalk * 0.79, spindle * 0.73));
      float edge = 0.03 + dyeAdvance * 1.25;
      float mottle = sin(stalk.x * 11.0 + phase) * cos(stalk.y * 8.0 - phase * 0.71) * 0.095;
      mottle += sin(18.0 * stalk.y + 3.0 * sin(8.0 * stalk.x) - phase) * 0.029;
      float strand = sin(15.0 * spindle + phase + 3.6 * stalk.x) * cos(stalk.y * 10.7 - phase * .53);
      float plumeFront = reach + mottle * .83 + .051 * strand * sin(dyeAdvance * 3.14159);
      float arrival = 1.0 - smoothstep(edge - .155, edge + .195, plumeFront);
      float dye = mix(arrival * smoothstep(0.0, 0.10, dyeAdvance), 1.0, smoothstep(0.74, 1.0, dyeAdvance));
      vec3 liquidColor = mix(dyeFrom, dyeTo, dye);

      float flocDrift = sin(phase + xz.x * 9.0 + sin(5.0 * xz.y)) * cos(phase * 0.66 - xz.y * 8.0);
      float clumps = .5 + .5 * sin(9.2*xz.x + 2.9*sin(4.2*xz.y)) * cos(7.5*xz.y - 2.2*xz.x);
      float bank = mix(.82, .13 + .63 * (1.0 - smoothstep(.03, .39, depth)), settledFraction);
      float stratum = .018 + .057 * clumps + .011 * cos(18.0*xz.y + 9.0*xz.x);
      float bed = (1.0 - smoothstep(stratum * 0.38, stratum + 0.035, depth)) * sedimentMass * settledFraction;
      float floes = 0.87 + 0.15 * sin(xz.x * 11.3 + phase) * cos(xz.y * 9.4 - phase * 0.8) + mottle;
      float trail = length(liquidLocal.xz) / topRadius;
      float surface = smoothstep(0.995, 1.0, depth);
      float rims = surface * smoothstep(0.948, 1.0, trail);
      float ledge = surface * (1.0 - smoothstep(0.003, 0.022, abs(trail - 0.959)));
      float spiral = sin(atan(xz.y, xz.x + 0.0001) * 3.0 + trail * 13.0 - 3.0 * swirlPhase);
      float glint = surface * swirl * pow(0.5 + 0.5 * spiral, 7.0) * (1.0 - smoothstep(0.76, 1.0, trail));
      float turbidity = clamp(suspendedChalk * bank * (floes + 0.19*flocDrift), 0.0, 1.0);
      float chroma = max(liquidColor.r, max(liquidColor.g, liquidColor.b)) - min(liquidColor.r, min(liquidColor.g, liquidColor.b));
      float pigment = smoothstep(0.14, 0.58, chroma);
      float ripple = surfaceRipple * exp(-radial * 1.5) * exp(-abs(depth - 1.0) * 38.0) * pow(0.5 + 0.5 * cos(18.0 * radial - fluidTime * 15.0 + mottle), 6.0);
      float milk = 1.0 - smoothstep(.09, .32, max(sedimentTint.r, max(sedimentTint.g, sedimentTint.b)) - min(sedimentTint.r, min(sedimentTint.g, sedimentTint.b)));
      float scattering = clamp(turbidity * (.77 + .15 * clumps) + bed * (.22 + .33 * clumps)
        + .36 * milk * suspendedChalk * settledFraction, 0.0, 1.0);
      vec3 water = mix(vec3(0.18, 0.38, 0.5), liquidColor, pigment);
      vec3 tint = pow(max(vec3(0.001), water), vec3(1.0 + 0.64 * (1.0 - depth) * pigment));
      vec3 cloud = sedimentTint * (0.71 + 0.2 * floes + 0.13 * flocDrift - 0.24 * bed);
      diffuseColor.rgb = mix(tint, cloud, scattering);
      diffuseColor.a = clamp(diffuseColor.a * mix(0.29, 0.90, pigment) + scattering * 0.72 + surface * 0.055, 0.0, 0.85);
    `)
    .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      // Derivatives follow the displaced surface, so specular ripples travel with each impact.
      vec3 waveNormal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
      normal = normalize(mix(normal, waveNormal, 0.78 * surface * (1.0 - rims)));
    `)
    .replace('#include <opaque_fragment>', `
      float grazing = pow(1.0 - min(1.0, abs(dot(normal, normalize(vViewPosition)))), 2.8);
      float gleam = 0.38 * ripple + 0.43 * glint + 0.36 * ledge + grazing * 0.2;
      outgoingLight = mix(0.33 * outgoingLight + 0.67 * diffuseColor.rgb, vec3(0.008,0.075,0.14), rims * 0.89);
      outgoingLight += gleam * vec3(1.6,1.8,1.9);
      diffuseColor.a = clamp(diffuseColor.a + 0.34 * rims + 0.42 * gleam + 0.17 * grazing, 0.0, 0.94);
      #include <opaque_fragment>
    `);
}
