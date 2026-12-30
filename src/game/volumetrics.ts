import * as THREE from 'three';

/**
 * Open-ended tapered cone extending along +Z starting at the origin (projector lens).
 */
export function createHeadlightBeamGeometry(length = 28, endRadius = 4.6, startRadius = 0.22): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(endRadius, startRadius, length, 24, 1, true);
  // Move base (startRadius) to y=0, tip (endRadius) to y=+length
  geo.translate(0, length * 0.5, 0);
  // Rotate so beam points forward along +Z
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Soft Fresnel-faded additive volumetric headlight beam shader (zero hard cone edges).
 */
export function createHeadlightBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#fff2c6') },
      uIntensity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        // vUv.y = 0 at lens, 1 at far end
        float axial = pow(max(0.0, 1.0 - vUv.y), 1.9);
        float lensSoft = smoothstep(0.0, 0.08, vUv.y);
        vec3 viewDir = normalize(vViewPos);
        // Fade silhouette edges so cone looks volumetric rather than geometric
        float ndotv = abs(dot(normalize(vNormalView), viewDir));
        float edgeFade = pow(ndotv, 1.85);
        // Subtle atmospheric haze shimmer
        float haze = 0.92 + 0.08 * sin(vUv.y * 18.0 - uTime * 2.2 + vUv.x * 6.2831);
        float alpha = axial * lensSoft * edgeFade * haze * uIntensity;
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(uColor * alpha * 1.4, alpha);
      }
    `,
  });
}

/**
 * Downward volumetric light cone shader for instanced streetlamps.
 */
export function createStreetLampConeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#ffcf78') },
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        // vUv.y = 1 at lamp bulb top, 0 at ground
        float vertical = pow(vUv.y, 1.6) * smoothstep(0.0, 0.22, vUv.y);
        vec3 viewDir = normalize(vViewPos);
        float ndotv = abs(dot(normalize(vNormalView), viewDir));
        float edge = pow(ndotv, 1.65);
        float alpha = vertical * edge * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor * alpha * 1.35, alpha);
      }
    `,
  });
}

export interface SunShaftRig {
  group: THREE.Group;
  material: THREE.ShaderMaterial;
  dispose: () => void;
}

/**
 * Atmospheric golden-hour & morning god-ray light shafts anchored toward the sun.
 */
export function createSunShaftRig(): SunShaftRig {
  const group = new THREE.Group();
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color('#ffd391') },
      uIntensity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float xFade = sin(vUv.x * 3.14159265);
        xFade = pow(max(0.0, xFade), 2.2);
        float yFade = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
        float rays = 0.62
          + 0.24 * sin(vUv.x * 24.0 + uTime * 0.22)
          + 0.14 * sin(vUv.x * 46.0 - uTime * 0.35 + 1.3);
        float alpha = xFade * yFade * rays * uIntensity;
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });

  const planeGeo = new THREE.PlaneGeometry(180, 125);
  const angles = [-0.28, 0, 0.28];
  const meshes: THREE.Mesh[] = [];
  for (let i = 0; i < angles.length; i++) {
    const m = new THREE.Mesh(planeGeo, material);
    m.rotation.z = angles[i] * 0.35;
    m.rotation.y = angles[i];
    m.position.set(angles[i] * 36, i * 6 - 4, -i * 12);
    m.renderOrder = 1;
    m.frustumCulled = false;
    group.add(m);
    meshes.push(m);
  }

  return {
    group,
    material,
    dispose() {
      planeGeo.dispose();
      material.dispose();
    },
  };
}
