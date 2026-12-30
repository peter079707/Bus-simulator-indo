import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { LocationKind, RouteData } from './types';
import type { ProceduralTexturePack } from './textures';
import { buildCatalogBuilding, buildCatalogNpc, type BuildingMaterials } from './catalogAssets';
import { createStreetLampConeMaterial, createSunShaftRig, type SunShaftRig } from './volumetrics';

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

export interface SolidCollider {
  x: number;
  z: number;
  yaw: number;
  hw: number;
  hd: number;
  label: string;
}

export interface RoadBranch {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  kind: 'jalan' | 'gang';
}

export interface LandmarkMeta {
  x: number;
  z: number;
  name: string;
  color: string;
}

export interface TollGateNode {
  u: number;
  name: string;
  feeRp: number;
  group: THREE.Group;
  armLeft: THREE.Group;
  armRight: THREE.Group;
  lampL: THREE.MeshBasicMaterial;
  lampR: THREE.MeshBasicMaterial;
  worldPos: THREE.Vector3;
  tangent: THREE.Vector3;
  openRatio: number;
  lastFrontDist: number;
  paidCooldown: number;
}

interface StreamItem {
  obj: THREE.Object3D;
  x: number;
  z: number;
  maxDistSq: number;
}

export interface BuiltWorld {
  route: RouteData;
  rootGroup: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  roadLength: number;
  samples: RoadSample[];
  sampleCount: number;
  roadMaterial: THREE.MeshPhysicalMaterial;
  waterMaterial: THREE.MeshPhysicalMaterial;
  cloudGroup: THREE.Group;
  cloudMaterial: THREE.MeshBasicMaterial;
  lampMaterials: THREE.MeshBasicMaterial[];
  lampConeMaterial: THREE.ShaderMaterial;
  sunShafts: SunShaftRig;
  facadeMaterials: THREE.MeshStandardMaterial[];
  pois: PoiNode[];
  lights: TrafficLightNode[];
  tollGates: TollGateNode[];
  colliders: SolidCollider[];
  roadBranches: RoadBranch[];
  landmarks: LandmarkMeta[];
  skyMaterial: THREE.ShaderMaterial;
  sunDisc: THREE.Mesh;
  moonDisc: THREE.Mesh;
  sampleAt: (u: number) => RoadSample;
  findClosest: (x: number, z: number, preferY?: number) => { sample: RoadSample; distSq: number; lateral: number };
  getTerrainY: (x: number, z: number) => number;
  isOnBridge: (u: number) => boolean;
  isOnFlyover: (u: number) => boolean;
  updateStreaming: (playerX: number, playerZ: number) => void;
  dispose: () => void;
}

