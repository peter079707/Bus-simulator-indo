import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Linear-space Cinematic Color Grading shader applied BEFORE OutputPass
 * (OutputPass performs ACESFilmic tone mapping + linear -> sRGB conversion once).
 */
const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.0 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.1 },
    uShadowTint: { value: new THREE.Vector3(0.97, 0.99, 1.04) },
    uHighlightTint: { value: new THREE.Vector3(1.04, 1.01, 0.96) },
    uVignette: { value: 0.24 },
    uWarmth: { value: 0.02 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uVignette;
    uniform float uWarmth;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(vec3(0.0), texel.rgb) * uExposure;

      // Subtle temperature shift in linear space
      col.r *= (1.0 + uWarmth * 0.65);
      col.b *= (1.0 - uWarmth * 0.65);

      // Compute luminance for split-toning & saturation
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = clamp(1.0 - smoothstep(0.04, 0.55, lum), 0.0, 1.0);
      float highMask = smoothstep(0.32, 1.15, lum);

      col *= mix(vec3(1.0), uShadowTint, shadowMask * 0.85);
      col *= mix(vec3(1.0), uHighlightTint, highMask * 0.85);

      // Soft mid-tone S-curve contrast without clipping HDR highlights
      vec3 pivoted = col / (col + 1.0);
      vec3 gradedPivot = clamp((pivoted - 0.5) * uContrast + 0.5, 0.0, 0.996);
      // Invert Reinhard curve to stay in HDR linear space before OutputPass
      col = mix(col, gradedPivot / (1.0 - gradedPivot), 0.42);

      // Natural vibrance/saturation boost
      float l2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l2), col, uSaturation);

      // Gentle optical vignette
      vec2 centered = vUv - 0.5;
      float dist = dot(centered, centered);
      float vig = 1.0 - smoothstep(0.18, 0.78, dist) * uVignette;
      col *= vig;

      gl_FragColor = vec4(max(vec3(0.0), col), texel.a);
    }
  `,
};

export interface PostFxUpdateParams {
  dt: number;
  nightFactor: number;
  twilight: number;
  overcast: number;
  isFog: boolean;
  isStorm: boolean;
  lightningFlash: number;
}

export interface PostProcessingPipeline {
  render: () => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  update: (params: PostFxUpdateParams) => void;
  dispose: () => void;
}

const _shadowTarget = new THREE.Vector3();
const _highlightTarget = new THREE.Vector3();

/**
 * Sets up EffectComposer with selective HDR emissive UnrealBloomPass,
 * dynamic time/weather linear Color Grading pass, and ACES OutputPass.
 */
export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
): PostProcessingPipeline {
  const w = Math.max(1, width);
  const h = Math.max(1, height);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Half-resolution bloom keeps FPS silky smooth on desktop & mobile GPUs
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5))),
    0.22,
    0.48,
    0.96,
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(ColorGradingShader);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    render() {
      composer.render();
    },
    resize(nextW: number, nextH: number, pixelRatio: number) {
      const rw = Math.max(1, nextW);
      const rh = Math.max(1, nextH);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(rw, rh);
      bloomPass.resolution.set(Math.max(1, Math.floor(rw * 0.5)), Math.max(1, Math.floor(rh * 0.5)));
    },
    update({ dt, nightFactor, twilight, overcast, isFog, isStorm, lightningFlash }: PostFxUpdateParams) {
      // Selective HDR bloom: subtle glint during sunny day, rich glowing lamps/headlights at dusk & night!
      const targetBloomStrength =
        0.16 +
        twilight * 0.24 +
        nightFactor * 0.34 +
        (isFog ? 0.1 : 0) +
        (isStorm ? 0.08 : 0) +
        lightningFlash * 0.35;
      const targetBloomThreshold = Math.max(0.72, 1.06 - nightFactor * 0.24 - twilight * 0.14 - (isFog ? 0.08 : 0));
      const targetBloomRadius = 0.42 + nightFactor * 0.24 + (isFog ? 0.18 : 0);

      bloomPass.strength = THREE.MathUtils.damp(bloomPass.strength, targetBloomStrength, 4.0, dt);
      bloomPass.threshold = THREE.MathUtils.damp(bloomPass.threshold, targetBloomThreshold, 4.0, dt);
      bloomPass.radius = THREE.MathUtils.damp(bloomPass.radius, targetBloomRadius, 4.0, dt);

      // Dynamic split-tone Color Grading matching Riau time of day & weather
      const u = gradePass.uniforms;
      const targetContrast = 1.05 + twilight * 0.09 + nightFactor * 0.1 + (isStorm ? 0.08 : 0);
      const targetSat = 1.12 + twilight * 0.12 - overcast * 0.22 - (isFog ? 0.16 : 0) - nightFactor * 0.08;
      const targetVig = 0.19 + twilight * 0.09 + nightFactor * 0.18 + (isStorm ? 0.08 : 0);
      const targetWarmth = 0.03 + twilight * 0.14 - overcast * 0.09 - nightFactor * 0.08;
      const targetExp = 1.02 + lightningFlash * 0.32 + (isStorm ? -0.05 : 0);

      // Shadows: cool teal/indigo at dusk & night; subtle sky-blue during day
      _shadowTarget.set(
        0.96 - nightFactor * 0.09 - overcast * 0.04,
        0.98 - nightFactor * 0.03,
        1.05 + nightFactor * 0.16 + twilight * 0.05 + overcast * 0.06,
      );
      // Highlights: warm golden sunlight & sodium lamps
      _highlightTarget.set(
        1.03 + twilight * 0.12 + nightFactor * 0.06 - overcast * 0.06,
        1.01 + twilight * 0.02 - overcast * 0.02,
        0.95 - twilight * 0.14 - nightFactor * 0.06 + overcast * 0.05,
      );

      u.uContrast.value = THREE.MathUtils.damp(u.uContrast.value, targetContrast, 3.5, dt);
      u.uSaturation.value = THREE.MathUtils.damp(u.uSaturation.value, targetSat, 3.5, dt);
      u.uVignette.value = THREE.MathUtils.damp(u.uVignette.value, targetVig, 3.5, dt);
      u.uWarmth.value = THREE.MathUtils.damp(u.uWarmth.value, targetWarmth, 3.5, dt);
      u.uExposure.value = THREE.MathUtils.damp(u.uExposure.value, targetExp, 6.0, dt);
      u.uShadowTint.value.lerp(_shadowTarget, 1 - Math.exp(-3.5 * dt));
      u.uHighlightTint.value.lerp(_highlightTarget, 1 - Math.exp(-3.5 * dt));
    },
    dispose() {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}
