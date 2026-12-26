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

const SAMPLE_COUNT = 840;

export function buildWorld(
  scene: THREE.Scene,
  tex: ProceduralTexturePack,
  route: RouteData,
): BuiltWorld {
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  const curvePts = route.worldPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const curve = new THREE.CatmullRomCurve3(curvePts, true, 'catmullrom', 0.45);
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

  const sampleAt = (u: number): RoadSample => {
    const nu = ((u % 1) + 1) % 1;
    const idx = Math.floor(nu * SAMPLE_COUNT) % SAMPLE_COUNT;
    return samples[idx];
  };

  const findClosest = (x: number, z: number) => {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += 2) {
      const p = samples[i].point;
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    for (let off = -2; off <= 2; off++) {
      const i = (bestIdx + off + SAMPLE_COUNT) % SAMPLE_COUNT;
      const p = samples[i].point;
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    const s = samples[bestIdx];
    const lateral = (x - s.point.x) * s.right.x + (z - s.point.z) * s.right.z;
    return { sample: s, distSq: bestDistSq, lateral };
  };

  const [bU0, bU1] = route.bridgeURange;
  const isOnBridge = (u: number) => {
    const nu = ((u % 1) + 1) % 1;
    return nu >= bU0 && nu <= bU1;
  };

  // --- 1. SKY DOME ---
  const skyMaterial = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#1f5699') },
      uMidColor: { value: new THREE.Color('#96c5e8') },
      uHorizonColor: { value: new THREE.Color('#efe3cc') },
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
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.32, h));
        col = mix(col, uTopColor, smoothstep(0.28, 0.88, h));
        float sunAmt = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.78, 0.45) * pow(sunAmt, 14.0) * 0.28 * (1.0 - uStarStrength);
        if (uStarStrength > 0.01 && h > 0.08) {
          vec2 st = floor(vWorldDir.xz / (h + 0.12) * 140.0);
          float star = step(0.9965, hash(st));
          col += vec3(0.9, 0.94, 1.0) * star * uStarStrength * smoothstep(0.08, 0.35, h);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(620, 28, 16), skyMaterial);
  rootGroup.add(skyDome);

  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#fff3c4', fog: false }),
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
    color: route.mode === 'akap' ? '#4d7c42' : '#5e884b',
    roughness: 0.95,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), terrainMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.3;
  ground.receiveShadow = true;
  rootGroup.add(ground);

  // River passing perpendicularly beneath bridge center (Sungai Siak / Sungai Kampar!)
  const bridgeMidSample = sampleAt((bU0 + bU1) / 2);
  const waterMaterial = new THREE.MeshStandardMaterial({
    map: tex.waterMap,
    color: '#1e6e8c',
    roughness: 0.15,
    metalness: 0.32,
  });
  const riverGeo = new THREE.PlaneGeometry(780, 56);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMesh = new THREE.Mesh(riverGeo, waterMaterial);
  riverMesh.rotation.y = bridgeMidSample.yaw;
  riverMesh.position.set(bridgeMidSample.point.x, -0.05, bridgeMidSample.point.z);
  riverMesh.receiveShadow = true;
  rootGroup.add(riverMesh);

  // --- 3. ROAD RIBBON + SIDEWALKS ---
  const buildRibbon = (
    offsetA: number,
    offsetB: number,
    yOff: number,
    material: THREE.Material,
    uvScaleV: number,
    castSkirt = false,
  ) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const stride = castSkirt ? 4 : 2;
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const s = samples[i % SAMPLE_COUNT];
      const p = s.point;
      const r = s.right;
      const vCoord = (i / SAMPLE_COUNT) * uvScaleV;
      const ax = p.x + r.x * offsetA;
      const az = p.z + r.z * offsetA;
      const bx = p.x + r.x * offsetB;
      const bz = p.z + r.z * offsetB;
      const py = p.y + yOff;
      pos.push(ax, py, az, bx, py, bz);
      uv.push(0, vCoord, 1, vCoord);
      if (castSkirt) {
        pos.push(ax, Math.min(-0.6, py - 5.0), az, bx, Math.min(-0.6, py - 5.0), bz);
        uv.push(0, vCoord, 1, vCoord);
      }
      if (i < SAMPLE_COUNT) {
        const k = i * stride;
        const n = (i + 1) * stride;
        idx.push(k, k + 1, n, k + 1, n + 1, n);
        if (castSkirt) {
          idx.push(k, n, k + 2, k + 2, n, n + 2);
          idx.push(k + 1, k + 3, n + 1, k + 3, n + 3, n + 1);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, material);
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
    return mesh;
  };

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
    color: '#c8c2b7',
    roughness: 0.88,
  });

  buildRibbon(-11.4, 11.4, -0.02, sidewalkMaterial, 140, true);
  buildRibbon(-7.8, 7.8, 0.04, roadMaterial, 130, false);

  // --- 4. ICONIC RIAU BRIDGE (Jembatan Siak IV / Sungai Kampar) ---
  const bridgeMat = new THREE.MeshStandardMaterial({ color: '#aba294', roughness: 0.82 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#f5b700', roughness: 0.35, metalness: 0.5 }); // Iconic Siak IV yellow pylon!
  const cableMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.65 });
  const bStart = Math.floor(bU0 * SAMPLE_COUNT);
  const bEnd = Math.floor(bU1 * SAMPLE_COUNT);
  const bMid = Math.floor((bStart + bEnd) / 2);

  for (let i = bStart; i <= bEnd; i += 3) {
    const s = samples[i % SAMPLE_COUNT];
    for (const sideMul of [-1, 1]) {
      const rx = s.point.x + s.right.x * sideMul * 10.8;
      const rz = s.point.z + s.right.z * sideMul * 10.8;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.2, 8.2), bridgeMat);
      parapet.position.set(rx, s.point.y + 0.58, rz);
      parapet.rotation.y = s.yaw;
      rootGroup.add(parapet);
    }
    if (i % 12 === 0 && i > bStart + 4 && i < bEnd - 4) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 2.4), bridgeMat);
      pier.position.set(s.point.x, s.point.y - 5.2, s.point.z);
      pier.rotation.y = s.yaw;
      rootGroup.add(pier);
    }
  }
  // Cable-stayed Golden Pylon Tower (iconic Jembatan Siak IV silhouette!)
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
    // Stay cables radiating from pylon top toward bridge deck
    for (const cz of [-28, -16, 16, 28]) {
      const len = Math.hypot(cz, 28);
      const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, len, 5), cableMat);
      cab.position.set(sx * 0.72, 16, cz / 2);
      cab.rotation.x = -Math.atan2(cz, 28);
      pylonG.add(cab);
    }
  }
  const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(18, 1.8, 2.2), steelMat);
  crossBeam.position.set(0, 28, 0);
  pylonG.add(crossBeam);
  rootGroup.add(pylonG);

  // --- 5. BUILDINGS & TROPICAL PALM / RIAU TREES ---
  const facadeMaterials: THREE.MeshStandardMaterial[] = [
    new THREE.MeshStandardMaterial({
      map: tex.facadeOldTown.map,
      emissive: new THREE.Color('#ffbe66'),
      emissiveMap: tex.facadeOldTown.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.85,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeStation.map,
      emissive: new THREE.Color('#ffd38a'),
      emissiveMap: tex.facadeStation.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.78,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeRiver.map,
      emissive: new THREE.Color('#ffe0a3'),
      emissiveMap: tex.facadeRiver.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.72,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeCathedral.map,
      emissive: new THREE.Color('#ffcb77'),
      emissiveMap: tex.facadeCathedral.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.82,
    }),
  ];

  const roofTerracotta = new THREE.MeshStandardMaterial({ map: tex.roofTileMap, color: '#9c3f2e', roughness: 0.82 });
  const roofGreen = new THREE.MeshStandardMaterial({ color: '#1e5b4c', roughness: 0.65, metalness: 0.2 });

  const treeTransforms: { x: number; y: number; z: number; s: number; palm: boolean }[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i += 10) {
    const u = i / SAMPLE_COUNT;
    if (isOnBridge(u)) continue;
    const s = samples[i];
    const nearPoi = route.pois.some((p) => {
      const d = Math.abs(p.u - u);
      return d < 0.05 || d > 0.95;
    });

    for (const sideMul of [-1, 1]) {
      if (sideMul > 0 && nearPoi) continue;
      const offsetDist = route.mode === 'akap' ? 23 + (i % 8) : 20 + (i % 6);
      const bx = s.point.x + s.right.x * sideMul * offsetDist;
      const bz = s.point.z + s.right.z * sideMul * offsetDist;
      if (findClosest(bx, bz).distSq < 270) continue;

      const baseY = Math.max(-0.2, s.point.y - 0.8);
      const isTree = route.mode === 'akap' ? i % 3 !== 0 : i % 4 === 0;
      if (isTree) {
        treeTransforms.push({ x: bx, y: baseY, z: bz, s: 0.9 + (i % 4) * 0.12, palm: route.mode === 'akap' || i % 2 === 0 });
        continue;
      }

      const dIdx = (i / 10) % 4;
      const w = 9 + ((i * 7) % 6);
      const d = 8.5 + ((i * 11) % 4);
      const h = route.mode === 'kota' ? 9 + ((i * 13) % 13) : 6.5 + ((i * 7) % 5);

      const g = new THREE.Group();
      g.position.set(bx, baseY, bz);
      g.rotation.y = s.yaw;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMaterials[dIdx]);
      wall.position.y = h / 2;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.76, 4.0, 4),
        dIdx % 2 === 0 ? roofTerracotta : roofGreen,
      );
      roof.position.y = h + 1.95;
      roof.rotation.y = Math.PI / 4;
      g.add(roof);
      rootGroup.add(g);
    }
  }

  // Background tropical/oil-palm forest ring (authentic Riau landscape!)
  for (let i = 0; i < 85; i++) {
    const a = (i / 85) * Math.PI * 2;
    const rad = 290 + ((i * 53) % 110);
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;
    if (findClosest(tx, tz).distSq < 900) continue;
    treeTransforms.push({ x: tx, y: -0.2, z: tz, s: 1.15 + (i % 4) * 0.15, palm: i % 2 === 0 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 4.6, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.92 });
  const crownGeo = new THREE.DodecahedronGeometry(2.9, 1);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#2e6f3b', roughness: 0.85 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTransforms.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeTransforms.length);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  treeTransforms.forEach((t, idx) => {
    dummy.position.set(t.x, t.y + 2.2 * t.s, t.z);
    dummy.scale.set(t.s, t.s * (t.palm ? 1.25 : 0.95), t.s);
    dummy.rotation.set(0, idx * 0.6, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(t.x, t.y + (t.palm ? 5.6 : 4.4) * t.s, t.z);
    dummy.scale.set(t.s * (t.palm ? 1.25 : 1.05), t.s * (t.palm ? 0.55 : 0.95), t.s * (t.palm ? 1.25 : 1.05));
    dummy.updateMatrix();
    crowns.setMatrixAt(idx, dummy.matrix);
    cTmp.setHSL(0.32 + (idx % 4) * 0.02, 0.45, t.palm ? 0.28 : 0.34);
    crowns.setColorAt(idx, cTmp);
  });
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  rootGroup.add(trunks, crowns);

  // --- 6. DISTANT BUKIT BARISAN MOUNTAINS ---
  const mtnMat = new THREE.MeshStandardMaterial({ color: '#536d6a', roughness: 0.94 });
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const rad = 460 + ((i * 31) % 70);
    const h = 58 + ((i * 19) % 52);
    const peak = new THREE.Mesh(new THREE.ConeGeometry(78 + (i % 3) * 20, h, 7), mtnMat);
    peak.position.set(Math.cos(a) * rad, h * 0.4 - 2, Math.sin(a) * rad);
    rootGroup.add(peak);
  }

  // --- 7. STREETLAMPS ---
  const lampMaterials: THREE.MeshBasicMaterial[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.45, metalness: 0.7 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
  lampMaterials.push(bulbMat);
  const sharedPoleGeo = new THREE.CylinderGeometry(0.11, 0.16, 6.2, 6);
  const sharedArmGeo = new THREE.BoxGeometry(1.8, 0.14, 0.14);
  const sharedHeadGeo = new THREE.BoxGeometry(0.95, 0.24, 0.45);

  for (let i = 8; i < SAMPLE_COUNT; i += 24) {
    const s = samples[i];
    const sideMul = i % 48 === 8 ? -1 : 1;
    const lampG = new THREE.Group();
    lampG.position.copy(s.point).addScaledVector(s.right, sideMul * 9.8);
    lampG.rotation.y = s.yaw;
    const pole = new THREE.Mesh(sharedPoleGeo, poleMat);
    pole.position.y = 3.1;
    const arm = new THREE.Mesh(sharedArmGeo, poleMat);
    // s.right corresponds to local -X, so +sideMul points inward toward the road center
    arm.position.set(sideMul * 0.85, 6.1, 0);
    const head = new THREE.Mesh(sharedHeadGeo, bulbMat);
    head.position.set(sideMul * 1.55, 5.95, 0);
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
    const pantMat = new THREE.MeshStandardMaterial({ color: '#27303f', roughness: 0.85 });
    const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.2);
    const legL = new THREE.Group();
    legL.position.set(-0.12, 0.78, 0);
    const ll = new THREE.Mesh(legGeo, pantMat);
    ll.position.y = -0.39;
    legL.add(ll);
    const legR = new THREE.Group();
    legR.position.set(0.12, 0.78, 0);
    const lr = new THREE.Mesh(legGeo, pantMat);
    lr.position.y = -0.39;
    legR.add(lr);
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.66, 0.3),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 }),
    );
    torso.position.y = 1.11;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 8, 6),
      new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 }),
    );
    head.position.y = 1.65;
    g.add(legL, legR, torso, head);
    g.position.set(homeX, 0, homeZ);
    return { group: g, legL, legR, color, skin };
  };

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.1,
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

    // s.right points along local -X when g.rotation.y = s.yaw:
    // +X = toward road center (stopPos is at local +6.3), -X = further off road behind curb
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.0, 4.0, 32), beaconMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(6.3, 0.13, 0);
    g.add(ring);

    const waiting: StopPerson[] = [];

    if (poi.kind === 'pool') {
      // POOL DEPO (Garage hangar + blue-amber signage!)
      const hangar = new THREE.Mesh(
        new THREE.BoxGeometry(10, 5.8, 16),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.4 }),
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
      // SPBU + BENGKEL + REST AREA TIDUR!
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.7, 17),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.45 }),
      );
      canopy.position.set(-2.2, 5.4, 0);
      canopy.castShadow = true;
      g.add(canopy);
      const stripeR = new THREE.Mesh(
        new THREE.BoxGeometry(9.35, 0.3, 17.15),
        new THREE.MeshBasicMaterial({ color: '#ef4444' }),
      );
      stripeR.position.set(-2.2, 5.42, 0);
      g.add(stripeR);
      for (const cz of [-6.8, 6.8]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.4, 0.45), poleMat);
        col.position.set(-4.8, 2.7, cz);
        g.add(col);
      }
      // Fuel pumps & repair garage bay behind curb
      for (const pz of [-3.5, 3.5]) {
        const pump = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 2.1, 1.3),
          new THREE.MeshStandardMaterial({ color: pz < 0 ? '#dc2626' : '#16a34a', roughness: 0.4 }),
        );
        pump.position.set(-4.2, 1.05, pz);
        g.add(pump);
      }
      const workshop = new THREE.Mesh(
        new THREE.BoxGeometry(6.5, 4.4, 9.5),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.7 }),
      );
      workshop.position.set(-10.2, 2.2, -3.5);
      g.add(workshop);
      // Rest/Sleep lodge (Mushola / Kamar Istirahat)
      const lodge = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 3.6, 7.0),
        new THREE.MeshStandardMaterial({ color: '#d4c8b4', roughness: 0.8 }),
      );
      lodge.position.set(-10.2, 1.8, 6.2);
      g.add(lodge);
    } else if (poi.kind === 'rm') {
      // RUMAH MAKAN MELAYU / KAMPAR (distinctive swept golden roof!)
      const hall = new THREE.Mesh(
        new THREE.BoxGeometry(9.0, 4.5, 13.5),
        new THREE.MeshStandardMaterial({ color: '#e6d3b3', roughness: 0.8 }),
      );
      hall.position.set(-5.6, 2.25, 0);
      hall.castShadow = true;
      g.add(hall);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(8.8, 4.4, 4),
        new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.65 }),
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
      // Halte / Terminal Bus Shelter
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.25, 7.2),
        new THREE.MeshStandardMaterial({ color: '#142638', roughness: 0.4, metalness: 0.55 }),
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
      const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.7, 6), poleMat);
      signPole.position.set(1.1, 1.85, 3.8);
      g.add(signPole);
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.95, 0.95),
        new THREE.MeshStandardMaterial({ color: '#f5b700', roughness: 0.45 }),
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
      const zStripe = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 3.6), zebraMat);
      zStripe.position.set(x, 0.08, 3.4);
      g.add(zStripe);
    }
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.4, 0.32), poleMat);
    post.position.set(8.6, 3.2, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.26, 0.26), poleMat);
    arm.position.set(3.8, 6.1, 0);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 0.65), poleMat);
    housing.position.set(3.5, 5.4, 0);
    const redMesh = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12), new THREE.MeshBasicMaterial({ color: '#450a0a' }));
    redMesh.position.set(3.5, 6.05, -0.34);
    redMesh.rotation.y = Math.PI;
    const amberMesh = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12), new THREE.MeshBasicMaterial({ color: '#451a03' }));
    amberMesh.position.set(3.5, 5.4, -0.34);
    amberMesh.rotation.y = Math.PI;
    const greenMesh = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12), new THREE.MeshBasicMaterial({ color: '#22c55e' }));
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