export const ROAD_DECK_Y = 0.04;
export const SIDEWALK_Y = 0.16;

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
  isSoftwareGl = false,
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

  // Multi-pass closed-loop Gaussian smoothing on elevation, tangent, right, and slope
  for (let pass = 0; pass < 6; pass++) {
    const smY: number[] = [];
    const smT: THREE.Vector3[] = [];
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
      const cur = samples[i];
      const next = samples[(i + 1) % SAMPLE_COUNT];
      smY.push(prev.point.y * 0.25 + cur.point.y * 0.5 + next.point.y * 0.25);
      smT.push(
        new THREE.Vector3()
          .addScaledVector(prev.tangent, 0.25)
          .addScaledVector(cur.tangent, 0.5)
          .addScaledVector(next.tangent, 0.25)
          .normalize(),
      );
    }
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      samples[i].point.y = smY[i];
      samples[i].tangent.copy(smT[i]);
    }
  }

  const [bU0, bU1] = route.bridgeURange;
  const isOnBridge = (u: number) => {
    const nu = ((u % 1) + 1) % 1;
    return nu >= bU0 && nu <= bU1;
  };

  // --- AUTO-DETECT ROAD SELF-CROSSINGS & BUILD SMOOTH 3D FLYOVER ARCHES ---
  const flyoverLift = new Float32Array(SAMPLE_COUNT);
  const flyoverPeaks: number[] = [];
  const usedCrossingPairs: { i: number; j: number }[] = [];
  const minGapSamples = 72;
  const crossThreshSq = 22.5 * 22.5;

  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    const pi = samples[i].point;
    for (let j = i + minGapSamples; j < SAMPLE_COUNT; j += 2) {
      const gap = Math.min(j - i, SAMPLE_COUNT - (j - i));
      if (gap < minGapSamples) continue;
      const pj = samples[j].point;
      const dx = pi.x - pj.x;
      const dz = pi.z - pj.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= crossThreshSq) continue;
      // Avoid duplicate lifts inside the same crossing cluster
      const alreadyClustered = usedCrossingPairs.some(
        (cp) =>
          (Math.abs(cp.i - i) < 42 || Math.abs(cp.i - i) > SAMPLE_COUNT - 42) &&
          (Math.abs(cp.j - j) < 42 || Math.abs(cp.j - j) > SAMPLE_COUNT - 42),
      );
      if (alreadyClustered) continue;

      // Refine exact closest pair around (i, j)
      let bestI = i;
      let bestJ = j;
      let bestD2 = d2;
      for (let oi = -12; oi <= 12; oi += 2) {
        const ti = (i + oi + SAMPLE_COUNT) % SAMPLE_COUNT;
        const pti = samples[ti].point;
        for (let oj = -12; oj <= 12; oj += 2) {
          const tj = (j + oj + SAMPLE_COUNT) % SAMPLE_COUNT;
          const g2 = Math.min(Math.abs(tj - ti), SAMPLE_COUNT - Math.abs(tj - ti));
          if (g2 < minGapSamples - 8) continue;
          const ptj = samples[tj].point;
          const cd2 = (pti.x - ptj.x) ** 2 + (pti.z - ptj.z) ** 2;
          if (cd2 < bestD2) {
            bestD2 = cd2;
            bestI = ti;
            bestJ = tj;
          }
        }
      }
      usedCrossingPairs.push({ i: bestI, j: bestJ });

      // Skip lifting only if already separated vertically by >= 6.9m (fits 4.35m double-decker + girder safely!)
      const yDiff = Math.abs(samples[bestI].point.y - samples[bestJ].point.y);
      if (yDiff >= 6.9) continue;

      // Always lift the span that is already HIGHER so we never hoist a ground road 9.5m over a bridge!
      const yI = samples[bestI].point.y;
      const yJ = samples[bestJ].point.y;
      const liftIdx = yI >= yJ ? bestI : bestJ;
      const underIdx = liftIdx === bestI ? bestJ : bestI;
      // 7.2m deck-to-deck gives ~6.30m clear headroom under box-girder & ~5.86m under portal cap (fits 4.35m double-decker + chase view!)
      const requiredY = samples[underIdx].point.y + 7.2;
      const deltaY = Math.max(0, requiredY - samples[liftIdx].point.y);
      if (deltaY < 0.8) continue;

      flyoverPeaks.push(liftIdx);
      const flatHalf = 22;
      // Scale ramp length proportionally to height delta so peak slope stays comfortable (~8-10%)
      const rampLen = Math.min(108, Math.max(66, Math.ceil(deltaY * 13)));
      const rampHalf = flatHalf + rampLen;
      for (let off = -rampHalf; off <= rampHalf; off++) {
        const k = (liftIdx + off + SAMPLE_COUNT) % SAMPLE_COUNT;
        const aOff = Math.abs(off);
        let shaped = 1;
        if (aOff > flatHalf) {
          const norm = (aOff - flatHalf) / rampLen;
          shaped = 0.5 * (1 + Math.cos(norm * Math.PI));
        }
        flyoverLift[k] = Math.max(flyoverLift[k], deltaY * shaped);
      }
    }
  }

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    samples[i].point.y += flyoverLift[i];
  }
  // Smooth vertical profile gently across flyover ramps so girders & road deck stay kink-free
  for (let pass = 0; pass < 3; pass++) {
    const nextY = new Float32Array(SAMPLE_COUNT);
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT].point.y;
      const cur = samples[i].point.y;
      const next = samples[(i + 1) % SAMPLE_COUNT].point.y;
      nextY[i] = flyoverLift[i] > 0.05 ? prev * 0.22 + cur * 0.56 + next * 0.22 : cur;
    }
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      samples[i].point.y = nextY[i];
    }
  }
  const flyoverMask = new Uint8Array(SAMPLE_COUNT);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    if (flyoverLift[i] > 0.85) flyoverMask[i] = 1;
  }
  const isOnFlyover = (u: number) => {
    const idx = Math.floor((((u % 1) + 1) % 1) * SAMPLE_COUNT) % SAMPLE_COUNT;
    return flyoverMask[idx] === 1;
  };

  // Detect ANY remaining same-grade road overlap so curbs/sidewalks/guardrails/grass slopes NEVER slice asphalt!
  const suppressSide = new Uint8Array(SAMPLE_COUNT);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    if (flyoverMask[i]) continue;
    const pi = samples[i].point;
    for (let j = 0; j < SAMPLE_COUNT; j += 2) {
      const gap = Math.min(Math.abs(j - i), SAMPLE_COUNT - Math.abs(j - i));
      if (gap < 56) continue;
      const pj = samples[j].point;
      if (Math.abs(pi.y - pj.y) >= 4.4) continue;
      const d2 = (pi.x - pj.x) ** 2 + (pi.z - pj.z) ** 2;
      if (d2 < 25.5 * 25.5) {
        suppressSide[i] = 1;
        break;
      }
    }
  }
  // Helper: is world point too close to another (lower) road centerline? (prevents flyover piers on asphalt)
  const isClearOfLowerRoad = (x: number, z: number, excludeIdx: number, minDist = 11.2): boolean => {
    const m2 = minDist * minDist;
    for (let j = 0; j < SAMPLE_COUNT; j += 2) {
      const gap = Math.min(Math.abs(j - excludeIdx), SAMPLE_COUNT - Math.abs(j - excludeIdx));
      if (gap < 56) continue;
      const p = samples[j].point;
      if ((p.x - x) ** 2 + (p.z - z) ** 2 < m2) return false;
    }
    return true;
  };
  // Helper: verify building center AND all 4 rotated corners clear EVERY road & flyover span (+ extra margin under flyovers)
  const isFootprintClearOfAllRoads = (
    cx: number,
    cz: number,
    yaw: number,
    hw: number,
    hd: number,
    roadMargin = 12.6,
    flyoverMargin = 16.5,
  ): boolean => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const pts: [number, number][] = [
      [cx, cz],
      [cx + hw * cosY + hd * sinY, cz - hw * sinY + hd * cosY],
      [cx - hw * cosY + hd * sinY, cz + hw * sinY + hd * cosY],
      [cx + hw * cosY - hd * sinY, cz - hw * sinY - hd * cosY],
      [cx - hw * cosY - hd * sinY, cz + hw * sinY - hd * cosY],
    ];
    const r2 = roadMargin * roadMargin;
    const f2 = flyoverMargin * flyoverMargin;
    for (let j = 0; j < SAMPLE_COUNT; j += 2) {
      const p = samples[j].point;
      const minSq = flyoverMask[j] ? f2 : r2;
      for (let k = 0; k < pts.length; k++) {
        const dx = p.x - pts[k][0];
        const dz = p.z - pts[k][1];
        if (dx * dx + dz * dz < minSq) return false;
      }
    }
    return true;
  };

  // Recompute clean perpendicular right vectors, yaw, slope & cumulative arc length from smoothed samples
  const arcLen = new Float32Array(SAMPLE_COUNT + 1);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const cur = samples[i];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const dx = next.point.x - cur.point.x;
    const dy = next.point.y - cur.point.y;
    const dz = next.point.z - cur.point.z;
    const segLen = Math.hypot(dx, dz) || 1;
    arcLen[i + 1] = arcLen[i] + Math.hypot(dx, dy, dz);
    const tx = dx / segLen;
    const tz = dz / segLen;
    cur.tangent.set(tx, dy / segLen, tz).normalize();
    cur.right.set(-tz, 0, tx).normalize();
    cur.yaw = Math.atan2(tx, tz);
    cur.slope = THREE.MathUtils.clamp(dy / segLen, -0.14, 0.14);
  }
  const totalArcLen = Math.max(1, arcLen[SAMPLE_COUNT]);

  // Smooth slopes & right vectors 2 more passes so ribbon corners stay silky-smooth
  for (let pass = 0; pass < 3; pass++) {
    const smR: THREE.Vector3[] = [];
    const smS: number[] = [];
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
      const cur = samples[i];
      const next = samples[(i + 1) % SAMPLE_COUNT];
      smR.push(
        new THREE.Vector3()
          .addScaledVector(prev.right, 0.25)
          .addScaledVector(cur.right, 0.5)
          .addScaledVector(next.right, 0.25)
          .normalize(),
      );
      smS.push(prev.slope * 0.25 + cur.slope * 0.5 + next.slope * 0.25);
    }
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      samples[i].right.copy(smR[i]);
      samples[i].slope = smS[i];
    }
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

  // Segment-projected closest point (height-aware on Flyovers so bus never snaps to wrong level!)
  const findClosest = (x: number, z: number, preferY?: number) => {
    let bestIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += 2) {
      const p = samples[i].point;
      let score = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (preferY !== undefined) {
        const dy = Math.max(0, Math.abs(p.y - preferY) - 1.4);
        score += dy * dy * 28;
      }
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    for (let off = -4; off <= 4; off++) {
      const i = (bestIdx + off + SAMPLE_COUNT) % SAMPLE_COUNT;
      const p = samples[i].point;
      let score = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (preferY !== undefined) {
        const dy = Math.max(0, Math.abs(p.y - preferY) - 1.4);
        score += dy * dy * 28;
      }
      if (score < bestScore) {
        bestScore = score;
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

  // Compute safe river surface Y directly beneath the lowest point of the bridge span
  const bStartRaw = Math.floor(bU0 * SAMPLE_COUNT);
  const bEndRaw = Math.floor(bU1 * SAMPLE_COUNT);
  let bridgeMinY = Infinity;
  for (let i = bStartRaw; i <= bEndRaw; i++) {
    bridgeMinY = Math.min(bridgeMinY, samples[i % SAMPLE_COUNT].point.y);
  }
  const riverY = Math.max(-2.6, (Number.isFinite(bridgeMinY) ? bridgeMinY : 1.0) - 2.95);
  const bridgeMidSample = sampleAt((bU0 + bU1) / 2);
  const riverFwdX = Math.sin(bridgeMidSample.yaw);
  const riverFwdZ = Math.cos(bridgeMidSample.yaw);

  // Sculpted terrain height helper — ALWAYS hugs ground-level roads (ignores elevated flyover decks!)
  const terrainSampleStride = 2; // 480 crisp reference samples so underpass asphalt stays 100% clear
  const getTerrainY = (x: number, z: number): number => {
    let bestI = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += terrainSampleStride) {
      if (flyoverMask[i]) continue;
      const p = samples[i].point;
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestI = i;
      }
    }
    const dist = Math.sqrt(bestD2);
    const roadY = samples[bestI].point.y;
    const baseFlat = -0.52;
    const outerY = baseFlat + Math.sin(x * 0.011) * Math.cos(z * 0.013) * 0.45;
    // Wide depressed roadbed prevents diagonal terrain triangles from EVER poking over asphalt or underpasses
    let y: number;
    if (dist <= 16.5) {
      y = roadY - 0.72;
    } else if (dist >= 82) {
      y = outerY;
    } else {
      const t = (dist - 16.5) / (82 - 16.5);
      const sm = t * t * (3 - 2 * t);
      y = (roadY - 0.72) * (1 - sm) + outerY * sm;
    }

    // Carve smooth river channel perpendicular beneath bridge center (width ~64m)
    const alongBridge = (x - bridgeMidSample.point.x) * riverFwdX + (z - bridgeMidSample.point.z) * riverFwdZ;
    const absAlong = Math.abs(alongBridge);
    if (absAlong < 44) {
      const rt = Math.max(0, Math.min(1, (absAlong - 20) / 24));
      const rsm = rt * rt * (3 - 2 * rt);
      const bedY = riverY - 1.6;
      y = bedY * (1 - rsm) + y * rsm;
    }
    return y;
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

  const sunMat = new THREE.MeshBasicMaterial({ color: '#fff4cf', fog: false });
  sunMat.color.setRGB(2.4, 2.15, 1.55);
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(18, 16, 12),
    sunMat,
  );
  rootGroup.add(sunDisc);

  const sunShafts = createSunShaftRig();
  rootGroup.add(sunShafts.group);

  const moonMat = new THREE.MeshBasicMaterial({ color: '#dbeafe', fog: false });
  moonMat.color.setRGB(1.4, 1.55, 1.85);
  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(13, 16, 12),
    moonMat,
  );
  rootGroup.add(moonDisc);

  // --- 2. SCULPTED TERRAIN & TROPICAL RIAU VALLEY (PBR Normal + Roughness) ---
  const terrainMat = new THREE.MeshStandardMaterial({
    map: tex.grassMap,
    normalMap: tex.grassNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: tex.grassRoughness,
    color: route.mode === 'akap' ? '#497a3e' : '#578246',
    roughness: 0.94,
  });
  const groundGeo = new THREE.PlaneGeometry(1800, 1800, 168, 168);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position as THREE.BufferAttribute;
  // Precompute ground-level road bounding box for fast ETS2 road-cut clamping
  let rMinX = Infinity, rMaxX = -Infinity, rMinZ = Infinity, rMaxZ = -Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    if (flyoverMask[i]) continue;
    const p = samples[i].point;
    if (p.x < rMinX) rMinX = p.x;
    if (p.x > rMaxX) rMaxX = p.x;
    if (p.z < rMinZ) rMinZ = p.z;
    if (p.z > rMaxZ) rMaxZ = p.z;
  }
  rMinX -= 24; rMaxX += 24; rMinZ -= 24; rMaxZ += 24;

  const cutRadSq = 19.5 * 19.5;
  for (let i = 0; i < gPos.count; i++) {
    const vx = gPos.getX(i);
    const vz = gPos.getZ(i);
    let vy = getTerrainY(vx, vz);
    // ETS2 Road-Cut Guarantee: clamp EVERY terrain vertex within 19.5m of ANY ground-level road strictly below asphalt
    if (vx >= rMinX && vx <= rMaxX && vz >= rMinZ && vz <= rMaxZ) {
      let minAllowed = vy;
      for (let j = 0; j < SAMPLE_COUNT; j += 2) {
        if (flyoverMask[j]) continue;
        const p = samples[j].point;
        const dx = p.x - vx;
        const dz = p.z - vz;
        if (dx * dx + dz * dz < cutRadSq) {
          const capY = p.y - 0.85;
          if (capY < minAllowed) minAllowed = capY;
        }
      }
      vy = minAllowed;
    }
    gPos.setY(i, vy);
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, terrainMat);
  ground.receiveShadow = true;
  rootGroup.add(ground);

  // River passing perpendicularly beneath bridge center (Sungai Siak / Sungai Kampar)
  // Real-time planar Reflector on GPU blended beneath translucent normal-mapped water!
  let riverReflector: Reflector | null = null;
  if (!isSoftwareGl) {
    const reflGeo = new THREE.PlaneGeometry(920, 68);
    riverReflector = new Reflector(reflGeo, {
      clipBias: 0.004,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x6f96ad,
    });
    riverReflector.rotation.x = -Math.PI / 2;
    riverReflector.rotation.z = bridgeMidSample.yaw;
    riverReflector.position.set(bridgeMidSample.point.x, riverY - 0.04, bridgeMidSample.point.z);
    rootGroup.add(riverReflector);
  }

  const waterMaterial = new THREE.MeshPhysicalMaterial({
    map: tex.waterMap,
    normalMap: tex.waterNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    color: '#1b6d8e',
    roughness: 0.1,
    metalness: 0.28,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
    transparent: !isSoftwareGl,
    opacity: isSoftwareGl ? 1.0 : 0.56,
  });
  const riverGeo = new THREE.PlaneGeometry(920, 68);
  riverGeo.rotateX(-Math.PI / 2);
  const riverMesh = new THREE.Mesh(riverGeo, waterMaterial);
  riverMesh.rotation.y = bridgeMidSample.yaw;
  riverMesh.position.set(bridgeMidSample.point.x, riverY, bridgeMidSample.point.z);
  riverMesh.receiveShadow = true;
  rootGroup.add(riverMesh);

  // --- 3. ROAD RIBBON, 3D BLACK-WHITE CURBS, SIDEWALKS & EMBANKMENT ---
  // Safe vertex helper clamps inner-corner foldback so sharp turns never bow-tie or disappear!
  const buildRibbon = (
    offsetA: number,
    offsetB: number,
    yA: number,
    yB: number,
    material: THREE.Material,
    uvScaleV: number,
    useVertNormals = true,
    skipMask?: Uint8Array,
  ) => {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];

    const ptsA: THREE.Vector3[] = [];
    const ptsB: THREE.Vector3[] = [];
    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const s = samples[i % SAMPLE_COUNT];
      ptsA.push(new THREE.Vector3(s.point.x + s.right.x * offsetA, s.point.y + yA, s.point.z + s.right.z * offsetA));
      ptsB.push(new THREE.Vector3(s.point.x + s.right.x * offsetB, s.point.y + yB, s.point.z + s.right.z * offsetB));
    }

    // Clamp inner-corner inversions where tight curve radius < ribbon offset width
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const s = samples[i];
      const nextI = (i + 1) % SAMPLE_COUNT;
      const dAx = ptsA[nextI].x - ptsA[i].x;
      const dAz = ptsA[nextI].z - ptsA[i].z;
      if (dAx * s.tangent.x + dAz * s.tangent.z < 0.02) {
        ptsA[nextI].x = ptsA[i].x + s.tangent.x * 0.04;
        ptsA[nextI].z = ptsA[i].z + s.tangent.z * 0.04;
      }
      const dBx = ptsB[nextI].x - ptsB[i].x;
      const dBz = ptsB[nextI].z - ptsB[i].z;
      if (dBx * s.tangent.x + dBz * s.tangent.z < 0.02) {
        ptsB[nextI].x = ptsB[i].x + s.tangent.x * 0.04;
        ptsB[nextI].z = ptsB[i].z + s.tangent.z * 0.04;
      }
    }
    ptsA[SAMPLE_COUNT].copy(ptsA[0]);
    ptsB[SAMPLE_COUNT].copy(ptsB[0]);

    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      // Exact cumulative arc-length UV keeps lane stripes & curbs crisp around curves!
      const vCoord = (arcLen[i] / totalArcLen) * uvScaleV;
      pos.push(
        ptsA[i].x, ptsA[i].y, ptsA[i].z,
        ptsB[i].x, ptsB[i].y, ptsB[i].z,
      );
      uv.push(0, vCoord, 1, vCoord);
      if (i < SAMPLE_COUNT) {
        if (skipMask && (skipMask[i] || skipMask[(i + 1) % SAMPLE_COUNT])) continue;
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
  const roadUvV = Math.max(80, Math.round(totalArcLen / 15));
  const sidewalkUvV = Math.max(90, Math.round(totalArcLen / 9.5));
  const curbUvV = Math.max(110, Math.round(totalArcLen / 4.2));

  const roadMaterial = new THREE.MeshPhysicalMaterial({
    map: tex.roadMap,
    roughnessMap: tex.roadRoughness,
    normalMap: tex.roadNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.78,
    metalness: 0.08,
    clearcoat: 0.0,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const sidewalkMaterial = new THREE.MeshStandardMaterial({
    map: tex.sidewalkMap,
    normalMap: tex.sidewalkNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: tex.sidewalkRoughness,
    color: '#c9c4ba',
    roughness: 0.86,
  });

  const curbMaterial = new THREE.MeshStandardMaterial({
    map: tex.curbMap,
    normalMap: tex.curbNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.72,
  });

  const vergeMaterial = new THREE.MeshStandardMaterial({
    color: '#3f6a36',
    roughness: 0.96,
  });

  // Suppress grass embankments on BOTH overlapping grade crossings AND elevated Flyover spans!
  const noVergeMask = new Uint8Array(SAMPLE_COUNT);
  const notFlyoverMask = new Uint8Array(SAMPLE_COUNT);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    noVergeMask[i] = suppressSide[i] || flyoverMask[i] ? 1 : 0;
    notFlyoverMask[i] = flyoverMask[i] ? 0 : 1;
  }
  // ETS2 deep sealed grass embankment skirt prevents any hillside seam or gap beside road edges
  buildRibbon(-17.8, -11.4, -3.2, 0.02, vergeMaterial, sidewalkUvV, true, noVergeMask);
  buildRibbon(11.4, 17.8, 0.02, -3.2, vergeMaterial, sidewalkUvV, true, noVergeMask);

  // Sidewalks (skipped on BOTH grade-level crossings AND elevated Flyover decks so nothing floats outside parapets)
  buildRibbon(-11.4, -8.1, SIDEWALK_Y, SIDEWALK_Y, sidewalkMaterial, sidewalkUvV, true, noVergeMask);
  buildRibbon(8.1, 11.4, SIDEWALK_Y, SIDEWALK_Y, sidewalkMaterial, sidewalkUvV, true, noVergeMask);

  // Raised 3D painted black-and-white Indonesian road curbs (skipped cleanly across crossings & flyovers)
  buildRibbon(-8.16, -7.8, SIDEWALK_Y + 0.03, SIDEWALK_Y + 0.03, curbMaterial, curbUvV, true, noVergeMask);
  buildRibbon(-7.8, -7.75, SIDEWALK_Y + 0.03, ROAD_DECK_Y - 0.01, curbMaterial, curbUvV, true, noVergeMask);
  buildRibbon(7.75, 7.8, ROAD_DECK_Y - 0.01, SIDEWALK_Y + 0.03, curbMaterial, curbUvV, true, noVergeMask);
  buildRibbon(7.8, 8.16, SIDEWALK_Y + 0.03, SIDEWALK_Y + 0.03, curbMaterial, curbUvV, true, noVergeMask);

  // Flush concrete shoulder strips on Flyover decks sealing the gap between asphalt (±7.8m) and jersey parapets (±9.05m)
  const flyoverShoulderMat = new THREE.MeshStandardMaterial({ color: '#a8a29e', roughness: 0.82 });
  buildRibbon(-8.85, -7.78, ROAD_DECK_Y + 0.06, ROAD_DECK_Y + 0.06, flyoverShoulderMat, sidewalkUvV, true, notFlyoverMask);
  buildRibbon(7.78, 8.85, ROAD_DECK_Y + 0.06, ROAD_DECK_Y + 0.06, flyoverShoulderMat, sidewalkUvV, true, notFlyoverMask);

  // Crisp main asphalt road deck (single source of truth = ROAD_DECK_Y)
  buildRibbon(-7.8, 7.8, ROAD_DECK_Y, ROAD_DECK_Y, roadMaterial, roadUvV);

  // Solid concrete sub-base skirt beneath ground-level road deck (flyover uses its own 3D box-girder soffit)
  const underDeckMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
  buildRibbon(-11.4, 11.4, -0.35, -0.35, underDeckMat, sidewalkUvV, true, noVergeMask);

  // --- 4. ICONIC RIAU BRIDGE (Jembatan Siak IV / Sungai Kampar) & AKAP GUARDRAILS ---
  const bridgeMat = new THREE.MeshStandardMaterial({ color: '#b4aca0', roughness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#f5b700', roughness: 0.32, metalness: 0.52 });
  const cableMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.68 });
  const guardrailMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.36, metalness: 0.68 });
  const bStart = Math.floor(bU0 * SAMPLE_COUNT);
  const bEnd = Math.floor(bU1 * SAMPLE_COUNT);
  const bMid = Math.floor((bStart + bEnd) / 2);

  for (let i = bStart; i <= bEnd; i += 2) {
    const idx = i % SAMPLE_COUNT;
    const s = samples[idx];
    const nextS = samples[(i + 2) % SAMPLE_COUNT];
    const segLen = Math.hypot(nextS.point.x - s.point.x, nextS.point.z - s.point.z) + 0.35;
    const midPt = s.point.clone().lerp(nextS.point, 0.5);
    const pitch = -Math.atan(s.slope);
    if (!flyoverMask[idx]) {
      for (const sideMul of [-1, 1]) {
        const rx = midPt.x + s.right.x * sideMul * 10.95;
        const rz = midPt.z + s.right.z * sideMul * 10.95;
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.35, segLen), bridgeMat);
        parapet.position.set(rx, midPt.y + 0.65, rz);
        parapet.rotation.order = 'YXZ';
        parapet.rotation.set(pitch, s.yaw, 0);
        rootGroup.add(parapet);
      }
    }
    if (i % 12 === 0 && i > bStart + 4 && i < bEnd - 4 && isClearOfLowerRoad(s.point.x, s.point.z, idx, 14.0)) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(20.5, 18, 2.6), bridgeMat);
      pier.position.set(s.point.x, s.point.y - 9.0, s.point.z);
      pier.rotation.y = s.yaw;
      rootGroup.add(pier);
    }
  }

  // Sleek steel W-beam highway guardrails (NEVER across bridges, POIs, or overlapping road asphalt!)
  if (route.mode === 'akap') {
    const postGeo = new THREE.BoxGeometry(0.14, 0.95, 0.14);
    for (let i = 0; i < SAMPLE_COUNT; i += 6) {
      const u = i / SAMPLE_COUNT;
      if (isOnBridge(u) || flyoverMask[i] || suppressSide[i] || suppressSide[(i + 6) % SAMPLE_COUNT]) continue;
      const nearPoi = route.pois.some((p) => {
        const d = Math.abs(p.u - u);
        return d < 0.05 || d > 0.95;
      });
      if (nearPoi) continue;
      const s = samples[i];
      if (s.point.y < 1.35) continue;
      const nextS = samples[(i + 6) % SAMPLE_COUNT];
      const segLen = Math.hypot(nextS.point.x - s.point.x, nextS.point.z - s.point.z) + 0.15;
      const midPt = s.point.clone().lerp(nextS.point, 0.5);
      const pitch = -Math.atan(s.slope);
      for (const sideMul of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, segLen), guardrailMat);
        rail.position.set(
          midPt.x + s.right.x * sideMul * 11.2,
          midPt.y + 0.68,
          midPt.z + s.right.z * sideMul * 11.2,
        );
        rail.rotation.order = 'YXZ';
        rail.rotation.set(pitch, s.yaw, 0);
        rootGroup.add(rail);
        const post = new THREE.Mesh(postGeo, bridgeMat);
        post.position.set(
          s.point.x + s.right.x * sideMul * 11.25,
          s.point.y + 0.35,
          s.point.z + s.right.z * sideMul * 11.25,
        );
        post.rotation.y = s.yaw;
        rootGroup.add(post);
      }
    }
  }

  // --- REAL 3D FLYOVER BOX-GIRDER PARAPETS, REFLECTORS & TERRAIN-GROUNDED PIERS ---
  const flyoverConcreteMat = new THREE.MeshStandardMaterial({ color: '#c4bfb5', roughness: 0.78 });
  const flyoverStripeMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });
  const flyoverUnitPierGeo = new THREE.CylinderGeometry(0.92, 1.08, 1, 12);
  const addGroundedPier = (px: number, pz: number, deckY: number) => {
    const baseY = getTerrainY(px, pz) - 0.9;
    const topY = deckY - 0.72;
    const height = Math.max(1.8, topY - baseY);
    const pier = new THREE.Mesh(flyoverUnitPierGeo, flyoverConcreteMat);
    pier.scale.y = height;
    pier.position.set(px, (topY + baseY) * 0.5, pz);
    rootGroup.add(pier);
  };
  for (let i = 0; i < SAMPLE_COUNT; i += 2) {
    if (!flyoverMask[i]) continue;
    const s = samples[i];
    const nextS = samples[(i + 2) % SAMPLE_COUNT];
    const dx = nextS.point.x - s.point.x;
    const dy = nextS.point.y - s.point.y;
    const dz = nextS.point.z - s.point.z;
    const horizLen = Math.hypot(dx, dz) || 1;
    const segLen = Math.hypot(dx, dy, dz) + 0.35;
    const midPt = s.point.clone().lerp(nextS.point, 0.5);
    const pitch = -Math.atan2(dy, horizLen);
    // Monolithic concrete box-girder flush directly under road asphalt (top = midPt.y - 0.02, bottom = midPt.y - 0.86)
    const girder = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.84, segLen), flyoverConcreteMat);
    girder.position.set(midPt.x, midPt.y - 0.44, midPt.z);
    girder.rotation.order = 'YXZ';
    girder.rotation.set(pitch, s.yaw, 0);
    rootGroup.add(girder);
    // Jersey concrete parapets + amber chevron rail flush along box-girder edges (±9.05m)
    for (const sideMul of [-1, 1]) {
      const rx = midPt.x + s.right.x * sideMul * 9.05;
      const rz = midPt.z + s.right.z * sideMul * 9.05;
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.15, segLen), flyoverConcreteMat);
      parapet.position.set(rx, midPt.y + 0.52, rz);
      parapet.rotation.order = 'YXZ';
      parapet.rotation.set(pitch, s.yaw, 0);
      rootGroup.add(parapet);
      if (i % 6 === 0) {
        const ref = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 1.2), flyoverStripeMat);
        ref.position.set(rx, midPt.y + 1.1, rz);
        ref.rotation.order = 'YXZ';
        ref.rotation.set(pitch, s.yaw, 0);
        rootGroup.add(ref);
      }
    }
    // Piers placed cleanly on center OR straddling portal bent cleanly outside lower road sidewalk
    if (i % 14 === 0 && flyoverLift[i] > 2.2) {
      if (isClearOfLowerRoad(s.point.x, s.point.z, i, 12.6)) {
        addGroundedPier(s.point.x, s.point.z, s.point.y);
      } else {
        const leftX = s.point.x - s.right.x * 13.0;
        const leftZ = s.point.z - s.right.z * 13.0;
        const rightX = s.point.x + s.right.x * 13.0;
        const rightZ = s.point.z + s.right.z * 13.0;
        const leftOk = isClearOfLowerRoad(leftX, leftZ, i, 10.6);
        const rightOk = isClearOfLowerRoad(rightX, rightZ, i, 10.6);
        if (leftOk) addGroundedPier(leftX, leftZ, s.point.y);
        if (rightOk) addGroundedPier(rightX, rightZ, s.point.y);
        if (leftOk && rightOk) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(27.6, 0.56, 1.5), flyoverConcreteMat);
          cap.position.set(s.point.x, s.point.y - 1.02, s.point.z);
          cap.rotation.y = s.yaw;
          rootGroup.add(cap);
        }
      }
    }
  }
  const pylonS = samples[bMid % SAMPLE_COUNT];
  const pylonG = new THREE.Group();
  pylonG.position.copy(pylonS.point);
  pylonG.rotation.y = pylonS.yaw;
  const colliders: SolidCollider[] = [];
  const streamItems: StreamItem[] = [];
  const roadBranches: RoadBranch[] = [];
  const landmarks: LandmarkMeta[] = [];
  const registerStream = (obj: THREE.Object3D, x: number, z: number, radius: number) => {
    streamItems.push({ obj, x, z, maxDistSq: radius * radius });
  };
  const addColliderLocal = (
    originX: number,
    originZ: number,
    yaw: number,
    lx: number,
    lz: number,
    hw: number,
    hd: number,
    label: string,
  ) => {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const wx = originX + lx * cosY + lz * sinY;
    const wz = originZ - lx * sinY + lz * cosY;
    colliders.push({ x: wx, z: wz, yaw, hw, hd, label });
  };

  for (const sx of [-10.4, 10.4]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.5, 36, 1.8), steelMat);
    leg.position.set(sx, 17, 0);
    leg.rotation.z = sx > 0 ? 0.14 : -0.14;
    leg.castShadow = true;
    pylonG.add(leg);
    addColliderLocal(pylonS.point.x, pylonS.point.z, pylonS.yaw, sx, 0, 0.9, 1.0, 'Pilar Jembatan');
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
  // Twin octagonal viewing-deck crown pods atop Jembatan Tengku Agung Sultanah Latifah pylons
  const podGoldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.25, metalness: 0.8 });
  const podGlassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.12, metalness: 0.72 });
  for (const sx of [-7.9, 7.9]) {
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.7, 2.4, 8), steelMat);
    deck.position.set(sx, 36.2, 0);
    const glassBand = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.22, 1.15, 8), podGlassMat);
    glassBand.position.set(sx, 36.6, 0);
    const dome = new THREE.Mesh(new THREE.ConeGeometry(2.35, 3.2, 8), podGoldMat);
    dome.position.set(sx, 39.0, 0);
    pylonG.add(deck, glassBand, dome);
  }
  rootGroup.add(pylonG);

  // --- 5. BUILDINGS (RUKO / MELAYU / MODERN OFFICES) & TROPICAL TREES ---
  const facadeMaterials: THREE.MeshStandardMaterial[] = [
    new THREE.MeshStandardMaterial({
      map: tex.facadeOldTown.map,
      normalMap: tex.facadeOldTown.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.facadeOldTown.roughnessMap,
      emissive: new THREE.Color('#ffbe66'),
      emissiveMap: tex.facadeOldTown.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.88,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeStation.map,
      normalMap: tex.facadeStation.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: tex.facadeStation.roughnessMap,
      emissive: new THREE.Color('#ffd38a'),
      emissiveMap: tex.facadeStation.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.82,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeRiver.map,
      normalMap: tex.facadeRiver.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.facadeRiver.roughnessMap,
      emissive: new THREE.Color('#ffe0a3'),
      emissiveMap: tex.facadeRiver.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.72,
      metalness: 0.16,
    }),
    new THREE.MeshStandardMaterial({
      map: tex.facadeCathedral.map,
      normalMap: tex.facadeCathedral.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: tex.facadeCathedral.roughnessMap,
      emissive: new THREE.Color('#ffcb77'),
      emissiveMap: tex.facadeCathedral.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.86,
    }),
  ];

  const roofTerracotta = new THREE.MeshStandardMaterial({
    map: tex.roofTileMap,
    normalMap: tex.roofNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: tex.roofRoughness,
    color: '#9c3f2e',
    roughness: 0.82,
  });
  const roofGreen = new THREE.MeshStandardMaterial({ color: '#1a5646', roughness: 0.58, metalness: 0.25 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.86 });
  const parapetMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
  const acBoxMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.4 });
  const bldgMats: BuildingMaterials = {
    facades: facadeMaterials,
    roofTerracotta,
    roofGreen,
    plinth: plinthMat,
    parapet: parapetMat,
    glass: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.14, metalness: 0.72 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.65 }),
    concrete: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.82 }),
    solar: new THREE.MeshStandardMaterial({ color: '#0c4a6e', roughness: 0.2, metalness: 0.85 }),
    greenery: new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.88 }),
  };

  const palmTransforms: { x: number; y: number; z: number; s: number }[] = [];
  const shadeTransforms: { x: number; y: number; z: number; s: number }[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i += 12) {
    const u = i / SAMPLE_COUNT;
    if (isOnBridge(u) || flyoverMask[i]) continue;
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

      const terrainY = getTerrainY(bx, bz);
      const baseY = terrainY;
      const isTree = route.mode === 'akap' ? i % 3 !== 0 : i % 4 === 0;
      if (isTree) {
        if (!isFootprintClearOfAllRoads(bx, bz, 0, 1.5, 1.5, 14.5, 17.5)) continue;
        const sc = 0.92 + (i % 4) * 0.13;
        if (route.mode === 'akap' || i % 2 === 0) palmTransforms.push({ x: bx, y: baseY - 0.15, z: bz, s: sc });
        else shadeTransforms.push({ x: bx, y: baseY - 0.15, z: bz, s: sc });
        continue;
      }

      const dIdx = Math.floor(i / 12) + (sideMul > 0 ? 7 : 0);
      const w = 9 + ((i * 7) % 6);
      const d = 8.5 + ((i * 11) % 4);
      const h = route.mode === 'kota' ? 10.5 + ((i * 13) % 14) : 7.2 + ((i * 7) % 5);
      // Verify ENTIRE building footprint (center + 4 rotated corners) clears every ground road AND flyover!
      if (!isFootprintClearOfAllRoads(bx, bz, s.yaw, w * 0.5 + 0.8, d * 0.5 + 0.8, 13.0, 17.5)) continue;

      const g = buildCatalogBuilding(dIdx, w, h, d, bldgMats);
      // ALWAYS anchor buildings to actual terrainY (never lift 6m into the sky next to a flyover/bridge!)
      g.position.set(bx, baseY, bz);
      g.rotation.y = s.yaw;
      rootGroup.add(g);
      registerStream(g, bx, bz, 240);
      colliders.push({ x: bx, z: bz, yaw: s.yaw, hw: w / 2 + 0.25, hd: d / 2 + 0.25, label: 'Bangunan' });
    }
  }

  // --- 5B. BRANCHING ROAD NETWORK: JALAN KECIL & GANG SEMPIT ---
  const smallAsphaltMat = new THREE.MeshStandardMaterial({
    color: '#343a44',
    roughness: 0.88,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const laneDashMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
  const alleyConcreteMat = new THREE.MeshStandardMaterial({ color: '#5b616b', roughness: 0.92 });
  const houseWalls = [
    new THREE.MeshStandardMaterial({ color: '#f1e7d5', roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: '#d9e6df', roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: '#e8d8c5', roughness: 0.84 }),
    new THREE.MeshStandardMaterial({ color: '#dce4ef', roughness: 0.82 }),
  ];
  const gangPoleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.6 });
  const gangBulbMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });

  const branchStep = route.mode === 'kota' ? 44 : 68;
  for (let i = 24; i < SAMPLE_COUNT - 20; i += branchStep) {
    const u = i / SAMPLE_COUNT;
    if (isOnBridge(u)) continue;
    const nearPoi = route.pois.some((p) => {
      const d = Math.abs(p.u - u);
      return d < 0.06 || d > 0.94;
    });
    if (nearPoi) continue;

    const s = samples[i];
    const sideMul: 1 | -1 = (Math.floor(i / branchStep) % 2 === 0) ? 1 : -1;
    if (flyoverMask[i] || suppressSide[i]) continue;
    const isAlley = (Math.floor(i / branchStep) % 3 === 1);
    const branchW = isAlley ? 3.8 : 7.0;
    const branchLen = isAlley ? 34 + (i % 14) : 48 + (i % 22);

    const outX = s.right.x * sideMul;
    const outZ = s.right.z * sideMul;
    const startX = s.point.x + outX * 7.85;
    const startZ = s.point.z + outZ * 7.85;
    const midX = startX + outX * (branchLen * 0.55);
    const midZ = startZ + outZ * (branchLen * 0.55);
    const endX = startX + outX * (branchLen + 8);
    const endZ = startZ + outZ * (branchLen + 8);

    // Ensure side street / gang never slices through another curve OR juts off a high embankment
    if (
      findClosest(midX, midZ).distSq < 460 ||
      findClosest(endX, endZ).distSq < 520 ||
      Math.abs(s.point.y - getTerrainY(midX, midZ)) > 2.2
    ) {
      continue;
    }

    const branchYaw = Math.atan2(outX, outZ);
    const baseY = Math.max(-0.26, s.point.y);
    const bg = new THREE.Group();
    bg.position.set(startX, baseY, startZ);
    bg.rotation.y = branchYaw;

    // Gentle apron bridging main sidewalk (y=SIDEWALK_Y) cleanly to flat side road (zero lip/poke!)
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(branchW + 1.2, 2.8, 3.8),
      isAlley ? alleyConcreteMat : smallAsphaltMat,
    );
    apron.position.set(0, SIDEWALK_Y - 1.4, 1.85);
    apron.receiveShadow = true;
    bg.add(apron);

    // Main branching road / gang slab with solid embankment reaching deep into terrain
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(branchW, 3.2, branchLen),
      isAlley ? alleyConcreteMat : smallAsphaltMat,
    );
    slab.position.set(0, SIDEWALK_Y - 1.6, 3.6 + branchLen * 0.5);
    slab.receiveShadow = true;
    bg.add(slab);

    if (!isAlley) {
      // Narrow concrete sidewalks & dashed center stripe for jalan kecil
      for (const sx of [-1, 1]) {
        const sw = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 3.28, branchLen),
          sidewalkMaterial,
        );
        sw.position.set(sx * (branchW * 0.5 + 0.75), SIDEWALK_Y - 1.56, 3.6 + branchLen * 0.5);
        sw.receiveShadow = true;
        bg.add(sw);
      }
      for (let dz = 6.5; dz < branchLen + 1; dz += 6.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 2.8), laneDashMat);
        dash.position.set(0, SIDEWALK_Y + 0.015, dz);
        bg.add(dash);
      }
      // Subtle intersection white stop line
      const stopLine = new THREE.Mesh(new THREE.BoxGeometry(branchW - 0.8, 0.025, 0.35), laneDashMat);
      stopLine.position.set(0, SIDEWALK_Y + 0.015, 4.1);
      bg.add(stopLine);
    }

    // Roadside houses / compact warung flanking the jalan kecil or gang
    const houseStep = isAlley ? 10.5 : 13.5;
    for (let hz = 10.5; hz < branchLen - 2; hz += houseStep) {
      for (const hs of [-1, 1]) {
        const hW = isAlley ? 5.2 : 6.8;
        const hD = isAlley ? 6.4 : 7.8;
        const hH = isAlley ? 3.8 + ((i + Math.round(hz)) % 3) * 0.9 : 4.8 + ((i + Math.round(hz)) % 3) * 1.4;
        const hx = hs * (branchW * 0.5 + (isAlley ? 3.2 : 5.4));
        const wx = startX + hx * Math.cos(branchYaw) + hz * Math.sin(branchYaw);
        const wz = startZ - hx * Math.sin(branchYaw) + hz * Math.cos(branchYaw);
        // Check ALL 4 rotated corners so side-street houses NEVER poke into any main road or flyover!
        if (!isFootprintClearOfAllRoads(wx, wz, branchYaw, hW * 0.5 + 0.8, hD * 0.5 + 0.8, 13.0, 17.5)) continue;

        const wMat = houseWalls[(i + Math.round(hz) + (hs > 0 ? 1 : 0)) % houseWalls.length];
        const house = new THREE.Mesh(new THREE.BoxGeometry(hW, hH, hD), wMat);
        house.position.set(hx, hH * 0.5 + 0.05, hz);
        house.receiveShadow = true;
        bg.add(house);

        const hRoof = new THREE.Mesh(
          new THREE.ConeGeometry(Math.max(hW, hD) * 0.76, isAlley ? 2.1 : 2.6, 4),
          (Math.round(hz) + i) % 2 === 0 ? roofTerracotta : roofGreen,
        );
        hRoof.position.set(hx, hH + (isAlley ? 1.05 : 1.3), hz);
        hRoof.rotation.y = Math.PI / 4;
        bg.add(hRoof);

        addColliderLocal(startX, startZ, branchYaw, hx, hz, hW * 0.5 + 0.15, hD * 0.5 + 0.15, isAlley ? 'Rumah Gang' : 'Bangunan Jalan Kecil');
      }
      // Small street lamp along the alley/side street
      const lp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 6), gangPoleMat);
      lp.position.set(branchW * 0.5 + 0.35, 2.2, hz - 2);
      const lb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.25), gangBulbMat);
      lb.position.set(branchW * 0.5 + 0.1, 4.35, hz - 2);
      bg.add(lp, lb);
    }

    rootGroup.add(bg);
    registerStream(bg, midX, midZ, isAlley ? 160 : 225);
    roadBranches.push({
      x1: s.point.x + outX * 7.6,
      z1: s.point.z + outZ * 7.6,
      x2: startX + outX * (branchLen + 3),
      z2: startZ + outZ * (branchLen + 3),
      kind: isAlley ? 'gang' : 'jalan',
    });
  }

  // --- 5C. ICONIC RIAU MONUMENTS & GOVERNMENT OFFICES ---
  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.24, metalness: 0.86 });
  const marbleMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.42, metalness: 0.08 });
  const plazaMat = new THREE.MeshStandardMaterial({ color: '#d6d3cb', roughness: 0.78 });
  const emeraldMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.34, metalness: 0.35 });
  const mosqueDomeMat = new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.28, metalness: 0.42 });
  const officeGlassMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.12, metalness: 0.76 });
  const flagWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 });
  const flagRedMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 });
  const fountainWaterMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.12, metalness: 0.3 });

  const makeFlagpole = (x: number, z: number) => {
    const fg = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 10.5, 6), parapetMat);
    pole.position.y = 5.25;
    const redPart = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.05), flagRedMat);
    redPart.position.set(1.1, 9.85, 0);
    const whitePart = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.65, 0.05), flagWhiteMat);
    whitePart.position.set(1.1, 9.2, 0);
    fg.add(pole, redPart, whitePart);
    fg.position.set(x, 0, z);
    return fg;
  };

  type LandmarkSpec = {
    name: string;
    uPref: number;
    color: string;
    hw: number;
    hd: number;
    build: () => THREE.Group;
  };

  const melayuYellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.42, metalness: 0.14 });
  const terracottaBrickMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.9 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.85 });
  const creamUmbrellaMat = new THREE.MeshStandardMaterial({ color: '#fefce8', roughness: 0.55 });

  const landmarkSpecs: LandmarkSpec[] = [
    {
      name: 'Tugu Zapin',
      uPref: 0.08,
      color: '#eab308',
      hw: 7.2,
      hd: 7.2,
      build: () => {
        const g = new THREE.Group();
        const plaza = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.5, 0.45, 24), plazaMat);
        plaza.position.y = 0.22;
        plaza.receiveShadow = true;
        g.add(plaza);
        const basinRim = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.55, 8, 28), marbleMat);
        basinRim.rotation.x = Math.PI / 2;
        basinRim.position.y = 0.65;
        g.add(basinRim);
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(6.9, 6.9, 0.35, 24), fountainWaterMat);
        pool.position.y = 0.45;
        g.add(pool);
        const ped1 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 2.2, 8), marbleMat);
        ped1.position.y = 1.4;
        ped1.castShadow = true;
        const ped2 = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 3.0, 2.6, 8), emeraldMat);
        ped2.position.y = 3.6;
        g.add(ped1, ped2);
        // Twin soaring gilded Zapin Malay dance ribbons
        for (let k = 0; k < 2; k++) {
          const arc = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.46, 10, 28, Math.PI * 1.18), goldMat);
          arc.position.set(0, 9.2, 0);
          arc.rotation.y = k * Math.PI + 0.4;
          arc.rotation.z = -0.35;
          arc.scale.set(0.72, 1.32, 0.72);
          arc.castShadow = true;
          g.add(arc);
        }
        const crown = new THREE.Mesh(new THREE.OctahedronGeometry(1.4, 1), goldMat);
        crown.position.y = 16.5;
        g.add(crown);
        return g;
      },
    },
    {
      name: 'Istana Siak Sri Indrapura',
      uPref: 0.21,
      color: '#eab308',
      hw: 12.5,
      hd: 10.5,
      build: () => {
        const g = new THREE.Group();
        const terrace = new THREE.Mesh(new THREE.BoxGeometry(28, 1.2, 23), plazaMat);
        terrace.position.y = 0.6;
        g.add(terrace);
        // Iconic Melayu yellow palace body
        const hall = new THREE.Mesh(new THREE.BoxGeometry(21, 9.2, 15.5), melayuYellowMat);
        hall.position.y = 5.6;
        hall.castShadow = true;
        g.add(hall);
        const upper = new THREE.Mesh(new THREE.BoxGeometry(19.5, 4.2, 14), marbleMat);
        upper.position.y = 12.2;
        g.add(upper);
        // Moorish arched veranda pillars
        for (let px = -8; px <= 8; px += 4) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 9.2, 10), marbleMat);
          col.position.set(px, 5.6, 8.2);
          g.add(col);
        }
        // Central Moorish dome + finial
        const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), goldMat);
        dome.position.y = 14.3;
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.26, 3.6, 8), goldMat);
        spire.position.y = 20.0;
        g.add(dome, spire);
        // 4 Corner turrets with Garuda/eagle gold finials
        for (const sx of [-10.2, 10.2]) {
          for (const sz of [-7.4, 7.4]) {
            const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.65, 13.5, 8), melayuYellowMat);
            turret.position.set(sx, 7.6, sz);
            const tDome = new THREE.Mesh(new THREE.ConeGeometry(1.65, 3.2, 8), goldMat);
            tDome.position.set(sx, 15.8, sz);
            const eagle = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), goldMat);
            eagle.position.set(sx, 17.8, sz);
            g.add(turret, tDome, eagle);
          }
        }
        return g;
      },
    },
    {
      name: 'Kantor Gubernur Riau',
      uPref: 0.34,
      color: '#10b981',
      hw: 11.5,
      hd: 15.5,
      build: () => {
        const g = new THREE.Group();
        const plaza = new THREE.Mesh(new THREE.BoxGeometry(27, 0.45, 36), plazaMat);
        plaza.position.y = 0.22;
        plaza.receiveShadow = true;
        g.add(plaza);
        const hall = new THREE.Mesh(new THREE.BoxGeometry(19, 11.5, 29), marbleMat);
        hall.position.y = 6.0;
        hall.castShadow = true;
        hall.receiveShadow = true;
        g.add(hall);
        const windowBand = new THREE.Mesh(new THREE.BoxGeometry(19.3, 6.2, 24.5), officeGlassMat);
        windowBand.position.y = 6.8;
        g.add(windowBand);
        for (const pz of [-9, -5.5, -2, 2, 5.5, 9]) {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 11.5, 10), marbleMat);
          col.position.set(10.8, 6.0, pz);
          g.add(col);
        }
        const roof = new THREE.Mesh(new THREE.ConeGeometry(18.5, 7.2, 4), emeraldMat);
        roof.position.y = 15.2;
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(0.9, 1, 1.38);
        roof.castShadow = true;
        g.add(roof);
        for (const sz of [-11.5, 11.5]) {
          const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 0.35), goldMat);
          s1.position.set(0, 18.8, sz);
          s1.rotation.z = 0.45;
          const s2 = s1.clone();
          s2.rotation.z = -0.45;
          g.add(s1, s2);
        }
        g.add(makeFlagpole(12.2, -4.5), makeFlagpole(12.2, 4.5));
        return g;
      },
    },
    {
      name: 'Masjid Agung An-Nur',
      uPref: 0.47,
      color: '#059669',
      hw: 13.5,
      hd: 15.5,
      build: () => {
        const g = new THREE.Group();
        const plaza = new THREE.Mesh(new THREE.BoxGeometry(31, 0.5, 38), plazaMat);
        plaza.position.y = 0.25;
        plaza.receiveShadow = true;
        g.add(plaza);
        // Front Taj-Mahal-inspired reflection pool
        const reflectPool = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.28, 11.5), fountainWaterMat);
        reflectPool.position.set(0, 0.52, 13.2);
        g.add(reflectPool);
        // 4 Giant Nabawi hydraulic plaza umbrellas
        for (const ux of [-8.8, 8.8]) {
          for (const uz of [11.2, 15.8]) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 6.2, 8), marbleMat);
            pole.position.set(ux, 3.4, uz);
            const canopy = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.4, 4), creamUmbrellaMat);
            canopy.position.set(ux, 6.7, uz);
            canopy.rotation.y = Math.PI / 4;
            g.add(pole, canopy);
          }
        }
        const body = new THREE.Mesh(new THREE.BoxGeometry(22, 10.5, 22), marbleMat);
        body.position.set(0, 5.5, -2.5);
        body.castShadow = true;
        g.add(body);
        const trimBand = new THREE.Mesh(new THREE.BoxGeometry(22.4, 1.1, 22.4), goldMat);
        trimBand.position.set(0, 10.6, -2.5);
        g.add(trimBand);
        const mainDome = new THREE.Mesh(new THREE.SphereGeometry(6.8, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), mosqueDomeMat);
        mainDome.position.set(0, 10.8, -2.5);
        mainDome.castShadow = true;
        g.add(mainDome);
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 4.2, 8), goldMat);
        spire.position.set(0, 18.8, -2.5);
        g.add(spire);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const sd = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mosqueDomeMat);
            sd.position.set(sx * 7.2, 10.8, sz * 7.2 - 2.5);
            g.add(sd);
            const min = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.25, 26, 10), marbleMat);
            min.position.set(sx * 12.2, 13.0, sz * 12.2 - 2.5);
            min.castShadow = true;
            const bal = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.25, 0.9, 10), goldMat);
            bal.position.set(sx * 12.2, 22.5, sz * 12.2 - 2.5);
            const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 4.2, 10), mosqueDomeMat);
            cap.position.set(sx * 12.2, 28.0, sz * 12.2 - 2.5);
            g.add(min, bal, cap);
          }
        }
        return g;
      },
    },
    {
      name: 'Candi Muara Takus',
      uPref: 0.6,
      color: '#b45309',
      hw: 11.5,
      hd: 11.5,
      build: () => {
        const g = new THREE.Group();
        const baseYard = new THREE.Mesh(new THREE.BoxGeometry(25, 0.8, 25), plazaMat);
        baseYard.position.y = 0.4;
        g.add(baseYard);
        // Stepped red-brick sandstone base terraces
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(16.5, 2.8, 16.5), terracottaBrickMat);
        t1.position.y = 2.0;
        const t2 = new THREE.Mesh(new THREE.BoxGeometry(12.2, 2.4, 12.2), terracottaBrickMat);
        t2.position.y = 4.6;
        const t3 = new THREE.Mesh(new THREE.BoxGeometry(8.4, 2.0, 8.4), terracottaBrickMat);
        t3.position.y = 6.8;
        // Iconic tall cylindrical Mahligai stupa
        const lotus = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.2, 1.6, 16), terracottaBrickMat);
        lotus.position.y = 8.6;
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.0, 11.2, 16), terracottaBrickMat);
        tower.position.y = 14.8;
        tower.castShadow = true;
        const cap = new THREE.Mesh(new THREE.SphereGeometry(2.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65), terracottaBrickMat);
        cap.position.y = 20.2;
        const finial = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.8, 10), goldMat);
        finial.position.y = 23.0;
        // Entrance staircase
        const stair = new THREE.Mesh(new THREE.BoxGeometry(3.6, 4.2, 5.2), terracottaBrickMat);
        stair.position.set(0, 2.4, 9.2);
        g.add(t1, t2, t3, lotus, tower, cap, finial, stair);
        return g;
      },
    },
    {
      name: 'Pustaka Soeman HS',
      uPref: 0.72,
      color: '#f59e0b',
      hw: 10.5,
      hd: 12.5,
      build: () => {
        const g = new THREE.Group();
        const podium = new THREE.Mesh(new THREE.BoxGeometry(24, 1.4, 28), plazaMat);
        podium.position.y = 0.7;
        podium.receiveShadow = true;
        g.add(podium);
        const core = new THREE.Mesh(new THREE.BoxGeometry(11.5, 13.5, 17.5), officeGlassMat);
        core.position.y = 8.0;
        core.castShadow = true;
        g.add(core);
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.2, 21.5), marbleMat);
          wing.position.set(side * 5.8, 16.5, 0);
          wing.rotation.z = side * 0.42;
          wing.castShadow = true;
          const trim = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.45, 22.0), goldMat);
          trim.position.set(side * 5.8, 17.15, 0);
          trim.rotation.z = side * 0.42;
          g.add(wing, trim);
        }
        for (let rz = -7; rz <= 7; rz += 3.5) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(12.2, 13.6, 0.35), goldMat);
          rib.position.set(0, 8.0, rz);
          g.add(rib);
        }
        return g;
      },
    },
    {
      name: 'Balai Adat Melayu Riau',
      uPref: 0.84,
      color: '#d97706',
      hw: 11.0,
      hd: 13.5,
      build: () => {
        const g = new THREE.Group();
        const yard = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 29), plazaMat);
        yard.position.y = 0.22;
        g.add(yard);
        // Traditional Selaso Jatuh Kembar stilt pillars
        for (let sx = -7; sx <= 7; sx += 3.5) {
          for (let sz = -9; sz <= 9; sz += 4.5) {
            const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 3.8, 8), woodDarkMat);
            stilt.position.set(sx, 2.0, sz);
            g.add(stilt);
          }
        }
        // Main elevated carved timber hall
        const floor = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.8, 22), woodDarkMat);
        floor.position.y = 3.9;
        const body = new THREE.Mesh(new THREE.BoxGeometry(15.5, 6.2, 19.5), melayuYellowMat);
        body.position.y = 7.4;
        body.castShadow = true;
        const goldBand = new THREE.Mesh(new THREE.BoxGeometry(15.9, 0.65, 19.9), goldMat);
        goldBand.position.y = 4.6;
        // Front porch grand staircase
        const stairs = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.8, 4.4), woodDarkMat);
        stairs.position.set(0, 1.9, 12.2);
        // Layered emerald Malay pitched roof + crossed Selembayung ornaments
        const roof = new THREE.Mesh(new THREE.ConeGeometry(14.5, 6.8, 4), emeraldMat);
        roof.position.y = 13.8;
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(0.88, 1, 1.15);
        g.add(floor, body, goldBand, stairs, roof);
        for (const sz of [-9.4, 9.4]) {
          const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.32), goldMat);
          s1.position.set(0, 17.5, sz);
          s1.rotation.z = 0.48;
          const s2 = s1.clone();
          s2.rotation.z = -0.48;
          g.add(s1, s2);
        }
        return g;
      },
    },
    {
      name: 'Menara Dang Merdu',
      uPref: 0.93,
      color: '#0ea5e9',
      hw: 9.5,
      hd: 9.5,
      build: () => {
        const g = new THREE.Group();
        const podium = new THREE.Mesh(new THREE.BoxGeometry(21, 5.2, 21), plazaMat);
        podium.position.y = 2.6;
        podium.receiveShadow = true;
        g.add(podium);
        const tower = new THREE.Mesh(new THREE.BoxGeometry(12.2, 42, 12.2), officeGlassMat);
        tower.position.y = 26.0;
        tower.castShadow = true;
        g.add(tower);
        for (let fy = 9; fy <= 45; fy += 6) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.65, 12.6), parapetMat);
          band.position.y = fy;
          g.add(band);
        }
        const crown = new THREE.Mesh(new THREE.BoxGeometry(12.8, 4.6, 12.8), goldMat);
        crown.position.y = 48.2;
        crown.rotation.z = 0.22;
        g.add(crown);
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.45, 9, 8), goldMat);
        spire.position.y = 54.0;
        g.add(spire);
        return g;
      },
    },
  ];

  landmarkSpecs.forEach((spec, idx) => {
    // Search around preferred u and outward offsets so landmarks sit safely beside the road with zero overlap
    let placed = false;
    for (let attempt = 0; attempt < 24 && !placed; attempt++) {
      const uTry = ((spec.uPref + (attempt % 2 === 0 ? 1 : -1) * Math.floor(attempt / 2) * 0.025) % 1 + 1) % 1;
      if (isOnBridge(uTry)) continue;
      const nearPoi = route.pois.some((p) => {
        const d = Math.abs(p.u - uTry);
        return d < 0.05 || d > 0.95;
      });
      if (nearPoi) continue;
      const s = sampleAt(uTry);
      const sideMul = (idx + attempt) % 2 === 0 ? -1 : 1;
      const offsetDist = 36 + (attempt % 3) * 7;
      const lx = s.point.x + s.right.x * sideMul * offsetDist;
      const lz = s.point.z + s.right.z * sideMul * offsetDist;
      const lmYaw = s.yaw + (sideMul > 0 ? Math.PI : 0);
      if (flyoverMask[Math.floor(uTry * SAMPLE_COUNT) % SAMPLE_COUNT]) continue;
      if (!isFootprintClearOfAllRoads(lx, lz, lmYaw, spec.hw + 1.5, spec.hd + 1.5, 14.0, 19.0)) continue;
      const tooCloseOther = landmarks.some((m) => (m.x - lx) ** 2 + (m.z - lz) ** 2 < 2500);
      if (tooCloseOther) continue;

      const obj = spec.build();
      obj.position.set(lx, getTerrainY(lx, lz) - 0.12, lz);
      obj.rotation.y = lmYaw;
      rootGroup.add(obj);
      registerStream(obj, lx, lz, 420);
      colliders.push({ x: lx, z: lz, yaw: obj.rotation.y, hw: spec.hw, hd: spec.hd, label: spec.name });
      landmarks.push({ x: lx, z: lz, name: spec.name, color: spec.color });
      placed = true;
    }
  });

  // Background tropical oil-palm & forest belt (authentic Riau silhouette!)
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const rad = 285 + ((i * 53) % 120);
    const tx = Math.cos(a) * rad;
    const tz = Math.sin(a) * rad;
    if (findClosest(tx, tz).distSq < 900) continue;
    const sc = 1.15 + (i % 4) * 0.18;
    const ty = getTerrainY(tx, tz) - 0.12;
    if (i % 2 === 0) palmTransforms.push({ x: tx, y: ty, z: tz, s: sc });
    else shadeTransforms.push({ x: tx, y: ty, z: tz, s: sc });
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

  // --- 7. PROCEDURAL INSTANCED STREETLAMPS, VOLUMETRIC CONES, BOLLARDS & SHRUBS ---
  const lampMaterials: THREE.MeshBasicMaterial[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: '#263240', roughness: 0.34, metalness: 0.78 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
  lampMaterials.push(bulbMat);
  const lampConeMaterial = createStreetLampConeMaterial();

  const lampSpots: { x: number; y: number; z: number; yaw: number; sideMul: number }[] = [];
  for (let i = 8; i < SAMPLE_COUNT; i += 28) {
    if (suppressSide[i]) continue;
    const s = samples[i];
    const sideMul = i % 56 === 8 ? -1 : 1;
    const onFly = flyoverMask[i] === 1;
    const p = s.point.clone().addScaledVector(s.right, sideMul * (onFly ? 9.05 : 9.8));
    lampSpots.push({
      x: p.x,
      y: p.y + (onFly ? 1.05 : 0),
      z: p.z,
      yaw: s.yaw,
      sideMul,
    });
  }

  if (lampSpots.length > 0) {
    const sharedPoleGeo = new THREE.CylinderGeometry(0.1, 0.16, 6.4, 8);
    const sharedArmGeo = new THREE.BoxGeometry(2.0, 0.13, 0.13);
    const sharedHeadGeo = new THREE.BoxGeometry(1.05, 0.22, 0.42);
    const coneGeo = new THREE.CylinderGeometry(0.32, 3.8, 6.0, 14, 1, true);

    const poleInst = new THREE.InstancedMesh(sharedPoleGeo, poleMat, lampSpots.length);
    const armInst = new THREE.InstancedMesh(sharedArmGeo, poleMat, lampSpots.length);
    const headInst = new THREE.InstancedMesh(sharedHeadGeo, bulbMat, lampSpots.length);
    const coneInst = new THREE.InstancedMesh(coneGeo, lampConeMaterial, lampSpots.length);

    const lPivot = new THREE.Object3D();
    const lLocal = new THREE.Vector3();
    for (let k = 0; k < lampSpots.length; k++) {
      const sp = lampSpots[k];
      const cosY = Math.cos(sp.yaw);
      const sinY = Math.sin(sp.yaw);
      const placeLocal = (lx: number, ly: number, lz: number, rx = 0, rz = 0) => {
        lLocal.set(lx * cosY + lz * sinY, ly, -lx * sinY + lz * cosY);
        lPivot.position.set(sp.x + lLocal.x, sp.y + lLocal.y, sp.z + lLocal.z);
        lPivot.rotation.set(rx, sp.yaw, rz);
        lPivot.scale.set(1, 1, 1);
        lPivot.updateMatrix();
      };

      placeLocal(0, 3.2, 0);
      poleInst.setMatrixAt(k, lPivot.matrix);
      cTmp.setHSL(0.58, 0.08, 0.82 + (k % 3) * 0.08);
      poleInst.setColorAt(k, cTmp);

      placeLocal(sp.sideMul * 0.92, 6.28, 0, 0, sp.sideMul * 0.08);
      armInst.setMatrixAt(k, lPivot.matrix);

      placeLocal(sp.sideMul * 1.65, 6.22, 0);
      headInst.setMatrixAt(k, lPivot.matrix);

      placeLocal(sp.sideMul * 1.65, 3.12, 0);
      coneInst.setMatrixAt(k, lPivot.matrix);
    }
    poleInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    headInst.computeBoundingSphere();
    coneInst.computeBoundingSphere();
    coneInst.renderOrder = 2;
    rootGroup.add(poleInst, armInst, headInst, coneInst);
  }

  // Instanced roadside reflector delineator bollards (crisp visual curve guidance at night!)
  const bollardSpots: { x: number; y: number; z: number; yaw: number }[] = [];
  for (let i = 4; i < SAMPLE_COUNT; i += 14) {
    if (suppressSide[i] || flyoverMask[i] === 1) continue;
    const s = samples[i];
    for (const side of [-1, 1]) {
      const bp = s.point.clone().addScaledVector(s.right, side * 8.42);
      bollardSpots.push({ x: bp.x, y: bp.y + SIDEWALK_Y + 0.04, z: bp.z, yaw: s.yaw });
    }
  }
  if (bollardSpots.length > 0) {
    const bPostGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.72, 6);
    const bCapGeo = new THREE.BoxGeometry(0.12, 0.12, 0.09);
    const bPostMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45, metalness: 0.1 });
    const bCapMat = new THREE.MeshBasicMaterial({ color: '#f97316' });
    bCapMat.color.setRGB(1.8, 0.78, 0.18);
    lampMaterials.push(bCapMat);

    const bPostInst = new THREE.InstancedMesh(bPostGeo, bPostMat, bollardSpots.length);
    const bCapInst = new THREE.InstancedMesh(bCapGeo, bCapMat, bollardSpots.length);
    for (let k = 0; k < bollardSpots.length; k++) {
      const bs = bollardSpots[k];
      dummy.position.set(bs.x, bs.y + 0.36, bs.z);
      dummy.rotation.set(0, bs.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bPostInst.setMatrixAt(k, dummy.matrix);

      dummy.position.set(bs.x, bs.y + 0.64, bs.z);
      dummy.updateMatrix();
      bCapInst.setMatrixAt(k, dummy.matrix);
    }
    bPostInst.computeBoundingSphere();
    bCapInst.computeBoundingSphere();
    rootGroup.add(bPostInst, bCapInst);
  }

  // Instanced tropical roadside shrubs / undergrowth clusters grounded flush to terrain
  const shrubSpots: { x: number; y: number; z: number; s: number }[] = [];
  for (let i = 0; i < 190; i++) {
    const sIdx = Math.floor(((i * 53) % SAMPLE_COUNT));
    if (suppressSide[sIdx] || flyoverMask[sIdx] === 1) continue;
    const s = samples[sIdx];
    const side = i % 2 === 0 ? -1 : 1;
    const dist = 12.6 + (i % 7) * 2.2;
    const px = s.point.x + s.right.x * side * dist;
    const pz = s.point.z + s.right.z * side * dist;
    if (Math.hypot(px - bridgeMidSample.point.x, pz - bridgeMidSample.point.z) < 42) continue;
    shrubSpots.push({ x: px, y: getTerrainY(px, pz), z: pz, s: 0.72 + (i % 5) * 0.16 });
  }
  if (shrubSpots.length > 0) {
    const shrubGeo = new THREE.DodecahedronGeometry(0.95, 1);
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88 });
    const shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubSpots.length);
    for (let k = 0; k < shrubSpots.length; k++) {
      const sh = shrubSpots[k];
      dummy.position.set(sh.x, sh.y + sh.s * 0.42, sh.z);
      dummy.rotation.set(0, k * 1.13, 0);
      dummy.scale.set(sh.s * 1.25, sh.s * 0.75, sh.s * 1.15);
      dummy.updateMatrix();
      shrubInst.setMatrixAt(k, dummy.matrix);
      cTmp.setHSL(0.28 + (k % 5) * 0.018, 0.45, 0.24 + (k % 4) * 0.04);
      shrubInst.setColorAt(k, cTmp);
    }
    shrubInst.computeBoundingSphere();
    rootGroup.add(shrubInst);
  }

  // --- 8. POIs: POOL DEPO, HALTE/TERMINAL, RUMAH MAKAN, SPBU + BENGKEL ---
  const makePerson = (idx: number, homeX: number, homeZ: number): StopPerson =>
    buildCatalogNpc(idx, homeX, homeZ);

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
      addColliderLocal(shelterPos.x, shelterPos.z, s.yaw, -5.6, 0, 5.05, 8.05, 'Gudang Pool Depo');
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
        addColliderLocal(shelterPos.x, shelterPos.z, s.yaw, -4.8, cz, 0.35, 0.35, 'Tiang SPBU');
      }
      for (const pz of [-3.5, 3.5]) {
        const pump = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 2.1, 1.3),
          new THREE.MeshStandardMaterial({ color: pz < 0 ? '#dc2626' : '#16a34a', roughness: 0.38 }),
        );
        pump.position.set(-4.2, 1.05, pz);
        g.add(pump);
        addColliderLocal(shelterPos.x, shelterPos.z, s.yaw, -4.2, pz, 0.58, 0.75, 'Pompa SPBU');
      }
      const workshop = new THREE.Mesh(
        new THREE.BoxGeometry(6.5, 4.4, 9.5),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }),
      );
      workshop.position.set(-10.2, 2.2, -3.5);
      g.add(workshop);
      addColliderLocal(shelterPos.x, shelterPos.z, s.yaw, -10.2, -3.5, 3.3, 4.8, 'Bengkel SPBU');
      const lodge = new THREE.Mesh(
        new THREE.BoxGeometry(5.8, 3.6, 7.0),
        new THREE.MeshStandardMaterial({ color: '#d4c8b4', roughness: 0.78 }),
      );
      lodge.position.set(-10.2, 1.8, 6.2);
      g.add(lodge);
      addColliderLocal(shelterPos.x, shelterPos.z, s.yaw, -10.2, 6.2, 2.95, 3.55, 'Penginapan SPBU');
    } else if (poi.kind === 'rm') {
      const hall = new THREE.Mesh(
        new THREE.BoxGeometry(9.0, 4.5, 13.5),
        new THREE.MeshStandardMaterial({ color: '#e6d3b3', roughness: 0.78 }),
      );
      hall.position.set(-5.6, 2.25, 0);
      hall.castShadow = true;
      g.add(hall);
      addColliderLocal(shelterPos.x, shelterPos.z, s.yaw, -5.6, 0, 4.55, 6.8, 'Rumah Makan');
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
      addColliderLocal(shelterPos.x, shelterPos.z, s.yaw, -1.0, 0, 0.38, 3.3, 'Halte Bus');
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
  const rawLightUs = route.mode === 'kota' ? [0.19, 0.42, 0.72] : [0.19, 0.62];
  // Nudge traffic lights & zebra crossings cleanly off bridges, flyovers, and overlapping crossings
  const lightUs = rawLightUs.map((baseU) => {
    for (let step = 0; step < 30; step++) {
      const candidate = (baseU + (step % 2 === 0 ? step * 0.008 : -step * 0.008) + 1) % 1;
      const idxC = Math.floor(candidate * SAMPLE_COUNT) % SAMPLE_COUNT;
      if (isOnBridge(candidate) || flyoverMask[idxC] || suppressSide[idxC]) continue;
      return candidate;
    }
    return baseU;
  });
  const lights: TrafficLightNode[] = lightUs.map((u) => {
    const s = sampleAt(u);
    const g = new THREE.Group();
    g.position.copy(s.point);
    g.rotation.order = 'YXZ';
    g.rotation.set(0, s.yaw, 0);
    const zebraPitch = -Math.atan(s.slope);
    for (let x = -6.2; x <= 6.2; x += 2.05) {
      const zStripe = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.025, 3.6), zebraMat);
      zStripe.position.set(x, ROAD_DECK_Y + 0.025 + s.slope * 3.4, 3.4);
      zStripe.rotation.x = zebraPitch;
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
    registerStream(g, s.point.x, s.point.z, 225);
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

  // --- REAL 3D GERBANG TOL (JALAN TOL TRANS-SUMATERA RIAU) ---
  const createTollSignTexture = (title: string, subtitle: string): THREE.CanvasTexture => {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 128;
    const cx = cv.getContext('2d')!;
    cx.fillStyle = '#065f46';
    cx.fillRect(0, 0, cv.width, cv.height);
    cx.strokeStyle = '#fbbf24';
    cx.lineWidth = 6;
    cx.strokeRect(4, 4, cv.width - 8, cv.height - 8);
    cx.fillStyle = '#fbbf24';
    cx.fillRect(18, 22, 92, 84);
    cx.fillStyle = '#0f172a';
    cx.font = 'bold 28px sans-serif';
    cx.textAlign = 'center';
    cx.fillText('e-Toll', 64, 62);
    cx.font = 'bold 16px sans-serif';
    cx.fillText('GTO', 64, 88);
    cx.fillStyle = '#ffffff';
    cx.textAlign = 'left';
    cx.font = 'bold 30px sans-serif';
    cx.fillText(title, 128, 58);
    cx.fillStyle = '#d1fae5';
    cx.font = '600 20px sans-serif';
    cx.fillText(subtitle, 128, 92);
    const texC = new THREE.CanvasTexture(cv);
    texC.colorSpace = THREE.SRGBColorSpace;
    return texC;
  };

  const tollGates: TollGateNode[] = [];
  const tollGreenMat = new THREE.MeshStandardMaterial({ color: '#065f46', roughness: 0.45, metalness: 0.25 });
  const tollRoofTrimMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4, metalness: 0.35 });
  const tollConcreteMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78 });
  const boothGlassMat = new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.2, metalness: 0.3, transparent: true, opacity: 0.65 });
  const barrierWhiteMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const barrierRedMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  const tollSpecs =
    route.mode === 'akap'
      ? [
          { u: 0.28, name: 'GT Pekanbaru', feeRp: 35000 },
          { u: 0.74, name: 'GT Tol Trans-Sumatera', feeRp: 35000 },
        ]
      : [{ u: 0.54, name: 'GT Akses Tol Pekanbaru', feeRp: 12000 }];

  for (const specT of tollSpecs) {
    // Nudge cleanly away from bridges, flyovers, traffic lights, and POIs
    let chosenU = specT.u;
    for (let step = 0; step < 30; step++) {
      const candidate = (specT.u + (step % 2 === 0 ? step * 0.008 : -step * 0.008) + 1) % 1;
      const idxC = Math.floor(candidate * SAMPLE_COUNT) % SAMPLE_COUNT;
      if (isOnBridge(candidate) || flyoverMask[idxC] || suppressSide[idxC]) continue;
      const nearPoi = route.pois.some((p) => Math.min(Math.abs(p.u - candidate), 1 - Math.abs(p.u - candidate)) < 0.06);
      const nearLight = lightUs.some((lu) => Math.min(Math.abs(lu - candidate), 1 - Math.abs(lu - candidate)) < 0.05);
      if (!nearPoi && !nearLight) {
        chosenU = candidate;
        break;
      }
    }

    const s = sampleAt(chosenU);
    const tg = new THREE.Group();
    tg.position.copy(s.point);
    tg.rotation.order = 'YXZ';
    tg.rotation.set(0, s.yaw, 0);

    // Wide emerald toll canopy spanning both drivable bus lanes with high clearance (6.6m)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(20.6, 1.35, 7.6), tollGreenMat);
    canopy.position.set(0, 7.1, 0);
    tg.add(canopy);
    const trimFront = new THREE.Mesh(new THREE.BoxGeometry(20.8, 0.24, 0.25), tollRoofTrimMat);
    trimFront.position.set(0, 6.45, -3.82);
    const trimBack = trimFront.clone();
    trimBack.position.z = 3.82;
    tg.add(trimFront, trimBack);

    // Front & rear crisp e-Toll signage boards
    const signTex = createTollSignTexture(specT.name, `Tarif Bus: Rp ${(specT.feeRp / 1000).toFixed(0)}.000 · Tempel Kartu`);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signF = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.2), signMat);
    signF.position.set(0, 7.35, -3.84);
    signF.rotation.y = Math.PI;
    const signB = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.2), signMat);
    signB.position.set(0, 7.35, 3.84);
    tg.add(signF, signB);

    // Outer canopy columns & glass toll booths (kept strictly OUTSIDE road lanes so bus never clips!)
    for (const sx of [-9.0, 9.0]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.8, 1.2), tollConcreteMat);
      col.position.set(sx, 3.4, 0);
      tg.add(col);
      const booth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.9, 3.4), tollConcreteMat);
      booth.position.set(sx + Math.sign(sx) * 0.45, 1.45, 0);
      tg.add(booth);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.1, 2.6), boothGlassMat);
      glass.position.set(sx + Math.sign(sx) * 0.45, 2.0, 0);
      tg.add(glass);
    }

    // Slim center median island dividing left/right toll lanes
    const island = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 6.8), tollConcreteMat);
    island.position.set(0, 0.27, 0);
    tg.add(island);
    const centerPillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.5, 0.45), tollConcreteMat);
    centerPillar.position.set(0, 3.25, 0);
    tg.add(centerPillar);

    // Lane indicator lamps (red -> green when bus approaches)
    const lampL = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const lampR = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const lBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.2), lampL);
    lBox.position.set(-4.0, 6.1, -3.84);
    const rBox = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.2), lampR);
    rBox.position.set(4.0, 6.1, -3.84);
    const lBoxB = lBox.clone();
    lBoxB.position.z = 3.84;
    const rBoxB = rBox.clone();
    rBoxB.position.z = 3.84;
    tg.add(lBox, rBox, lBoxB, rBoxB);

    // Animated red/white striped barrier arms (palang pintu tol)
    const makeBarrierArm = (pivotX: number, dirX: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(pivotX, 1.15, 0);
      for (let seg = 0; seg < 6; seg++) {
        const piece = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.14, 0.12),
          seg % 2 === 0 ? barrierRedMat : barrierWhiteMat,
        );
        piece.position.set(dirX * (0.45 + seg * 0.85), 0, 0);
        pivot.add(piece);
      }
      tg.add(pivot);
      return pivot;
    };
    const armLeft = makeBarrierArm(-0.45, -1);
    const armRight = makeBarrierArm(0.45, 1);

    rootGroup.add(tg);
    registerStream(tg, s.point.x, s.point.z, 340);
    tollGates.push({
      u: chosenU,
      name: specT.name,
      feeRp: specT.feeRp,
      group: tg,
      armLeft,
      armRight,
      lampL,
      lampR,
      worldPos: s.point.clone(),
      tangent: s.tangent.clone(),
      openRatio: 0,
      lastFrontDist: 0,
      paidCooldown: 0,
    });
  }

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
    lampConeMaterial,
    sunShafts,
    facadeMaterials,
    pois,
    lights,
    tollGates,
    colliders,
    roadBranches,
    landmarks,
    skyMaterial,
    sunDisc,
    moonDisc,
    sampleAt,
    findClosest,
    getTerrainY,
    isOnBridge,
    isOnFlyover,
    updateStreaming(playerX: number, playerZ: number) {
      for (let i = 0; i < streamItems.length; i++) {
        const it = streamItems[i];
        const dx = it.x - playerX;
        const dz = it.z - playerZ;
        const show = dx * dx + dz * dz <= it.maxDistSq;
        if (it.obj.visible !== show) it.obj.visible = show;
      }
    },
    dispose() {
      scene.remove(rootGroup);
      sunShafts.dispose();
      riverReflector?.dispose();
      lampConeMaterial.dispose();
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
