import type { MeshPhysicalMaterial } from 'three'
import layout from '@/assets/tutor/robot.layout.json'
import type { VisorPreset } from './visorPresets'

// Draws the eyes on the face screen. The screen keeps the glossy material it
// was exported with; only its emission is replaced, so reflections stay.

export interface VisorUniforms {
  uOpen: { value: number }
  uWidth: { value: number }
  uSmile: { value: number }
  uLid: { value: number }
  uLidTilt: { value: number }
  uLook: { value: [number, number] }
  uColor: { value: [number, number, number] }
  uGlow: { value: number }
  uScanShift: { value: number }
}

const HEADER = /* glsl */ `
uniform float uOpen;
uniform float uWidth;
uniform float uSmile;
uniform float uLid;
uniform float uLidTilt;
uniform vec2 uLook;
uniform vec3 uColor;
uniform float uGlow;
uniform float uScanShift;

const vec2 EYE_CENTRE = vec2(${layout.eyeU.toFixed(5)}, ${layout.eyeV.toFixed(5)});
const vec2 EYE_RADIUS = vec2(${layout.eyeRadiusU.toFixed(5)}, ${layout.eyeRadiusV.toFixed(5)});
const float SCAN_LINES = 85.0;

float visorEye(vec2 uv, float side) {
  vec2 centre = vec2(0.5 + side * EYE_CENTRE.x, EYE_CENTRE.y) + uLook;
  vec2 d = (uv - centre) / (EYE_RADIUS * vec2(uWidth, max(uOpen, 0.04)));
  float r = pow(pow(abs(d.x), 2.4) + pow(abs(d.y), 2.4), 1.0 / 2.4);
  float core = smoothstep(1.0, 0.92, r);
  float halo = 0.22 * exp(-max(r - 1.0, 0.0) * 6.0) * step(1.0, r) * step(0.2, uOpen);
  // A second oval, pushed up from below, carves the eye into a smiling arc.
  float carve = length(vec2(d.x * 0.8, d.y + mix(4.0, 0.9, uSmile)));
  float mask = smoothstep(1.0, 1.08, carve);
  // The upper lid is a straight edge that can slope toward the outer corner.
  float lidEdge = 1.0 - 2.0 * uLid - side * uLidTilt * d.x;
  mask *= 1.0 - smoothstep(lidEdge - 0.06, lidEdge + 0.06, d.y) * step(0.001, uLid);
  return (core + halo) * mask;
}

vec3 visorEmission(vec2 gltfUv) {
  // glTF counts v from the top; the layout numbers count it from the bottom.
  vec2 uv = vec2(gltfUv.x, 1.0 - gltfUv.y);
  float eyes = max(visorEye(uv, -1.0), visorEye(uv, 1.0));
  float scan = mix(1.0, 0.55, step(0.5, fract(uv.y * SCAN_LINES + uScanShift)));
  return uColor * eyes * scan * uGlow;
}
`

export function createVisorUniforms(preset: VisorPreset): VisorUniforms {
  return {
    uOpen: { value: preset.open },
    uWidth: { value: preset.width },
    uSmile: { value: preset.smile },
    uLid: { value: preset.lid },
    uLidTilt: { value: preset.lidTilt },
    uLook: { value: [preset.lookX, preset.lookY] },
    uColor: { value: [...preset.color] },
    uGlow: { value: preset.glow },
    uScanShift: { value: 0 },
  }
}

/** Copies a preset into the uniforms; `openScale` is the blink (0 shut, 1 open). */
export function applyPreset(uniforms: VisorUniforms, preset: VisorPreset, openScale: number, glowScale: number): void {
  uniforms.uOpen.value = preset.open * openScale
  uniforms.uWidth.value = preset.width
  uniforms.uSmile.value = preset.smile
  uniforms.uLid.value = preset.lid
  uniforms.uLidTilt.value = preset.lidTilt
  uniforms.uLook.value = [preset.lookX, preset.lookY]
  uniforms.uColor.value = [...preset.color]
  uniforms.uGlow.value = preset.glow * glowScale
}

/** Replaces the screen material's emission with the shader-drawn eyes. */
export function installVisor(material: MeshPhysicalMaterial, uniforms: VisorUniforms): void {
  material.emissiveMap = null
  material.emissive.setRGB(1, 1, 1)
  material.emissiveIntensity = 1
  // Bright room reflections on the glass read as a second pair of eyes.
  material.envMapIntensity = 0.3
  material.defines = { ...material.defines, USE_UV: '' }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEADER}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = visorEmission(vUv);')
  }
  material.customProgramCacheKey = () => 'tutor-visor'
  material.needsUpdate = true
}
