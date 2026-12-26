import * as THREE from 'three';
import type { LocationKind, RouteData } from './types';
import type { ProceduralTexturePack } from './textures';

export interface RoadSample {
  u: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  yaw: number;
  slope: number;
}

export interface TrafficLightNode {
  u: number;
  group: THREE.Group;
  redMesh: THREE.Mesh;
  amberMesh: THREE.Mesh;
  greenMesh: THREE.Mesh;
  isRed: boolean;
  isAmber: boolean;
  lastFrontDist: number;
  worldPos: THREE.Vector3;
  tangent: THREE.Vector3;
}

export interface StopPerson {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  color: number;
  skin: number;
}

export interface PoiNode {
  index: number;
  name: string;
  region: string;
  kind: LocationKind;
  lineCode: string;
  subtitle: string;
  u: number;
  stopPos: THREE.Vector3;
  shelterPos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  yaw: number;
  waiting: StopPerson[];
  beaconMat: THREE.MeshBasicMaterial;
}

export interface BuiltWorld {
  route: RouteData;
  rootGroup: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  roadLength: number;
  samples: RoadSample[];
  sampleCount: number;
  roadMaterial: THREE.MeshStandardMaterial;
  waterMaterial: THREE.MeshStandardMaterial;
  cloudGroup: THREE.Group;
  cloudMaterial: THREE.MeshBasicMaterial;
  lampMaterials: THREE.MeshBasicMaterial[];
  facadeMaterials: THREE.MeshStandardMaterial[];
  pois: PoiNode[];
  lights: TrafficLightNode[];
  skyMaterial: THREE.ShaderMaterial;
  sunDisc: THREE.Mesh;
  moonDisc: THREE.Mesh;
  sampleAt: (u: number) => RoadSample;
  findClosest: (x: number, z: number) => { sample: RoadSample; distSq: number; lateral: number };
  isOnBridge: (u: number) => boolean;
  dispose: () => void;
}

const SAMPLE_COUNT = 960;

function lerpAngle(a: number, b: number, t: number): number {
  const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + diff * t;
}

function interpolateSample(a: RoadSample, b: RoadSample, t: number, u: number): RoadSample {
  const point = new THREE.Vector3().lerpVectors(a.point, b.point, t);
  const tangent = new THREE.Vector3().lerpVectors(a.tangent, b.tangent, t).normalize();
  const hLen = Math.hypot(tangent.x, tangent.z) || 1;
  const right = new THREE.Vector3(-tangent.z / hLen, 0, tangent.x / hLen);
  const yaw = lerpAngle(a.yaw, b.yaw, t);
  const slope = a.slope + (b.slope - a.slope) * t;
  return { u, point, tangent, right, yaw, slope };
}

export function buildWorld(
  scene: THREE.Scene,
  tex: ProceduralTexturePack,
  route: RouteData,
): BuiltWorld {
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const curvePts = route.worldPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(curvePts, true, 'catmullrom', 0.48);
  const roadLength = curve.getLength();

  const rawPoints = curve.getSpacedPoints(SAMPLE_COUNT);
  const samples: RoadSample[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const u = i / SAMPLE_COUNT;
    const p = rawPoints[i];
    const t = curve.getTangentAt(u).normalize();
    const hLen = Math.hypot(t.x, t.z) || 1;
    const right = new THREE.Vector3(-t.z / hLen, 0, t.x / hLen);
    const yaw = Math.atan2(t.x, t.z);
    const slope = t.y / hLen;
    samples.push({ u, point: p.clone(), tangent: t.clone(), right, yaw, slope });
  }

  // Smooth tangents & slopes across 1 neighbor pass to prevent jitter on sharp OSRM corners
  const smoothedRights: THREE.Vector3[] = [];
  const smoothedSlopes: number[] = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const cur = samples[i];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const r = new THREE.Vector3()
      .addScaledVector(prev.right, 0.25)
      .addScaledVector(cur.right, 0.5)
      .addScaledVector(next.right, 0.25)
      .normalize();
    smoothedRights.push(r);
    smoothedSlopes.push(prev.slope * 0.25 + cur.slope * 0.5 + next.slope * 0.25);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    samples[i].right.copy(smoothedRights[i]);
    samples[i].slope = smoothedSlopes[i];
  }

  // Continuous interpolated road sampler (eliminates vehicle/walker snapping!)
  const sampleAt = (u: number): RoadSample => {
    const nu = ((u % 1) + 1) % 1;
    const fIdx = nu * SAMPLE_COUNT;
    const i0 = Math.floor(fIdx) % SAMPLE_COUNT;
    const i1 = (i0 + 1) % SAMPLE_COUNT;
    const t = fIdx - Math.floor(fIdx);
    return interpolateSample(samples[i0], samples[i1], t, nu);
  };

  // Segment-projected closest point (eliminates vertical pitch/height bumping!)
  const findClosest = (x: number, z: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += 3) {
      const p = samples[i].point;
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    for (let off = -4; off <= 4; off++) {
      const i = (bestIdx + off + SAMPLE_COUNT) % SAMPLE_COUNT;
      const p = samples[i].point;
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }

    const iPrev = (bestIdx - 1 + SAMPLE_COUNT) % SAMPLE_COUNT;
    const iNext = (bestIdx + 1) % SAMPLE_COUNT;
    const proj = (ia: number, ib: number) => {
      const a = samples[ia];
      const b = samples[ib];
      const dx = b.point.x - a.point.x;
      const dz = b.point.z - a.point.z;
      const lenSq = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.point.x) * dx + (z - a.point.z) * dz) / lenSq));
      const px = a.point.x + dx * t;
      const pz = a.point.z + dz * t;
      const d2 = (px - x) ** 2 + (pz - z) ** 2;
      return { ia, ib, t, d2 };
    };
    const p1 = proj(iPrev, bestIdx);
    const p2 = proj(bestIdx, iNext);
    const best = p1.d2 <= p2.d2 ? p1 : p2;
    const u = ((best.ia + best.t) / SAMPLE_COUNT) % 1;
    const s = interpolateSample(samples[best.ia], samples[best.ib], best.t, u);
    const lateral = (x - s.point.x) * s.right.x + (z - s.point.z) * s.right.z;
    return { sample: s, distSq: best.d2, lateral };
  };

  const [bU0, bU1] = route.bridgeURange;
  const isOnBridge = (u: number) => {
    const nu = ((u % 1) + 1) % 1;
    return nu >= bU0 && nu <= bU1;
  };

  // --- 1. SKY DOME + DRIFTING CLOUDS ---
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#1d5ca8') },
      uMidColor: { value: new THREE.Color('#8ec3ed') },
      uHorizonColor: { value: new THREE.Color('#f0e5d1') },
      uStarStrength: { value: 0.0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform float uStarStrength;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.3, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));
        float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.82, 0.52) * pow(sunAmt, 16.0) * 0.35 * (1.0 - uStarStrength);
        if (uStarStrength > 0.01 && h > 0.08) {
          vec2 st = floor(vWorldDir.xz / (h + 0.12) * 150.0);
          float star = step(0.9962, hash(st));
          col += vec3(0.92, 0.96, 1.0) * star * uStarStrength * smoothstep(0.08, 0.32, h);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(640, 32, 18), skyMaterial);
  rootGroup.add(skyDome);

  // Soft stylized puffy clouds drifting overhead
  const cloudGroup = new THREE.Group();
  const cloudMaterial = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    fog: true,
  });
  const cloudPuffGeo = new THREE.SphereGeometry(1, 10, 7);
  for (let i = 0; i < 24; i++) {
    const cluster = new THREE.Group();
    const ang = (i / 24) * Math.PI * 2 + (i % 3) * 0.18;
    const rad = 160 + ((i * 67) % 240);
    const cy = 95 + ((i * 23) % 45);
    cluster.position.set(Math.cos(ang) * rad, cy, Math.sin(ang) * rad);
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(cloudPuffGeo, cloudMaterial);
      const sx = 12 + ((i + k * 7) % 14);
      p.scale.set(sx * 1.4, sx * 0.42, sx * 0.9);
      p.position.set((k - 1.5) * 14, (k % 2) * 2.5, ((k * 5) % 8) - 4);
      cluster.add(p);
    }
    cloudGroup.add(cluster);
  }
  rootGroup.add(cloudGroup);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#fff4cf', fog: false }),
  );
  rootGroup.add(sunDisc);

  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(13, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#dbeafe', fog: false }),
  );
  rootGroup.add(moonDisc);

  // --- 2. TERRAIN & TROPICAL RIAU VALLEY ---
  const terrainMat = new THREE.MeshStandardMaterial({
    map: tex.grassMap,
    color: route.mode === 'akap' ? '#497a3e' : '#578246',
    roughness: 0.94,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), terrainMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.35;
  ground.receiveShadow = true;
  rootGroup.add(ground);

  // River passing perpendicularly beneath bridge center (Sungai Siak / Sungai Kampar)
  const bridgeMidSample = sampleAt((bU0 + bU1) / 2);
  const waterMaterial = new THREE.MeshStandardMaterial({
    map: tex.waterMap,
    color: '#1b6d8e',
    roughness: 0.14,
    metalness: 0.36,
  });
  const riverGeo = new THREE.PlaneGeometry(820, 62);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMesh = new THREE.Mesh(riverGeo, waterMaterial);
  riverMesh.rotation.y = bridgeMidSample.yaw;
  riverMesh.position.set(bridgeMidSample.point.x, -0.08, bridgeMidSample.point.z);
  riverMesh.receiveShadow = true;
  rootGroup.add(riverMesh);

  // --- 3. ROAD RIBBON, 3D BLACK-WHITE CURBS, SIDEWALKS & SLOPED VERGE ---
  const buildRibbon = (
    offsetA: number,
    offsetB: number,
    yA: number,
    yB: number,
    material: THREE.Material,
    uvScaleV: number,
    useVertNormals = true,
  ) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const s = samples[i % SAMPLE_COUNT];
      const p = s.point;
      const r = s.right;
      const vCoord = (i / SAMPLE_COUNT) * uvScaleV;
      pos.push(
        p.x + r.x * offsetA,
        p.y + yA,
        p.z + r.z * offsetA,
        p.x + r.x * offsetB,
        p.y + yB,
        p.z + r.z * offsetB,
      );
      uv.push(0, vCoord, 1, vCoord);
      if (i < SAMPLE_COUNT) {
        const k = i * 2;
        const n = (i + 1) * 2;
        idx.push(k, k + 1, n, k + 1, n + 1, n);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    if (useVertNormals) geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
    return mesh;
  };

  // Proportional real-world UV scaling for Kota & AKAP!
  const roadUvV = Math.max(80, Math.round(roadLength / 15));
  const sidewalkUvV = Math.max(90, Math.round(roadLength / 9.5));
  const curbUvV = Math.max(110, Math.round(roadLength / 4.2));

  const roadMaterial = new THREE.MeshStandardMaterial({
    map: tex.roadMap,
    roughnessMap: tex.roadRoughness,
    roughness: 0.78,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sidewalkMaterial = new THREE.MeshStandardMaterial({
    map: tex.sidewalkMap,
    color: '#c9c4ba',
    roughness: 0.86,
  });

  const curbMaterial = new THREE.MeshStandardMaterial({
    map: tex.curbMap,
    roughness: 0.72,
  });

  const vergeMaterial = new THREE.MeshStandardMaterial({
    color: '#3f6a36',
    roughness: 0.96,
  });

  // Sloped green grass shoulder embankments (no ugly floating grey curtains!)
  buildRibbon(-15.5, -11.4, -0.55, 0.02, vergeMaterial, sidewalkUvV);
  buildRibbon(11.4, 15.5, 0.02, -0.55, vergeMaterial, sidewalkUvV);

  // Sidewalks
  buildRibbon(-11.4, -8.1, 0.14, 0.14, sidewalkMaterial, sidewalkUvV);
  buildRibbon(8.1, 11.4, 0.14, 0.14, sidewalkMaterial, sidewalkUvV);

  // Raised 3D painted black-and-white Indonesian road curbs
  buildRibbon(-8.15, -7.8, 0.17, 0.17, curbMaterial, curbUvV);
  buildRibbon(-7.8, -7.75, 0.17, 0.02, curbMaterial, curbUvV);
  buildRibbon(7.75, 7.8, 0.02, 0.17, curbMaterial, curbUvV);
  buildRibbon(7.8, 8.15, 0.17, 0.17, curbMaterial, curbUvV);

  // Crisp main asphalt road deck
  buildRibbon(-7.8, 7.8, 0.03, 0.03, roadMaterial, roadUvV);

  // Subtle dark road sub-base skirt beneath bridge deck
  const underDeckMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
  buildRibbon(-11.4, 11.4, -0.18, -0.18, underDeckMat, sidewalkUvV);

  // --- 4. ICONIC RIAU BRIDGE (Jembatan Siak IV / Sungai Kampar) ---
  const bridgeMat = new THREE.MeshStandardMaterial({ color: '#b4aca0', roughness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#f5b700', roughness: 0.32, metalness: 0.52 });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.68 });
  const bStart = Math.floor(bU0 * SAMPLE_COUNT);
  const bEnd = Math.floor(bU1 * SAMPLE_COUNT);
  const bMid = Math.floor((bStart + bEnd) / 2);

  for (let i = bStart; i <= bEnd; i += 3) {
    const s = samples[i % SAMPLE_COUNT];
    for (const sideMul of [-1, 1]) {
      const rx = s.point.x + s.right.x * sideMul * 10.8;
      const rz = s.point.z + s.right.z * sideMul * 10.8;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.25, 8.2), bridgeMat);
      parapet.position.set(rx, s.point.y + 0.6, rz);
      parapet.rotation.y = s.yaw;
      rootGroup.add(parapet);
    }
    if (i % 12 === 0 && i > bStart + 4 && i < bEnd - 4) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(20.5, 11, 2.5), bridgeMat);
      pier.position.set(s.point.x, s.point.y - 5.6, s.point.z);
      pier.rotation.y = s.yaw;
      rootGroup.add(pier);
    }
  }
  const pylonS = samples[bMid % SAMPLE_COUNT];
  const pylonG = new THREE.Group();
  pylonG.position.copy(pylonS.point);
  pylonG.rotation.y = pylonS.yaw;
  for (const sx of [-10.4, 10.4]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 36, 1.8), steelMat);
    leg.position.set(sx, 17, 0);
    leg.rotation.z = sx > 0 ? 0.14 : -0.14;
    leg.castShadow = true;
    pylonG.add(leg);
    for (const cz of [-28, -16, 16, 28]) {
      const len = Math.hypot(cz, 28);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, len, 6), cableMat);
      cab.position.set(sx * 0.72, 16, cz / 2);
      cab.rotation.x = -Math.atan2(cz, 28);
      pylonG.add(cab);
    }
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(18, 1.8, 2.2), steelMat);
  crossBeam.position.set(0, 28, 0);
  pylonG.add(crossBeam);
  rootGroup.add(pylonG);

  // --- 5. BUILDINGS (RUKO / MELAYU / MODERN OFFICES) & TROPICAL TREES ---
  const facadeMaterials: THREE.MeshStandardMaterial[] = [
    new THREE.MeshStandardMaterial({
      map: tex.facadeOldTown.map,
      emissive: new THREE.Color('#ffbe66'),
      emissiveMap: tex.facadeOldTown.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.78,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeStation.map,
      emissive: new THREE.Color('#ffd38a'),
      emissiveMap: tex.facadeStation.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.72,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeRiver.map,
      emissive: new THREE.Color('#ffe0a3'),
      emissiveMap: tex.facadeRiver.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.62,
      metalness: 0.14,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeCathedral.map,
      emissive: new THREE.Color('#ffcb77'),
      emissiveMap: tex.facadeCathedral.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.76,
    }),
  ];

  const roofTerracotta = new THREE.MeshStandardMaterial({ map: tex.roofTileMap, color: '#9c3f2e', roughness: 0.8 });
  const roofGreen = new THREE.MeshStandardMaterial({ color: '#1a5646', roughness: 0.58, metalness: 0.25 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.86 });
  const parapetMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
  const acBoxMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.4 });

  const palmTransforms: { x: number; y: number; z: number; s: number }[] = [];
  const shadeTransforms: { x: number; y: number; z: number; s: number }[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i += 12) {
    const u = i / SAMPLE_COUNT;
    if (isOnBridge(u)) continue;
    const s = samples[i];
    const nearPoi = route.pois.some((p) => {
      const d = Math.abs(p.u - u);
      return d < 0.05 || d > 0.95;
    });

    for (const sideMul of [-1, 1]) {
      if (sideMul > 0 && nearPoi) continue;
      const offsetDist = route.mode === 'akap' ? 24 + (i % 7) : 21 + (i % 6);
      const bx = s.point.x + s.right.x * sideMul * offsetDist;
      const bz = s.point.z + s.right.z * sideMul * offsetDist;
      if (findClosest(bx, bz).distSq < 280) continue;

      const baseY = Math.max(-0.32, s.point.y - 0.65);
      const isTree = route.mode === 'akap' ? i % 3 !== 0 : i % 4 === 0;
      if (isTree) {
        const sc = 0.92 + (i % 4) * 0.13;
        if (route.mode === 'akap' || i % 2 === 0) palmTransforms.push({ x: bx, y: baseY, z: bz, s: sc });
        else shadeTransforms.push({ x: bx, y: baseY, z: bz, s: sc });
        continue;
      }

      const dIdx = (i / 12) % 4;
      const w = 9 + ((i * 7) % 6);
      const d = 8.5 + ((i * 11) % 4);
      const h = route.mode === 'kota' ? 9.5 + ((i * 13) % 13) : 6.8 + ((i * 7) % 5);

      const g = new THREE.Group();
      g.position.set(bx, baseY, bz);
      g.rotation.y = s.yaw;

      // Ground concrete plinth foundation
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.8, d + 0.6), plinthMat);
      plinth.position.y = 0.4;
      g.add(plinth);

      // Main building body
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMaterials[dIdx]);
      wall.position.y = h / 2 + 0.5;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);

      if (dIdx === 2) {
        // Modern Pekanbaru flat-roof ruko/office with parapet & rooftop AC unit
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.75, d + 0.35), parapetMat);
        parapet.position.y = h + 0.85;
        g.add(parapet);
        const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.4), acBoxMat);
        acUnit.position.set(w * 0.18, h + 1.55, -d * 0.12);
        g.add(acUnit);
      } else {
        // Classic terracotta / emerald pitched roof with fascia overhang
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(Math.max(w, d) * 0.77, 4.1, 4),
          dIdx % 2 === 0 ? roofTerracotta : roofGreen,
        );
        roof.position.y = h + 2.5;
        roof.rotation.y = Math.PI / 4;
        g.add(roof);
      }
      rootGroup.add(g);
    }
  }

  // Background tropical oil-palm & forest belt (authentic Riau silhouette!)
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const rad = 285 + ((i * 53) % 120);
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;
    if (findClosest(tx, tz).distSq < 900) continue;
    const sc = 1.15 + (i % 4) * 0.18;
    if (i % 2 === 0) palmTransforms.push({ x: tx, y: -0.32, z: tz, s: sc });
    else shadeTransforms.push({ x: tx, y: -0.32, z: tz, s: sc });
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5b4032', roughness: 0.92 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#2b6b33', roughness: 0.78, side: THREE.DoubleSide });
  const shadeLeafMat = new THREE.MeshStandardMaterial({ color: '#2d7238', roughness: 0.82 });
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // Instanced Multi-Frond Oil-Palm Trees!
  if (palmTransforms.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 6.2, 7);
    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, trunkMat, palmTransforms.length);
    pTrunks.castShadow = true;

    // Arching blade frond geometry (6 fronds per palm)
    const frondGeo = new THREE.PlaneGeometry(0.95, 3.8, 1, 4);
    const posAttr = frondGeo.attributes.position as THREE.BufferAttribute;
    for (let v = 0; v < posAttr.count; v++) {
      const py = posAttr.getY(v); // -1.9 .. +1.9
      const k = (py + 1.9) / 3.8; // 0 base -> 1 tip
      posAttr.setX(v, posAttr.getX(v) * (1 - k * 0.72)); // taper toward tip
      posAttr.setZ(v, -k * k * 1.15); // graceful droop downward
    }
    frondGeo.translate(0, 1.9, 0);
    frondGeo.rotateX(Math.PI * 0.42);
    frondGeo.computeVertexNormals();

    const FRONDS_PER_PALM = 6;
    const pFronds = new THREE.InstancedMesh(frondGeo, palmLeafMat, palmTransforms.length * FRONDS_PER_PALM);
    pFronds.castShadow = true;

    palmTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 3.0 * t.s, t.z);
      dummy.rotation.set(((idx % 3) - 1) * 0.06, idx * 0.8, ((idx % 2) * 2 - 1) * 0.05);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(idx, dummy.matrix);

      for (let f = 0; f < FRONDS_PER_PALM; f++) {
        const fi = idx * FRONDS_PER_PALM + f;
        dummy.position.set(t.x, t.y + 5.9 * t.s, t.z);
        dummy.rotation.set((f % 2) * 0.16 - 0.1, (f / FRONDS_PER_PALM) * Math.PI * 2 + idx * 0.5, 0);
        dummy.scale.set(t.s, t.s, t.s);
        dummy.updateMatrix();
        pFronds.setMatrixAt(fi, dummy.matrix);
        cTmp.setHSL(0.3 + (idx % 3) * 0.025, 0.48, 0.25 + (f % 2) * 0.05);
        pFronds.setColorAt(fi, cTmp);
      }
    });
    pTrunks.computeBoundingSphere();
    pFronds.computeBoundingSphere();
    rootGroup.add(pTrunks, pFronds);
  }

  // Instanced Multi-Cluster Tropical Shade Trees!
  if (shadeTransforms.length > 0) {
    const sTrunkGeo = new THREE.CylinderGeometry(0.24, 0.4, 4.4, 7);
    const sTrunks = new THREE.InstancedMesh(sTrunkGeo, trunkMat, shadeTransforms.length);
    sTrunks.castShadow = true;

    const sCrownGeo = new THREE.SphereGeometry(2.15, 10, 8);
    const CLUSTERS = 3;
    const sCrowns = new THREE.InstancedMesh(sCrownGeo, shadeLeafMat, shadeTransforms.length * CLUSTERS);
    sCrowns.castShadow = true;

    shadeTransforms.forEach((t, idx) => {
      dummy.position.set(t.x, t.y + 2.1 * t.s, t.z);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.set(t.s, t.s, t.s);
      dummy.updateMatrix();
      sTrunks.setMatrixAt(idx, dummy.matrix);

      const offsets = [
        [0, 4.8, 0, 1.15, 0.86, 1.15],
        [1.15, 4.2, 0.55, 0.88, 0.72, 0.88],
        [-1.05, 4.15, -0.6, 0.85, 0.7, 0.85],
      ];
      for (let c = 0; c < CLUSTERS; c++) {
        const ci = idx * CLUSTERS + c;
        const o = offsets[c];
        dummy.position.set(t.x + o[0] * t.s, t.y + o[1] * t.s, t.z + o[2] * t.s);
        dummy.scale.set(t.s * o[3], t.s * o[4], t.s * o[5]);
        dummy.rotation.set(0, idx + c * 1.1, 0);
        dummy.updateMatrix();
        sCrowns.setMatrixAt(ci, dummy.matrix);
        cTmp.setHSL(0.32 + (idx % 4) * 0.02, 0.44, 0.28 + c * 0.04);
        sCrowns.setColorAt(ci, cTmp);
      }
    });
    sTrunks.computeBoundingSphere();
    sCrowns.computeBoundingSphere();
    rootGroup.add(sTrunks, sCrowns);
  }

  // --- 6. DISTANT BUKIT BARISAN HILLS ---
  const mtnMat = new THREE.MeshStandardMaterial({ color: '#4c6966', roughness: 0.95 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const rad = 470 + ((i * 31) % 75);
    const h = 58 + ((i * 19) % 52);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(88 + (i % 3) * 24, h, 8), mtnMat);
    peak.position.set(Math.cos(a) * rad, h * 0.36 - 4, Math.sin(a) * rad);
    rootGroup.add(peak);
  }

  // --- 7. MODERN STREETLAMPS ---
  const lampMaterials: THREE.MeshBasicMaterial[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.38, metalness: 0.72 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
  lampMaterials.push(bulbMat);
  const sharedPoleGeo = new THREE.CylinderGeometry(0.1, 0.16, 6.4, 8);
  const sharedArmGeo = new THREE.BoxGeometry(2.0, 0.13, 0.13);
  const sharedHeadGeo = new THREE.BoxGeometry(1.05, 0.22, 0.42);

  for (let i = 8; i < SAMPLE_COUNT; i += 28) {
    const s = samples[i];
    const sideMul = i % 56 === 8 ? -1 : 1;
    const lampG = new THREE.Group();
    lampG.position.copy(s.point).addScaledVector(s.right, sideMul * 9.8);
    lampG.rotation.y = s.yaw;
    const pole = new THREE.Mesh(sharedPoleGeo, poleMat);
    pole.position.y = 3.2;
    const arm = new THREE.Mesh(sharedArmGeo, poleMat);
    arm.position.set(sideMul * 0.92, 6.28, 0);
    arm.rotation.z = sideMul * 0.08;
    const head = new THREE.Mesh(sharedHeadGeo, bulbMat);
    head.position.set(sideMul * 1.65, 6.22, 0);
    lampG.add(pole, arm, head);
    rootGroup.add(lampG);
  }

  // --- 8. POIs: POOL DEPO, HALTE/TERMINAL, RUMAH MAKAN, SPBU + BENGKEL ---
  const personColors = [0xd94848, 0x2563eb, 0x16a34a, 0xeab308, 0x7c3aed, 0x0ea5e9];
  const skinColors = [0xe8be9e, 0xc6865e, 0xf3d2b8];

  const makePerson = (idx: number, homeX: number, homeZ: number): StopPerson => {
    const g = new THREE.Group();
    const color = personColors[idx % personColors.length];
    const skin = skinColors[idx % skinColors.length];
    const pantMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
    const shirtMat = new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.78 });

    const legGeo = new THREE.CapsuleGeometry(0.085, 0.48, 4, 8);
    const makeLeg = (sx: number) => {
      const lg = new THREE.Group();
      lg.position.set(sx, 0.74, 0);
      const ll = new THREE.Mesh(legGeo, pantMat);
      ll.position.y = -0.34;
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), shoeMat);
      sh.position.set(0, -0.68, 0.04);
      lg.add(ll, sh);
      return lg;
    };
    const legL = makeLeg(-0.11);
    const legR = makeLeg(0.11);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.34, 5, 10), shirtMat);
    torso.scale.set(1.15, 1, 0.72);
    torso.position.y = 1.07;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skinMat);
    head.position.y = 1.6;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.184, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 1.615, -0.015);
    g.add(legL, legR, torso, head, hair);
    g.position.set(homeX, 0.14, homeZ);
    return { group: g, legL, legR, color, skin };
  };

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.08,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const pois: PoiNode[] = route.pois.map((poi, idx) => {
    const s = sampleAt(poi.u);
    const shelterPos = s.point.clone().addScaledVector(s.right, 10.6);
    const stopPos = s.point.clone().addScaledVector(s.right, 4.3);

    const g = new THREE.Group();
    g.position.copy(shelterPos);
    g.rotation.y = s.yaw;

    const beaconColor =
      poi.kind === 'spbu'
        ? '#22c55e'
        : poi.kind === 'rm'
        ? '#f97316'
        : poi.kind === 'pool'
        ? '#38bdf8'
        : '#f59e0b';

    const beaconMat = new THREE.MeshBasicMaterial({
      color: beaconColor,
      transparent: true,
      opacity: poi.kind === 'spbu' || poi.kind === 'rm' || poi.kind === 'pool' ? 0.42 : 0.0,
      depthWrite: false,
    });

    const ring = new THREE.Mesh(new THREE.RingGeometry(3.0, 4.0, 36), beaconMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(6.3, 0.12, 0);
    g.add(ring);

    const waiting: StopPerson[] = [];

    if (poi.kind === 'pool') {
      const hangar = new THREE.Mesh(
        new THREE.BoxGeometry(10, 5.8, 16),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.48, metalness: 0.42 }),
      );
      hangar.position.set(-5.6, 2.9, 0);
      hangar.castShadow = true;
      g.add(hangar);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(10.2, 0.6, 16.2),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
      );
      trim.position.set(-5.6, 5.6, 0);
      g.add(trim);
    } else if (poi.kind === 'spbu') {
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.72, 17),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.48 }),
      );
      canopy.position.set(-2.2, 5.4, 0);
      canopy.castShadow = true;
      g.add(canopy);
      const stripeR = new THREE.Mesh(
        new THREE.BoxGeometry(9.35, 0.32, 17.15),
        new THREE.MeshBasicMaterial({ color: '#ef4444' }),
      );
      stripeR.position.set(-2.2, 5.42, 0);
      g.add(stripeR);
      for (const cz of [-6.8, 6.8]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 5.4, 0.46), poleMat);
        col.position.set(-4.8, 2.7, cz);
        g.add(col);
      }
      for (const pz of [-3.5, 3.5]) {
        const pump = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 2.1, 1.3),
          new THREE.MeshStandardMaterial({ color: pz < 0 ? '#dc2626' : '#16a34a', roughness: 0.38 }),
        );
        pump.position.set(-4.2, 1.05, pz);
        g.add(pump);
      }
      const workshop = new THREE.Mesh(
        new THREE.BoxGeometry(6.5, 4.4, 9.5),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }),
      );
      workshop.position.set(-10.2, 2.2, -3.5);
      g.add(workshop);
      const lodge = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 3.6, 7.0),
        new THREE.MeshStandardMaterial({ color: '#d4c8b4', roughness: 0.78 }),
      );
      lodge.position.set(-10.2, 1.8, 6.2);
      g.add(lodge);
    } else if (poi.kind === 'rm') {
      const hall = new THREE.Mesh(
        new THREE.BoxGeometry(9.0, 4.5, 13.5),
        new THREE.MeshStandardMaterial({ color: '#e6d3b3', roughness: 0.78 }),
      );
      hall.position.set(-5.6, 2.25, 0);
      hall.castShadow = true;
      g.add(hall);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(8.8, 4.4, 4),
        new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.6 }),
      );
      roof.position.set(-5.6, 6.6, 0);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(0.9, 1, 1.35);
      g.add(roof);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 1.3, 6.5),
        new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
      );
      sign.position.set(-1.0, 4.8, 0);
      g.add(sign);
    } else {
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.25, 7.2),
        new THREE.MeshStandardMaterial({ color: '#142638', roughness: 0.35, metalness: 0.58 }),
      );
      roof.position.set(0, 3.1, 0);
      g.add(roof);
      for (const zOff of [-3.2, 3.2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.1, 0.18), poleMat);
        col.position.set(-1.0, 1.55, zOff);
        g.add(col);
      }
      const backGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.5, 6.2), glassMat);
      backGlass.position.set(-1.0, 1.55, 0);
      g.add(backGlass);
      const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.7, 8), poleMat);
      signPole.position.set(1.1, 1.85, 3.8);
      g.add(signPole);
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.95, 0.95),
        new THREE.MeshStandardMaterial({ color: '#f5b700', roughness: 0.42 }),
      );
      signBoard.position.set(1.1, 3.55, 3.8);
      g.add(signBoard);

      for (let j = 0; j < 4; j++) {
        const p = makePerson(idx * 4 + j, 0.5 - (j % 2) * 0.25, -2.0 + j * 1.35);
        p.group.rotation.y = Math.PI / 2;
        p.group.visible = false;
        g.add(p.group);
        waiting.push(p);
      }
    }

    rootGroup.add(g);

    return {
      index: poi.index,
      name: poi.name,
      region: poi.region,
      kind: poi.kind,
      lineCode: poi.lineCode,
      subtitle: poi.subtitle,
      u: poi.u,
      stopPos,
      shelterPos,
      tangent: s.tangent.clone(),
      right: s.right.clone(),
      yaw: s.yaw,
      waiting,
      beaconMat,
    };
  });

  // --- 9. TRAFFIC LIGHTS ---
  const zebraMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const lightUs = route.mode === 'kota' ? [0.19, 0.42, 0.72] : [0.19, 0.62];
  const lights: TrafficLightNode[] = lightUs.map((u) => {
    const s = sampleAt(u);
    const g = new THREE.Group();
    g.position.copy(s.point);
    g.rotation.y = s.yaw;
    for (let x = -6.2; x <= 6.2; x += 2.05) {
      const zStripe = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.04, 3.6), zebraMat);
      zStripe.position.set(x, 0.06, 3.4);
      g.add(zStripe);
    }
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.4, 0.32), poleMat);
    post.position.set(8.6, 3.2, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.26, 0.26), poleMat);
    arm.position.set(3.8, 6.1, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 0.65), poleMat);
    housing.position.set(3.5, 5.4, 0);
    const redMesh = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), new THREE.MeshBasicMaterial({ color: '#450a0a' }));
    redMesh.position.set(3.5, 6.05, -0.34);
    redMesh.rotation.y = Math.PI;
    const amberMesh = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), new THREE.MeshBasicMaterial({ color: '#451a03' }));
    amberMesh.position.set(3.5, 5.4, -0.34);
    amberMesh.rotation.y = Math.PI;
    const greenMesh = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), new THREE.MeshBasicMaterial({ color: '#22c55e' }));
    greenMesh.position.set(3.5, 4.75, -0.34);
    greenMesh.rotation.y = Math.PI;
    g.add(post, arm, housing, redMesh, amberMesh, greenMesh);
    rootGroup.add(g);
    return {
      u,
      group: g,
      redMesh,
      amberMesh,
      greenMesh,
      isRed: false,
      isAmber: false,
      lastFrontDist: 0,
      worldPos: s.point.clone(),
      tangent: s.tangent.clone(),
    };
  });

  return {
    route,
    rootGroup,
    curve,
    roadLength,
    samples,
    sampleCount: SAMPLE_COUNT,
    roadMaterial,
    waterMaterial,
    cloudGroup,
    cloudMaterial,
    lampMaterials,
    facadeMaterials,
    pois,
    lights,
    skyMaterial,
    sunDisc,
    moonDisc,
    sampleAt,
    findClosest,
    isOnBridge,
    dispose() {
      scene.remove(rootGroup);
      rootGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
    },
  };
}
