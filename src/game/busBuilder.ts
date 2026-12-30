import * as THREE from 'three';
import type { BusModState, BusSpec } from './types';
import { createLedSignTexture, updateLedSignCanvas } from './textures';
import { createItashaWrapTexture } from './catalogAssets';
import { createHeadlightBeamGeometry, createHeadlightBeamMaterial } from './volumetrics';

export interface BusWheel {
  pivot: THREE.Group;
  spin: THREE.Mesh;
  isFront: boolean;
}

export interface BuiltBus {
  spec: BusSpec;
  root: THREE.Group;
  body: THREE.Group;
  extGroup: THREE.Group;
  cabGroup: THREE.Group;
  doorFront: THREE.Group;
  doorBack: THREE.Group;
  steeringWheel: THREE.Group;
  wiperL: THREE.Group;
  wiperR: THREE.Group;
  wheels: BusWheel[];
  headlightMeshes: THREE.Mesh[];
  parkingLightMeshes: THREE.Mesh[];
  brakeMeshes: THREE.Mesh[];
  leftBlinkers: THREE.Mesh[];
  rightBlinkers: THREE.Mesh[];
  strobeMeshes: THREE.Mesh[];
  wingGroup: THREE.Group;
  tvFrontMesh: THREE.Mesh;
  tvRearMesh: THREE.Mesh;
  spotLeft: THREE.SpotLight;
  spotRight: THREE.SpotLight;
  spotTarget: THREE.Object3D;
  beamLeft: THREE.Mesh;
  beamRight: THREE.Mesh;
  beamMaterial: THREE.ShaderMaterial;
  cabinLight: THREE.PointLight;
  airBrakeLever: THREE.Group;
  retarderLever: THREE.Group;
  gearLever: THREE.Group;
  clutchPedalMesh: THREE.Group;
  gasPedalMesh: THREE.Group;
  brakePedalMesh: THREE.Group;
  ledSignTex: THREE.CanvasTexture;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  interiorMaterials: THREE.MeshStandardMaterial[];
  rimMaterials: THREE.MeshStandardMaterial[];
  mirrorLeftMat: THREE.MeshBasicMaterial;
  mirrorRightMat: THREE.MeshBasicMaterial;
  trailerRoot?: THREE.Group;
  trailerBody?: THREE.Group;
  trailerWheels?: BusWheel[];
  bellows?: THREE.Group;
  frontOffsetZ: number;
  midOffsetZ: number;
  exhaustLocalPos: THREE.Vector3;
  applyMods: (mods: BusModState) => void;
  setDestination: (lineCode: string, text: string) => void;
  updateCockpitDisplays: (state: CockpitDisplayState) => void;
  dispose: () => void;
}

export interface CockpitDisplayState {
  speedKmh: number;
  rpmRatio: number;
  gearLabel: string;
  fuelPct: number;
  airBar: number;
  blinker: 'off' | 'left' | 'right' | 'hazard';
  headlights: boolean;
  airBrake: boolean;
  retarderOn: boolean;
  doorsOpen: boolean;
  clockStr: string;
  poiName: string;
  poiDistM: number;
  streetName: string;
  musicOn: boolean;
  musicLabel: string;
  tvOn: boolean;
  acLevel: number;
  timeSec: number;
}

/**
 * Helper to create a beveled side-extruded shape where 2D (x -> +Z local front, y -> +Y height)
 * is centered symmetrically along local X with width `width`.
 */
function extrudeSideProfile(
  shape: THREE.Shape,
  width: number,
  bevelSize = 0.08,
  bevelThickness = 0.08,
  bevelSegments = 4,
): THREE.ExtrudeGeometry {
  const innerDepth = Math.max(0.05, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 12,
  });
  geo.translate(0, 0, -innerDepth / 2);
  geo.rotateY(-Math.PI / 2); // maps 2D +X -> local +Z (front nose), depth -> local X
  geo.computeVertexNormals();
  return geo;
}

function buildRoundedHullShape(rearZ: number, frontZ: number, yBot: number, yTop: number, frontLean = 0.35): THREE.Shape {
  const r = 0.24;
  const s = new THREE.Shape();
  s.moveTo(rearZ + r, yBot + 0.08);
  s.lineTo(frontZ - r, yBot);
  s.quadraticCurveTo(frontZ + 0.14, yBot, frontZ + 0.12, yBot + r + 0.06);
  s.lineTo(frontZ - 0.02, yTop - 0.18);
  s.quadraticCurveTo(frontZ - frontLean * 0.25, yTop, frontZ - frontLean, yTop);
  s.lineTo(rearZ + 0.28, yTop);
  s.quadraticCurveTo(rearZ, yTop, rearZ, yTop - 0.24);
  s.lineTo(rearZ, yBot + r + 0.14);
  s.quadraticCurveTo(rearZ, yBot + 0.08, rearZ + r, yBot + 0.08);
  return s;
}

function buildAeroRoofShape(rearZ: number, frontZ: number, yBot: number, crownH: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(rearZ + 0.2, yBot);
  s.lineTo(frontZ - 0.12, yBot);
  s.quadraticCurveTo(frontZ + 0.06, yBot + crownH * 0.35, frontZ - 0.45, yBot + crownH);
  s.quadraticCurveTo((frontZ + rearZ) * 0.5, yBot + crownH + 0.12, rearZ + 0.55, yBot + crownH);
  s.quadraticCurveTo(rearZ - 0.04, yBot + crownH * 0.6, rearZ + 0.02, yBot + 0.04);
  s.closePath();
  return s;
}

export function buildBusModel(
  spec: BusSpec,
  mods: BusModState,
  contactShadowTex: THREE.Texture,
  mirrorFallbackTex: THREE.Texture,
  includeSpotlights: boolean,
): BuiltBus {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();
  const extGroup = new THREE.Group();
  const cabGroup = new THREE.Group();
  root.add(body);
  body.add(extGroup, cabGroup);

  const W = spec.width;
  const L = spec.length;
  const wb = spec.wheelbase;
  const midZ = wb / 2;
  const frontZ = midZ + L / 2;
  const rearZ = midZ - L / 2;

  const isDouble = spec.type === 'doubledecker';
  const isShd = spec.type === 'shd';

  const theme = spec.visualTheme;
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: mods.liveryHex,
    roughness: theme === 'overland' ? 0.72 : theme === 'luxury' ? 0.1 : 0.22,
    metalness: theme === 'overland' ? 0.18 : theme === 'luxury' || theme === 'jetbus' ? 0.48 : 0.22,
    clearcoat: theme === 'overland' ? 0.08 : 1.0,
    clearcoatRoughness: theme === 'luxury' ? 0.04 : 0.09,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: spec.accentColor,
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.65,
  });
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: '#f1ede6',
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.55,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    roughness: 0.14,
    metalness: 0.94,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e2234',
    roughness: 0.06,
    metalness: 0.22,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#181d24',
    roughness: 0.62,
    metalness: 0.32,
  });
  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: '#0f141a',
    roughness: 0.16,
    metalness: 0.4,
    clearcoat: 0.9,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: mods.rimHex,
    roughness: 0.18,
    metalness: 0.92,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#14171c',
    roughness: 0.9,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#20262e',
    roughness: 0.82,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: mods.interiorHex,
    roughness: 0.72,
  });

  const paintMaterials: THREE.MeshPhysicalMaterial[] = [paintMat];
  const interiorMaterials: THREE.MeshStandardMaterial[] = [seatMat];
  const rimMaterials: THREE.MeshStandardMaterial[] = [rimMat];

  // Soft Ground Contact Shadow (flush just above tire contact patch, zero z-fighting)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 1.4, L + 1.7),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.02, midZ);
  root.add(shadowPlane);

  // --- 1. SCULPTED AERODYNAMIC LOWER HULL ---
  const lowerH = isDouble ? 1.44 : isShd ? 1.62 : 1.24;
  const lowerBot = 0.48;
  const lowerTop = lowerBot + lowerH;
  const lowerGeo = extrudeSideProfile(buildRoundedHullShape(rearZ, frontZ, lowerBot, lowerTop, 0.22), W, 0.09, 0.1, 4);
  const lowerMesh = new THREE.Mesh(lowerGeo, paintMat);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  extGroup.add(lowerMesh);

  // Sweeping side livery ribbon & chrome beltline molding
  const stripeGeo = extrudeSideProfile(buildRoundedHullShape(rearZ + 0.18, frontZ - 0.1, 1.06, 1.24, 0.1), W + 0.04, 0.025, 0.025, 2);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  extGroup.add(stripe);

  const chromeTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.055, L - 0.9), chromeMat);
  chromeTrim.position.set(0, lowerTop + 0.01, midZ);
  extGroup.add(chromeTrim);

  // Sculpted Wheel Arch Flares
  const archGeo = new THREE.TorusGeometry(0.66, 0.09, 10, 18, Math.PI);
  for (const az of theme === 'luxury' ? [wb, 0, -1.35] : [wb, 0]) {
    for (const sx of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, darkTrimMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(sx * (W / 2 + 0.02), 0.56, az);
      extGroup.add(arch);
    }
  }

  // --- THEME-SPECIFIC EXTERIOR PACKAGES (7 Catalog Bus Themes) ---
  let itashaTex: THREE.CanvasTexture | undefined;
  if (theme === 'itasha') {
    itashaTex = createItashaWrapTexture();
    const wrapMat = new THREE.MeshPhysicalMaterial({
      map: itashaTex,
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.85,
    });
    for (const sx of [-1, 1]) {
      const wrapPanel = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.75, lowerH - 0.1), wrapMat);
      wrapPanel.position.set(sx * (W / 2 + 0.032), lowerBot + lowerH * 0.5, midZ);
      wrapPanel.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      extGroup.add(wrapPanel);
    }
  } else if (theme === 'overland') {
    const matteSteel = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.78, metalness: 0.45 });
    // Beefy front off-road bullbar
    const bullBar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.88, 0.18, 0.24), matteSteel);
    bullBar.position.set(0, 0.92, frontZ + 0.3);
    extGroup.add(bullBar);
    for (const sx of [-0.65, 0.65]) {
      const push = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.18), matteSteel);
      push.position.set(sx, 0.92, frontZ + 0.26);
      extGroup.add(push);
    }
    // Roof expedition rack + amber off-road LED pods
    const rackBaseY = lowerTop + (isDouble ? 1.06 + 0.42 + 1.08 + 0.06 : 1.14 + 0.18) + 0.28;
    const rack = new THREE.Mesh(new THREE.BoxGeometry(W - 0.35, 0.14, L * 0.62), matteSteel);
    rack.position.set(0, rackBaseY, midZ - 0.4);
    extGroup.add(rack);
    for (let li = -1.5; li <= 1.5; li += 1) {
      const pod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.09, 0.12, 10),
        new THREE.MeshBasicMaterial({ color: '#fef08a' }),
      );
      pod.rotation.x = Math.PI / 2;
      pod.position.set(li * 0.48, rackBaseY + 0.12, frontZ - 0.35);
      extGroup.add(pod);
    }
    // Amber side utility stripe
    for (const sx of [-1, 1]) {
      const mark = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.1, L - 1.1),
        new THREE.MeshBasicMaterial({ color: '#f59e0b' }),
      );
      mark.position.set(sx * (W / 2 + 0.04), 0.72, midZ);
      extGroup.add(mark);
    }
  } else if (theme === 'luxury') {
    // Sleek lower & upper chrome belt trim strips
    for (const sy of [0.68, lowerTop - 0.14]) {
      const lTrim = new THREE.Mesh(new THREE.BoxGeometry(W + 0.07, 0.05, L - 0.7), chromeMat);
      lTrim.position.set(0, sy, midZ);
      extGroup.add(lTrim);
    }
  } else if (theme === 'vintage') {
    // Classic vertical chrome front grille bars + split windshield divider
    const vFrame = new THREE.Mesh(new THREE.BoxGeometry(W * 0.56, 0.72, 0.12), chromeMat);
    vFrame.position.set(0, 1.0, frontZ + 0.12);
    extGroup.add(vFrame);
    for (let gx = -W * 0.22; gx <= W * 0.22; gx += W * 0.088) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.64, 0.14), darkTrimMat);
      bar.position.set(gx, 1.0, frontZ + 0.13);
      extGroup.add(bar);
    }
    const splitBar = new THREE.Mesh(new THREE.BoxGeometry(0.11, isDouble ? 1.1 : 1.15, 0.14), chromeMat);
    splitBar.position.set(0, lowerTop + 0.55, frontZ + 0.06);
    extGroup.add(splitBar);
  } else if (theme === 'electric_min') {
    // Clean minimalist high-contrast cyan accent line along skirt
    const evLine = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.06, 0.06, L - 0.8),
      new THREE.MeshBasicMaterial({ color: '#0ea5e9' }),
    );
    evLine.position.set(0, 0.66, midZ);
    extGroup.add(evLine);
  } else if (theme === 'jetbus') {
    // Sharp Indonesian Jetbus "Selendang" angled chrome boomerang trims
    for (const sx of [-1, 1]) {
      const selendang = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.22), chromeMat);
      selendang.position.set(sx * (W / 2 + 0.04), lowerTop + 0.45, frontZ - 2.35);
      selendang.rotation.x = -0.38;
      extGroup.add(selendang);
      const rearBlade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 1.65), accentMat);
      rearBlade.position.set(sx * (W / 2 + 0.04), lowerTop - 0.12, rearZ + 1.5);
      rearBlade.rotation.x = 0.22;
      extGroup.add(rearBlade);
    }
  } else if (theme === 'cyberpunk') {
    // Glowing cyan/purple neon underglow + side strips + futuristic turbine pods
    const neonCyan = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
    const neonPurple = new THREE.MeshBasicMaterial({ color: '#c084fc' });
    for (const sx of [-1, 1]) {
      const under = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, L - 1.2), neonCyan);
      under.position.set(sx * (W / 2 - 0.08), 0.45, midZ);
      const midNeon = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, L - 0.9), neonPurple);
      midNeon.position.set(sx * (W / 2 + 0.04), lowerTop - 0.18, midZ);
      extGroup.add(under, midNeon);
      // Futuristic side turbine pod
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.45, 14), glossBlackMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx * (W / 2 + 0.2), 1.35, midZ - 0.5);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 18), neonCyan);
      ring.position.set(sx * (W / 2 + 0.2), 1.35, midZ + 0.23);
      extGroup.add(pod, ring);
    }
    const rearNeon = new THREE.Mesh(new THREE.BoxGeometry(W * 0.82, 0.08, 0.1), neonCyan);
    rearNeon.position.set(0, 0.58, rearZ - 0.08);
    extGroup.add(rearNeon);
  }

  // --- 2. PANORAMIC FLUSH TINTED GLASS BAND ---
  const glassH = isDouble ? 1.06 : isShd ? 1.32 : 1.14;
  const glassY = lowerTop + glassH / 2;
  const glassShape = buildRoundedHullShape(rearZ + 0.08, frontZ - 0.12, lowerTop + 0.02, lowerTop + glassH, 0.36);
  const glassGeo = extrudeSideProfile(glassShape, W - 0.05, 0.06, 0.07, 3);
  const glassBand = new THREE.Mesh(glassGeo, glassMat);
  extGroup.add(glassBand);

  // Contoured Interior Passenger Seats with sculpted headrests
  const headrestGeo = new THREE.CapsuleGeometry(0.14, 0.24, 4, 8);
  for (let z = rearZ + 1.35; z < frontZ - 2.1; z += 1.48) {
    for (const sx of [-0.72, 0.72]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.16), seatMat);
      seatBack.position.set(sx, glassY - 0.28, z);
      seatBack.rotation.x = -0.14;
      extGroup.add(seatBack);
      const hr = new THREE.Mesh(headrestGeo, seatMat);
      hr.rotation.z = Math.PI / 2;
      hr.position.set(sx, glassY + 0.06, z - 0.04);
      extGroup.add(hr);
    }
  }

  // Slim Gloss-Black Window Pillars
  const pillarCount = Math.max(4, Math.floor(L / 2.2));
  for (let i = 0; i <= pillarCount; i++) {
    const pz = rearZ + 0.35 + ((L - 0.85) * i) / pillarCount;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(W + 0.03, glassH + 0.02, 0.11), glossBlackMat);
    pillar.position.set(0, glassY, pz);
    extGroup.add(pillar);
  }

  // --- 3. AERODYNAMIC CONTOURED ROOF & AC FAIRING ---
  const topRoofY = isDouble
    ? lowerTop + glassH + 0.42 + 1.08 + 0.06
    : lowerTop + glassH + 0.02;

  if (isDouble) {
    const deckGeo = extrudeSideProfile(
      buildRoundedHullShape(rearZ, frontZ - 0.06, lowerTop + glassH - 0.02, lowerTop + glassH + 0.42, 0.14),
      W + 0.03,
      0.05,
      0.05,
      3,
    );
    extGroup.add(new THREE.Mesh(deckGeo, paintMat));

    const upperGlassY = lowerTop + glassH + 0.42 + 0.54;
    const uGlassGeo = extrudeSideProfile(
      buildRoundedHullShape(rearZ + 0.1, frontZ - 0.16, lowerTop + glassH + 0.42, lowerTop + glassH + 1.5, 0.32),
      W - 0.06,
      0.06,
      0.06,
      3,
    );
    extGroup.add(new THREE.Mesh(uGlassGeo, glassMat));

    for (let z = rearZ + 1.3; z < frontZ - 1.3; z += 1.48) {
      for (const sx of [-0.72, 0.72]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.5, 0.16), seatMat);
        seat.position.set(sx, upperGlassY - 0.24, z);
        seat.rotation.x = -0.14;
        extGroup.add(seat);
      }
    }
    const topRoofGeo = extrudeSideProfile(buildAeroRoofShape(rearZ, frontZ - 0.14, topRoofY, 0.32), W + 0.02, 0.06, 0.06, 3);
    const topRoof = new THREE.Mesh(topRoofGeo, roofMat);
    topRoof.castShadow = true;
    extGroup.add(topRoof);
  } else {
    const roofGeo = extrudeSideProfile(buildAeroRoofShape(rearZ, frontZ - 0.08, topRoofY, 0.36), W + 0.02, 0.07, 0.07, 4);
    const roofCap = new THREE.Mesh(roofGeo, roofMat);
    roofCap.castShadow = true;
    extGroup.add(roofCap);

    // Sculpted aerodynamic roof fairing pod (EV battery fairing or sleek Thermo-King AC!)
    const podLen = spec.type === 'electric' ? L * 0.62 : 3.2;
    const podShape = new THREE.Shape();
    podShape.moveTo(midZ - podLen / 2, topRoofY + 0.34);
    podShape.lineTo(midZ + podLen / 2 - 0.3, topRoofY + 0.34);
    podShape.quadraticCurveTo(midZ + podLen / 2 + 0.25, topRoofY + 0.34, midZ + podLen / 2 - 0.45, topRoofY + 0.7);
    podShape.lineTo(midZ - podLen / 2 + 0.35, topRoofY + 0.7);
    podShape.quadraticCurveTo(midZ - podLen / 2 - 0.1, topRoofY + 0.55, midZ - podLen / 2, topRoofY + 0.34);
    const podGeo = extrudeSideProfile(podShape, spec.type === 'electric' ? W - 0.42 : 1.72, 0.05, 0.05, 3);
    const pod = new THREE.Mesh(
      podGeo,
      spec.type === 'electric'
        ? new THREE.MeshPhysicalMaterial({ color: '#e2e8f0', roughness: 0.22, metalness: 0.35, clearcoat: 0.8 })
        : roofMat,
    );
    extGroup.add(pod);

    if (spec.type === 'electric') {
      const podStrip = new THREE.Mesh(
        new THREE.BoxGeometry(W - 0.36, 0.05, podLen - 0.6),
        new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
      );
      podStrip.position.set(0, topRoofY + 0.52, midZ);
      extGroup.add(podStrip);
    }
  }

  // SHD Iconic Contoured "Topi" Split Windshield Brow
  if (isShd) {
    const topiShape = new THREE.Shape();
    topiShape.moveTo(frontZ - 0.38, glassY + 0.06);
    topiShape.lineTo(frontZ + 0.12, glassY + 0.1);
    topiShape.quadraticCurveTo(frontZ + 0.2, glassY + 0.24, frontZ - 0.02, glassY + 0.34);
    topiShape.lineTo(frontZ - 0.38, glassY + 0.32);
    topiShape.closePath();
    extGroup.add(new THREE.Mesh(extrudeSideProfile(topiShape, W + 0.04, 0.03, 0.04, 3), accentMat));
  }

  // --- MOD: AERODYNAMIC ROOF WING SPOILER ---
  const wingGroup = new THREE.Group();
  const wingShape = new THREE.Shape();
  wingShape.moveTo(rearZ + 0.1, topRoofY + 0.48);
  wingShape.lineTo(rearZ + 1.05, topRoofY + 0.58);
  wingShape.quadraticCurveTo(rearZ + 1.15, topRoofY + 0.66, rearZ + 0.9, topRoofY + 0.7);
  wingShape.lineTo(rearZ + 0.05, topRoofY + 0.62);
  wingShape.closePath();
  wingGroup.add(new THREE.Mesh(extrudeSideProfile(wingShape, W + 0.2, 0.03, 0.04, 3), paintMat));
  for (const sx of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.68), glossBlackMat);
    strut.position.set(sx * (W / 2 + 0.04), topRoofY + 0.36, rearZ + 0.55);
    wingGroup.add(strut);
  }
  wingGroup.visible = mods.roofWing;
  extGroup.add(wingGroup);

  // --- MOD: STROBE LED BAR ---
  const strobeMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const sm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.045, 0.22, 4, 6),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#38bdf8' : '#ef4444' }),
    );
    sm.rotation.z = Math.PI / 2;
    sm.position.set(-0.92 + i * 0.37, topRoofY + 0.18, frontZ - 0.1);
    sm.visible = mods.strobeLed;
    extGroup.add(sm);
    strobeMeshes.push(sm);
  }

  // --- 4. SCULPTED 2026 FRONT FASCIA, GRILLE & LED SIGNATURE ---
  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.2, 0.28), glossBlackMat);
  frontLip.position.set(0, 0.52, frontZ + 0.05);
  extGroup.add(frontLip);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.58, 0.44, 0.08), glossBlackMat);
  grille.position.set(0, 0.96, frontZ + 0.1);
  extGroup.add(grille);

  for (let g = 0; g < 3; g++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(W * 0.52, 0.032, 0.09), chromeMat);
    slat.position.set(0, 0.84 + g * 0.12, frontZ + 0.11);
    extGroup.add(slat);
  }

  const rearDiffuser = new THREE.Mesh(new THREE.BoxGeometry(W + 0.02, 0.28, 0.22), glossBlackMat);
  rearDiffuser.position.set(0, 0.58, rearZ - 0.02);
  extGroup.add(rearDiffuser);

  // Rear chrome exhaust tailpipe (source of animated diesel puffs!)
  const isArticulated = spec.type === 'articulated' && Boolean(spec.trailerLength);
  const exhaustLocalPos = isArticulated
    ? new THREE.Vector3(W * 0.3, 0.44, -(spec.trailerLength ?? 0) - 0.16)
    : new THREE.Vector3(W * 0.3, 0.44, rearZ - 0.16);
  if (spec.fuelType === 'diesel' && !isArticulated) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.46, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2 - 0.16;
    pipe.position.set(exhaustLocalPos.x, exhaustLocalPos.y + 0.04, rearZ - 0.04);
    extGroup.add(pipe);
  }

  // Dynamic LED Matrix Sign
  const ledSignTex = createLedSignTexture('K1', 'PEKANBARU');
  const ledSign = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 0.72, 0.34),
    new THREE.MeshBasicMaterial({ map: ledSignTex }),
  );
  ledSign.position.set(0, isDouble ? 3.22 : lowerTop + glassH + 0.18, frontZ - 0.05);
  extGroup.add(ledSign);

  // Headlights, DRL Eyebrows, Fog Lamps, Rear Full-Width LED Bar, Blinkers
  const headlightMeshes: THREE.Mesh[] = [];
  const parkingLightMeshes: THREE.Mesh[] = [];
  const brakeMeshes: THREE.Mesh[] = [];
  const leftBlinkers: THREE.Mesh[] = [];
  const rightBlinkers: THREE.Mesh[] = [];

  for (const sx of [-1, 1]) {
    // Sleek projector headlight housing
    const hlHousing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.1), glossBlackMat);
    hlHousing.position.set(sx * (W * 0.35), 0.94, frontZ + 0.08);
    hlHousing.rotation.z = sx * 0.08;
    extGroup.add(hlHousing);

    const hl = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.075, 0.34, 4, 8),
      new THREE.MeshBasicMaterial({ color: '#fef9c3' }),
    );
    hl.rotation.z = Math.PI / 2 + sx * 0.08;
    hl.position.set(sx * (W * 0.35), 0.93, frontZ + 0.12);
    extGroup.add(hl);
    headlightMeshes.push(hl);

    // Crisp LED DRL / Parking eyebrow strip
    const drl = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.036, 0.06),
      new THREE.MeshBasicMaterial({ color: '#94a3b8' }),
    );
    drl.position.set(sx * (W * 0.35), 1.06, frontZ + 0.12);
    drl.rotation.z = sx * 0.08;
    extGroup.add(drl);
    parkingLightMeshes.push(drl);

    // Lower round fog lamp
    const fog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12),
      new THREE.MeshBasicMaterial({ color: '#475569' }),
    );
    fog.rotation.x = Math.PI / 2;
    fog.position.set(sx * (W * 0.36), 0.62, frontZ + 0.11);
    extGroup.add(fog);
    parkingLightMeshes.push(fog);

    const fBlink = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.075, 0.08),
      new THREE.MeshBasicMaterial({ color: '#451a03' }),
    );
    fBlink.position.set(sx * (W * 0.43), 0.81, frontZ + 0.12);
    extGroup.add(fBlink);
    if (sx > 0) leftBlinkers.push(fBlink);
    else rightBlinkers.push(fBlink);

    // Sleek Rear LED Tail Bar
    const br = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.12, 0.08),
      new THREE.MeshBasicMaterial({ color: '#5c1111' }),
    );
    br.position.set(sx * (W * 0.32), 1.08, rearZ - 0.04);
    extGroup.add(br);
    brakeMeshes.push(br);

    const rBlink = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.09, 0.08),
      new THREE.MeshBasicMaterial({ color: '#451a03' }),
    );
    rBlink.position.set(sx * (W * 0.44), 0.96, rearZ - 0.05);
    extGroup.add(rBlink);
    if (sx > 0) leftBlinkers.push(rBlink);
    else rightBlinkers.push(rBlink);

    // Sculpted dual-arm coach mirrors ("Spion Tanduk" aero style!)
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * (W / 2 - 0.02), 2.26, frontZ - 0.42),
      new THREE.Vector3(sx * (W / 2 + 0.2), 2.48, frontZ - 0.12),
      new THREE.Vector3(sx * (W / 2 + 0.32), 2.28, frontZ + 0.18),
    ]);
    const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 10, 0.036, 8, false), glossBlackMat);
    extGroup.add(armMesh);
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 10), paintMat);
    pod.position.set(sx * (W / 2 + 0.32), 2.1, frontZ + 0.16);
    extGroup.add(pod);
  }

  // Connecting center rear light strip
  const centerTail = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.32, 0.055, 0.07),
    new THREE.MeshBasicMaterial({ color: '#5c1111' }),
  );
  centerTail.position.set(0, 1.08, rearZ - 0.04);
  extGroup.add(centerTail);
  brakeMeshes.push(centerTail);

  // --- 5. PNEUMATIC GLASS-FRAMED BOARDING DOORS (Right curb side = -X) ---
  const makeDoorLeaf = (zPos: number): THREE.Group => {
    const dg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.02, 0.72), darkTrimMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.095, 1.66, 0.56), glassMat);
    pane.position.y = 0.08;
    const stripeBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.7), accentMat);
    stripeBar.position.y = -0.35;
    dg.add(frame, pane, stripeBar);
    dg.position.set(-W / 2 - 0.02, 1.54, zPos);
    return dg;
  };
  const doorFront = makeDoorLeaf(frontZ - 1.38);
  const doorBack = makeDoorLeaf(frontZ - 2.14);
  extGroup.add(doorFront, doorBack);

  // Spotlights
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 0.2, frontZ + 30);
  root.add(spotTarget);
  const spotLeft = new THREE.SpotLight('#fff3c4', 0, 72, 0.6, 0.55, 1.35);
  spotLeft.position.set(0.85, 1.0, frontZ + 0.15);
  spotLeft.target = spotTarget;
  const spotRight = new THREE.SpotLight('#fff3c4', 0, 72, 0.6, 0.55, 1.35);
  spotRight.position.set(-0.85, 1.0, frontZ + 0.15);
  spotRight.target = spotTarget;
  if (includeSpotlights) root.add(spotLeft, spotRight);

  // Dual soft-edge additive volumetric headlight cones (driven by engine.ts)
  const beamGeo = createHeadlightBeamGeometry(26, 3.8, 0.22);
  const beamMaterial = createHeadlightBeamMaterial();
  const beamLeft = new THREE.Mesh(beamGeo, beamMaterial);
  beamLeft.position.set(W * 0.35, 0.92, frontZ + 0.16);
  beamLeft.rotation.x = 0.065;
  beamLeft.renderOrder = 3;
  beamLeft.visible = false;
  const beamRight = new THREE.Mesh(beamGeo, beamMaterial);
  beamRight.position.set(-W * 0.35, 0.92, frontZ + 0.16);
  beamRight.rotation.x = 0.065;
  beamRight.renderOrder = 3;
  beamRight.visible = false;
  if (includeSpotlights) extGroup.add(beamLeft, beamRight);

  // --- 6. DETAILED EURO/BUSSID COCKPIT INTERIOR + TABLET + LEVERS + 3 PEDALS ---
  const softDashMat = new THREE.MeshStandardMaterial({ color: '#1b2330', roughness: 0.78, metalness: 0.08 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: '#11161f', roughness: 0.34, metalness: 0.42 });
  const brushedAluMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.82 });
  const leatherDarkMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.62, metalness: 0.05 });
  const matFloorMat = new THREE.MeshStandardMaterial({ color: '#171a1f', roughness: 0.94, metalness: 0.02 });
  const redAccentMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.38, metalness: 0.15 });
  const blueAccentMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.38, metalness: 0.25 });
  const amberAccentMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.22 });
  const greenAccentMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.42, metalness: 0.15 });

  // Procedural live canvases for Digital Instrument Cluster, Angled Multimedia Tablet & Overhead Cabin TV
  const clusterCanvas = document.createElement('canvas');
  clusterCanvas.width = 512;
  clusterCanvas.height = 192;
  const clusterCtx = clusterCanvas.getContext('2d');
  const clusterTex = new THREE.CanvasTexture(clusterCanvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  clusterTex.anisotropy = 8;

  const tabletCanvas = document.createElement('canvas');
  tabletCanvas.width = 512;
  tabletCanvas.height = 320;
  const tabletCtx = tabletCanvas.getContext('2d');
  const tabletTex = new THREE.CanvasTexture(tabletCanvas);
  tabletTex.colorSpace = THREE.SRGBColorSpace;
  tabletTex.anisotropy = 8;

  const tvCanvas = document.createElement('canvas');
  tvCanvas.width = 384;
  tvCanvas.height = 216;
  const tvCtx = tvCanvas.getContext('2d');
  const tvTex = new THREE.CanvasTexture(tvCanvas);
  tvTex.colorSpace = THREE.SRGBColorSpace;
  tvTex.anisotropy = 4;

  // Textured cab floor + anti-slip footwell mat + aluminum heel plate
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.12, 4.4), matFloorMat);
  cabFloor.position.set(0, 0.92, frontZ - 2.35);
  cabGroup.add(cabFloor);

  const footwellPlate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.018, 0.56), brushedAluMat);
  footwellPlate.position.set(0.64, 0.99, frontZ - 1.18);
  cabGroup.add(footwellPlate);

  // Inner cabin side lower panels & waist trim
  for (const sx of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 4.2), interiorMat);
    sideWall.position.set(sx * (W / 2 - 0.06), 1.42, frontZ - 2.3);
    cabGroup.add(sideWall);
    const armRestRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 1.8), leatherDarkMat);
    armRestRail.position.set(sx * (W / 2 - 0.1), 1.9, frontZ - 1.4);
    cabGroup.add(armRestRail);
  }

  // Ergonomic wrap-around Dashboard Console (multi-tier)
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, 0.62, 1.0), softDashMat);
  dashBase.position.set(0, 1.38, frontZ - 0.64);
  cabGroup.add(dashBase);

  const dashTopCowl = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.1, 1.06), leatherDarkMat);
  dashTopCowl.position.set(0, 1.72, frontZ - 0.66);
  cabGroup.add(dashTopCowl);

  const dashAccentStrip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 0.04, 0.04), brushedAluMat);
  dashAccentStrip.position.set(0, 1.66, frontZ - 1.17);
  cabGroup.add(dashAccentStrip);

  const dashCarbonTrim = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 0.05), carbonMat);
  dashCarbonTrim.position.set(0.08, 1.54, frontZ - 1.15);
  cabGroup.add(dashCarbonTrim);

  // Driver-wrap wing panel on left side (for parking brake & rocker switches)
  const sideWing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 1.05), softDashMat);
  sideWing.position.set(W / 2 - 0.22, 1.38, frontZ - 1.32);
  cabGroup.add(sideWing);

  // Center console pedestal for H-pattern Gear Shifter + Retarder pod + e-Toll tray
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.54, 1.24), softDashMat);
  centerConsole.position.set(0.12, 1.28, frontZ - 1.28);
  cabGroup.add(centerConsole);
  const consoleTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 1.26), carbonMat);
  consoleTop.position.set(0.12, 1.56, frontZ - 1.28);
  cabGroup.add(consoleTop);

  // Dashboard circular AC air vents (4 chrome-ringed louvers)
  [-0.82, -0.34, 0.24, 1.02].forEach((vx) => {
    const ventGroup = new THREE.Group();
    ventGroup.position.set(vx, 1.62, frontZ - 1.16);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 8, 16), brushedAluMat);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.03, 12), darkTrimMat);
    core.rotation.x = Math.PI / 2;
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.01, 0.04), brushedAluMat);
    ventGroup.add(ring, core, slat);
    cabGroup.add(ventGroup);
  });

  // Illuminated Rocker Switchboard Bank on dashboard left-center (8 switches)
  const switchColors = ['#f59e0b', '#38bdf8', '#ef4444', '#22c55e', '#a855f7', '#06b6d4', '#facc15', '#fb7185'];
  for (let si = 0; si < 8; si++) {
    const row = Math.floor(si / 4);
    const col = si % 4;
    const sw = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.068, 0.032),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 }),
    );
    sw.position.set(-0.08 + col * 0.068, 1.58 - row * 0.09, frontZ - 1.175);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.034, 0.014, 0.012),
      new THREE.MeshBasicMaterial({ color: switchColors[si] }),
    );
    led.position.set(0, 0.02, -0.016);
    sw.add(led);
    cabGroup.add(sw);
  }

  // Cup holder + Iced Kopi O Riau glass on dashboard + e-Toll card slot
  const cupHolder = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.05, 14), darkTrimMat);
  cupHolder.position.set(-0.62, 1.79, frontZ - 0.88);
  const kopiCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.035, 0.13, 12),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.32 }),
  );
  kopiCup.position.y = 0.075;
  const cupLid = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.015, 12), roofMat);
  cupLid.position.y = 0.145;
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.09, 6), greenAccentMat);
  straw.position.set(0.012, 0.18, 0);
  straw.rotation.z = -0.18;
  cupHolder.add(kopiCup, cupLid, straw);
  cabGroup.add(cupHolder);

  const eTollReader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.2), carbonMat);
  eTollReader.position.set(-0.88, 1.78, frontZ - 0.96);
  const eTollGlow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.008, 0.12), new THREE.MeshBasicMaterial({ color: '#10b981' }));
  eTollGlow.position.y = 0.022;
  eTollReader.add(eTollGlow);
  cabGroup.add(eTollReader);

  // Driver's Ergonomic Air-Suspension Seat (behind driver camera eye)
  const seatGroup = new THREE.Group();
  seatGroup.position.set(0.62, 0.98, frontZ - 2.02);
  const seatBasePed = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), darkTrimMat);
  seatBasePed.position.y = 0.17;
  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), seatMat);
  seatCushion.position.set(0, 0.38, 0.04);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 0.12), seatMat);
  seatBack.position.set(0, 0.8, -0.2);
  seatBack.rotation.x = -0.12;
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.11), leatherDarkMat);
  headrest.position.set(0, 1.28, -0.26);
  const bolsterL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.18), leatherDarkMat);
  bolsterL.position.set(0.28, 0.74, -0.12);
  const bolsterR = bolsterL.clone();
  bolsterR.position.x = -0.28;
  const beltStrap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.025), redAccentMat);
  beltStrap.position.set(0.16, 0.78, -0.12);
  beltStrap.rotation.z = 0.22;
  seatGroup.add(seatBasePed, seatCushion, seatBack, headrest, bolsterL, bolsterR, beltStrap);
  cabGroup.add(seatGroup);

  // Entrance farebox / karcis tray on right front corner
  const fareBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.76, 0.28), carbonMat);
  fareBox.position.set(-W / 2 + 0.48, 1.36, frontZ - 1.56);
  const fareTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.22), amberAccentMat);
  fareTop.position.y = 0.41;
  fareBox.add(fareTop);
  cabGroup.add(fareBox);

  // Front Passenger Cabin Preview (2 rows of seats + handrail poles behind cockpit for full 360° interior view!)
  const aisleStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.015, 2.8),
    new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.85 }),
  );
  aisleStrip.position.set(0, 0.99, frontZ - 3.6);
  cabGroup.add(aisleStrip);

  for (let row = 0; row < 2; row++) {
    const rz = frontZ - 2.95 - row * 0.92;
    for (const sx of [-1, 1]) {
      if (row === 0 && sx === 1) continue; // space behind driver seat
      const pSeat = new THREE.Group();
      pSeat.position.set(sx * (W / 2 - 0.56), 0.98, rz);
      const pCush = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.1, 0.46), seatMat);
      pCush.position.y = 0.36;
      const pBack = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.62, 0.1), seatMat);
      pBack.position.set(0, 0.68, -0.2);
      const pLeg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.34), darkTrimMat);
      pLeg.position.y = 0.17;
      pSeat.add(pCush, pBack, pLeg);
      cabGroup.add(pSeat);
    }
  }
  for (const px of [-0.46, 0.46]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.25, 10), brushedAluMat);
    pole.position.set(px, 2.1, frontZ - 2.65);
    cabGroup.add(pole);
  }

  // Angled Multimedia Infotainment Tablet on Articulated Brushed-Metal Arm
  const tabletMount = new THREE.Group();
  tabletMount.position.set(0.06, 1.88, frontZ - 1.06);
  const ramArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 10), brushedAluMat);
  ramArm.position.set(0, -0.14, 0.04);
  ramArm.rotation.x = 0.4;
  const tabletPivot = new THREE.Group();
  tabletPivot.rotation.set(0.22, -0.32, 0);
  const tabBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.29, 0.028), carbonMat);
  const tabBezel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.27, 0.01), glossBlackMat);
  tabBezel.position.z = -0.014;
  const tabScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.415, 0.245),
    new THREE.MeshBasicMaterial({ map: tabletTex }),
  );
  tabScreen.position.z = -0.021;
  tabScreen.rotation.y = Math.PI;
  tabletPivot.add(tabBody, tabBezel, tabScreen);
  tabletMount.add(ramArm, tabletPivot);
  cabGroup.add(tabletMount);

  // Overhead Multimedia TV 1 & 2 (framed LED screens with live animated broadcast canvas!)
  const tvMat = new THREE.MeshBasicMaterial({ map: tvTex });
  const tvBezelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.55 });
  const tvFrontMesh = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.54, 0.08), tvBezelMat);
  const tvFrontScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.44), tvMat);
  tvFrontScreen.position.z = -0.045;
  tvFrontScreen.rotation.y = Math.PI;
  tvFrontMesh.add(tvFrontScreen);
  tvFrontMesh.position.set(-0.1, 2.9, frontZ - 0.62);
  tvFrontMesh.visible = mods.tvLevel >= 1;
  cabGroup.add(tvFrontMesh);

  const tvRearMesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 0.08), tvBezelMat);
  const tvRearScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), tvMat);
  tvRearScreen.position.z = -0.045;
  tvRearScreen.rotation.y = Math.PI;
  tvRearMesh.add(tvRearScreen);
  tvRearMesh.position.set(0, glassY + glassH / 2 - 0.3, midZ);
  tvRearMesh.visible = mods.tvLevel >= 2;
  extGroup.add(tvRearMesh);

  // A-pillars with interior grab handles, top brow visor, sun shades & rear-view passenger mirror
  for (const px of [-W / 2 + 0.08, W / 2 - 0.08]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.88, 0.14), glossBlackMat);
    aPillar.position.set(px, 2.48, frontZ - 0.16);
    aPillar.rotation.x = -0.14;
    cabGroup.add(aPillar);
    const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.52, 8), brushedAluMat);
    grab.position.set(px * 0.92, 2.38, frontZ - 0.28);
    grab.rotation.x = -0.14;
    cabGroup.add(grab);
  }
  const browVisor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.34, 1.48), darkTrimMat);
  browVisor.position.set(0, 3.22, frontZ - 0.78);
  cabGroup.add(browVisor);

  for (const sx of [-0.55, 0.62]) {
    const sunShade = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.18, 0.025),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 }),
    );
    sunShade.position.set(sx, 3.01, frontZ - 0.38);
    sunShade.rotation.x = 0.24;
    cabGroup.add(sunShade);
  }

  // Interior ceiling rear-view passenger mirror
  const cabinMirror = new THREE.Group();
  cabinMirror.position.set(0.0, 2.94, frontZ - 0.42);
  const cmStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8), brushedAluMat);
  cmStem.position.y = 0.1;
  const cmBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.04), glossBlackMat);
  const cmGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.38, 0.1),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.08, metalness: 0.92 }),
  );
  cmGlass.position.z = -0.022;
  cmGlass.rotation.y = Math.PI;
  cabinMirror.add(cmStem, cmBody, cmGlass);
  cabGroup.add(cabinMirror);

  // Side mirrors inside cab (live render target)
  const mirrorLeftMat = new THREE.MeshBasicMaterial({ map: mirrorFallbackTex });
  const mirrorRightMat = new THREE.MeshBasicMaterial({ map: mirrorFallbackTex });
  const makeCabMirror = (x: number, mat: THREE.MeshBasicMaterial) => {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.66, 0.12), glossBlackMat);
    housing.position.set(x, 2.38, frontZ - 0.22);
    housing.rotation.y = x > 0 ? -0.28 : 0.28;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.58), mat);
    face.position.set(0, 0, -0.065);
    face.rotation.y = Math.PI;
    housing.add(face);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.055), brushedAluMat);
    arm.position.set(x > 0 ? -0.18 : 0.18, 0.22, 0.05);
    housing.add(arm);
    cabGroup.add(housing);
  };
  makeCabMirror(W / 2 + 0.18, mirrorLeftMat);
  makeCabMirror(-W / 2 - 0.18, mirrorRightMat);

  // Steering Column Shroud + Ignition Key + Dual Stalks (Blinker Left / Wiper & Retarder Right)
  const colShroud = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.44), darkTrimMat);
  colShroud.position.set(0.62, 1.78, frontZ - 1.0);
  colShroud.rotation.x = -0.52;
  cabGroup.add(colShroud);

  const blinkerStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.22, 8), darkTrimMat);
  blinkerStalk.rotation.z = Math.PI / 2;
  blinkerStalk.position.set(0.8, 1.83, frontZ - 1.08);
  const stalkTipL = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.04, 8), amberAccentMat);
  stalkTipL.rotation.z = Math.PI / 2;
  stalkTipL.position.x = 0.1;
  blinkerStalk.add(stalkTipL);
  cabGroup.add(blinkerStalk);

  const wiperStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.22, 8), darkTrimMat);
  wiperStalk.rotation.z = Math.PI / 2;
  wiperStalk.position.set(0.44, 1.83, frontZ - 1.08);
  const stalkTipR = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.04, 8), blueAccentMat);
  stalkTipR.rotation.z = Math.PI / 2;
  stalkTipR.position.x = -0.1;
  wiperStalk.add(stalkTipR);
  cabGroup.add(wiperStalk);

  // Ignition key cylinder + fob
  const keyFob = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.06, 0.016), redAccentMat);
  keyFob.position.set(0.48, 1.73, frontZ - 1.12);
  cabGroup.add(keyFob);

  // Sculpted Leather Multi-Function Steering Wheel with red 12-o'clock stripe & chrome hub ring
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.62, 1.88, frontZ - 1.2);
  steeringWheel.rotation.x = -0.52;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.034, 14, 36), leatherDarkMat);
  const topStripe = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.037, 10, 10, 0.18), redAccentMat);
  topStripe.rotation.z = Math.PI / 2 - 0.09;
  const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.065, 18), darkTrimMat);
  hubBoss.rotation.x = Math.PI / 2;
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.008, 8, 22), brushedAluMat);
  hubRing.position.z = -0.034;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.056, 0.034), brushedAluMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.3, 0.034), brushedAluMat);
  spokeV.position.y = -0.15;
  for (const bx of [-0.18, 0.18]) {
    const thumbPod = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.048, 0.022), glossBlackMat);
    thumbPod.position.set(bx, 0, -0.02);
    steeringWheel.add(thumbPod);
  }
  steeringWheel.add(rim, topStripe, hubBoss, hubRing, spokeH, spokeV);
  cabGroup.add(steeringWheel);

  // Recessed Digital Instrument Cluster Hood + Live CanvasTexture Gauge Screen
  const clusterHood = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.25, 0.18), leatherDarkMat);
  clusterHood.position.set(0.62, 1.9, frontZ - 0.88);
  clusterHood.rotation.x = 0.22;
  const clusterPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.21),
    new THREE.MeshBasicMaterial({ map: clusterTex }),
  );
  clusterPanel.position.set(0, -0.005, -0.093);
  clusterPanel.rotation.y = Math.PI;
  clusterHood.add(clusterPanel);
  cabGroup.add(clusterHood);

  // 1) Animated 3D Rem Tangan / Parking Brake Lever (P) on Left Side Console Pod
  const abPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.22), amberAccentMat);
  abPlate.position.set(1.04, 1.67, frontZ - 1.18);
  cabGroup.add(abPlate);
  const airBrakeLever = new THREE.Group();
  airBrakeLever.position.set(1.04, 1.68, frontZ - 1.18);
  const abStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.27, 10), chromeMat);
  abStem.position.y = 0.135;
  const abKnob = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.058, 0.13), redAccentMat);
  abKnob.position.y = 0.28;
  airBrakeLever.add(abStem, abKnob);
  cabGroup.add(airBrakeLever);

  // 2) Animated 3D Tuas Rem Angin / Retarder (ON/OFF) on Right Side of Center Pod
  const retBase = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.05, 14), carbonMat);
  retBase.position.set(0.24, 1.6, frontZ - 1.06);
  cabGroup.add(retBase);
  const retarderLever = new THREE.Group();
  retarderLever.position.set(0.24, 1.62, frontZ - 1.06);
  const retStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.26, 8), brushedAluMat);
  retStem.position.y = 0.13;
  const retKnob = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.1), blueAccentMat);
  retKnob.position.y = 0.265;
  const retLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.02), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
  retLed.position.set(0, 0.292, -0.025);
  retarderLever.add(retStem, retKnob, retLed);
  cabGroup.add(retarderLever);

  // 3) Animated 3D 6-Speed H-Pattern Gear Shifter Lever with Rubber Boot
  const boot = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.12, 12), rubberMat);
  boot.position.set(0.11, 1.62, frontZ - 1.38);
  cabGroup.add(boot);
  const gearLever = new THREE.Group();
  gearLever.position.set(0.11, 1.59, frontZ - 1.38);
  const glStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.36, 10), chromeMat);
  glStem.position.y = 0.18;
  const glKnob = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), leatherDarkMat);
  glKnob.position.y = 0.37;
  const glCap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 12), brushedAluMat);
  glCap.position.y = 0.415;
  gearLever.add(glStem, glKnob, glCap);
  cabGroup.add(gearLever);

  // Floor Pedals — ALL 3 REALISTIC PEDALS: KOPLING (Clutch), REM (Brake), GAS (Accelerator)
  const makePedalAssembly = (
    x: number,
    z: number,
    padW: number,
    padH: number,
    trimMat: THREE.Material,
  ): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.0, z);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.26, 0.028), brushedAluMat);
    arm.position.set(0, 0.13, 0.06);
    arm.rotation.x = -0.35;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.028, padH), rubberMat);
    pad.position.set(0, 0.05, 0.0);
    const accent = new THREE.Mesh(new THREE.BoxGeometry(padW * 0.85, 0.01, 0.028), trimMat);
    accent.position.set(0, 0.068, -padH * 0.22);
    pivot.add(arm, pad, accent);
    cabGroup.add(pivot);
    return pivot;
  };

  const clutchPedalMesh = makePedalAssembly(0.84, frontZ - 1.18, 0.125, 0.19, blueAccentMat);
  clutchPedalMesh.rotation.x = 0.46;

  const brakePedalMesh = makePedalAssembly(0.64, frontZ - 1.16, 0.145, 0.21, redAccentMat);
  brakePedalMesh.rotation.x = 0.48;

  const gasPedalMesh = makePedalAssembly(0.45, frontZ - 1.14, 0.105, 0.29, greenAccentMat);
  gasPedalMesh.rotation.x = 0.52;

  // Initial draw for crisp cockpit displays right on spawn
  const updateCockpitDisplays = (st: CockpitDisplayState) => {
    // 1. Digital Instrument Cluster (512x192)
    if (clusterCtx) {
      const c = clusterCtx;
      c.fillStyle = '#070f1a';
      c.fillRect(0, 0, 512, 192);
      c.strokeStyle = '#1e3a5f';
      c.lineWidth = 3;
      c.strokeRect(4, 4, 504, 184);

      // Speedometer arc (left)
      c.beginPath();
      c.arc(128, 118, 68, Math.PI * 0.8, Math.PI * 2.2);
      c.strokeStyle = '#1e293b';
      c.lineWidth = 10;
      c.stroke();
      const spdRatio = Math.min(1, st.speedKmh / 120);
      c.beginPath();
      c.arc(128, 118, 68, Math.PI * 0.8, Math.PI * (0.8 + spdRatio * 1.4));
      c.strokeStyle = st.speedKmh > 85 ? '#ef4444' : '#38bdf8';
      c.lineWidth = 10;
      c.stroke();
      c.fillStyle = '#f8fafc';
      c.font = 'bold 42px monospace';
      c.textAlign = 'center';
      c.fillText(String(Math.round(st.speedKmh)), 128, 128);
      c.fillStyle = '#94a3b8';
      c.font = 'bold 13px sans-serif';
      c.fillText('KM/J', 128, 150);

      // RPM arc (right)
      c.beginPath();
      c.arc(384, 118, 68, Math.PI * 0.8, Math.PI * 2.2);
      c.strokeStyle = '#1e293b';
      c.lineWidth = 10;
      c.stroke();
      const rpmR = Math.max(0.05, Math.min(1, st.rpmRatio));
      c.beginPath();
      c.arc(384, 118, 68, Math.PI * 0.8, Math.PI * (0.8 + rpmR * 1.4));
      c.strokeStyle = rpmR > 0.82 ? '#ef4444' : '#22c55e';
      c.lineWidth = 10;
      c.stroke();
      c.fillStyle = '#e2e8f0';
      c.font = 'bold 28px monospace';
      c.fillText(`${(rpmR * 3).toFixed(1)}`, 384, 124);
      c.fillStyle = '#94a3b8';
      c.font = 'bold 12px sans-serif';
      c.fillText('×1000 RPM', 384, 148);

      // Center Gear + BBM + Air Pressure
      c.fillStyle = '#f59e0b';
      c.font = 'bold 44px monospace';
      c.fillText(st.gearLabel, 256, 102);

      // BBM bar
      c.fillStyle = '#94a3b8';
      c.font = 'bold 12px sans-serif';
      c.fillText(`BBM ${Math.round(st.fuelPct)}%`, 256, 130);
      c.fillStyle = '#1e293b';
      c.fillRect(204, 136, 104, 12);
      c.fillStyle = st.fuelPct < 18 ? '#ef4444' : st.fuelPct < 38 ? '#f59e0b' : '#22c55e';
      c.fillRect(204, 136, 104 * Math.max(0, Math.min(1, st.fuelPct / 100)), 12);

      c.fillStyle = '#38bdf8';
      c.font = 'bold 12px monospace';
      c.fillText(`ANGIN ${st.airBar.toFixed(1)} BAR`, 256, 168);

      // Top telltale lamps
      const leftOn = (st.blinker === 'left' || st.blinker === 'hazard') && Math.floor(st.timeSec * 3) % 2 === 0;
      const rightOn = (st.blinker === 'right' || st.blinker === 'hazard') && Math.floor(st.timeSec * 3) % 2 === 0;
      c.font = 'bold 20px sans-serif';
      c.fillStyle = leftOn ? '#22c55e' : '#1e293b';
      c.fillText('◀', 36, 32);
      c.fillStyle = rightOn ? '#22c55e' : '#1e293b';
      c.fillText('▶', 476, 32);
      c.font = 'bold 12px sans-serif';
      c.fillStyle = st.airBrake ? '#ef4444' : '#334155';
      c.fillText('(P)', 210, 28);
      c.fillStyle = st.retarderOn ? '#38bdf8' : '#334155';
      c.fillText('RET', 256, 28);
      c.fillStyle = st.headlights ? '#fde047' : '#334155';
      c.fillText('LMP', 302, 28);
      c.fillStyle = st.doorsOpen ? '#f97316' : '#334155';
      c.fillText('PNT', 162, 28);

      clusterTex.needsUpdate = true;
    }

    // 2. Angled Multimedia Tablet (512x320)
    if (tabletCtx) {
      const c = tabletCtx;
      c.fillStyle = '#0c1522';
      c.fillRect(0, 0, 512, 320);

      // Status bar
      c.fillStyle = '#142235';
      c.fillRect(0, 0, 512, 36);
      c.fillStyle = '#f8fafc';
      c.font = 'bold 16px monospace';
      c.textAlign = 'left';
      c.fillText(`${st.clockStr} WIB`, 16, 24);
      c.textAlign = 'right';
      c.fillStyle = '#38bdf8';
      c.font = 'bold 13px sans-serif';
      c.fillText(`GPS AKTIF · AC ${st.acLevel > 0 ? '21°C' : 'OFF'}`, 496, 24);

      // Left Card: Mini Navigation Route Map
      c.fillStyle = '#111d2d';
      c.fillRect(14, 48, 250, 210);
      c.strokeStyle = '#0284c7';
      c.lineWidth = 2;
      c.strokeRect(14, 48, 250, 210);
      // Stylized road line & bus marker
      c.strokeStyle = '#1e293b';
      c.lineWidth = 14;
      c.beginPath();
      c.moveTo(48, 240);
      c.quadraticCurveTo(130, 155, 195, 78);
      c.stroke();
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(48, 240);
      c.quadraticCurveTo(130, 155, 195, 78);
      c.stroke();
      c.fillStyle = '#f59e0b';
      c.beginPath();
      c.arc(110, 174, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e2e8f0';
      c.textAlign = 'left';
      c.font = 'bold 14px sans-serif';
      c.fillText(st.poiName.slice(0, 22), 24, 72);
      c.fillStyle = '#38bdf8';
      c.font = 'bold 13px monospace';
      c.fillText(`${Math.round(st.poiDistM)} m · ${st.streetName.slice(0, 18)}`, 24, 244);

      // Right Top Card: Music / Radio / YouTube Equalizer
      c.fillStyle = '#17192b';
      c.fillRect(278, 48, 220, 114);
      c.strokeStyle = st.musicOn ? '#a78bfa' : '#334155';
      c.lineWidth = 2;
      c.strokeRect(278, 48, 220, 114);
      c.fillStyle = '#c4b5fd';
      c.font = 'bold 12px sans-serif';
      c.fillText(st.musicOn ? '♫ SEDANG DIPUTAR' : '♫ MUSIK NONAKTIF', 292, 72);
      c.fillStyle = '#ffffff';
      c.font = 'bold 16px sans-serif';
      c.fillText(st.musicLabel.slice(0, 18), 292, 98);
      // Equalizer bars
      for (let i = 0; i < 12; i++) {
        const bh = st.musicOn ? 10 + Math.abs(Math.sin(st.timeSec * 6.5 + i * 0.8)) * 30 : 6;
        c.fillStyle = st.musicOn ? '#a78bfa' : '#334155';
        c.fillRect(292 + i * 15, 148 - bh, 10, bh);
      }

      // Right Bottom Card: Cabin TV & Status
      c.fillStyle = '#0f242c';
      c.fillRect(278, 174, 220, 84);
      c.strokeStyle = st.tvOn ? '#22d3ee' : '#334155';
      c.lineWidth = 2;
      c.strokeRect(278, 174, 220, 84);
      c.fillStyle = st.tvOn ? '#67e8f9' : '#64748b';
      c.font = 'bold 14px sans-serif';
      c.fillText(st.tvOn ? '📺 TV KABIN ON' : '📺 TV KABIN OFF', 292, 204);
      c.fillStyle = '#e2e8f0';
      c.font = 'bold 12px monospace';
      c.fillText(`REM ANGIN: ${st.retarderOn ? 'ON' : 'OFF'}`, 292, 232);

      // Bottom Dock Bar
      c.fillStyle = '#111b2a';
      c.fillRect(0, 272, 512, 48);
      const dockItems = ['NAV', 'MUSIK', 'YT', 'TV', 'AC', 'MENU'];
      dockItems.forEach((lbl, idx) => {
        c.fillStyle = idx === 0 ? '#0284c7' : idx === 2 ? '#dc2626' : '#1e293b';
        c.fillRect(16 + idx * 82, 280, 68, 30);
        c.fillStyle = '#ffffff';
        c.font = 'bold 12px sans-serif';
        c.textAlign = 'center';
        c.fillText(lbl, 50 + idx * 82, 300);
      });

      tabletTex.needsUpdate = true;
    }

    // 3. Overhead Cabin TV Screen
    if (tvCtx) {
      const c = tvCtx;
      if (!st.tvOn) {
        c.fillStyle = '#090e17';
        c.fillRect(0, 0, 384, 216);
        c.fillStyle = '#1e293b';
        c.font = 'bold 16px sans-serif';
        c.textAlign = 'center';
        c.fillText('TV KABIN OFF', 192, 114);
      } else {
        const grad = c.createLinearGradient(0, 0, 384, 216);
        grad.addColorStop(0, '#0f3f60');
        grad.addColorStop(1, '#1d7564');
        c.fillStyle = grad;
        c.fillRect(0, 0, 384, 216);
        c.fillStyle = '#facc15';
        c.font = 'bold 26px sans-serif';
        c.textAlign = 'center';
        c.fillText('RIAU ENTERTAINMENT', 192, 92);
        c.fillStyle = '#ffffff';
        c.font = 'bold 16px sans-serif';
        c.fillText(st.musicLabel, 192, 128);
        c.fillStyle = '#0f172a';
        c.fillRect(0, 178, 384, 38);
        c.fillStyle = '#38bdf8';
        c.font = 'bold 14px monospace';
        const tickerX = 384 - ((st.timeSec * 65) % 620);
        c.textAlign = 'left';
        c.fillText(`Tujuan: ${st.poiName} · Selamat Jalan!`, tickerX, 202);
      }
      tvTex.needsUpdate = true;
    }
  };
  updateCockpitDisplays({
    speedKmh: 0,
    rpmRatio: 0.14,
    gearLabel: 'N',
    fuelPct: 100,
    airBar: 8.6,
    blinker: 'off',
    headlights: false,
    airBrake: false,
    retarderOn: false,
    doorsOpen: false,
    clockStr: '08:00',
    poiName: 'Kantor Pool',
    poiDistM: 0,
    streetName: 'Jl. Jend. Sudirman',
    musicOn: true,
    musicLabel: 'Zapin Melayu',
    tvOn: false,
    acLevel: mods.acLevel,
    timeSec: 0,
  });

  // Cabin ceiling dome light (real PointLight toggled by user!)
  const cabinLight = new THREE.PointLight('#ffe8b6', 0, 12, 1.6);
  cabinLight.position.set(0, 2.95, frontZ - 2.0);
  body.add(cabinLight);

  // Pantograph-style Wipers
  const makeWiper = (x: number) => {
    const wg = new THREE.Group();
    wg.position.set(x, 1.68, frontZ + 0.04);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.94, 0.035), glossBlackMat);
    arm.position.y = 0.46;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.86, 0.03), rubberMat);
    blade.position.y = 0.62;
    wg.add(arm, blade);
    return wg;
  };
  const wiperL = makeWiper(0.55);
  const wiperR = makeWiper(-0.55);
  body.add(wiperL, wiperR);

  // --- 7. MULTI-SPOKE ALLOY WHEELS WITH ROUNDED TIRE SHOULDERS ---
  const spokeGeo = new THREE.BoxGeometry(0.41, 0.28, 0.042);
  const makeWheel = (x: number, z: number, isFront: boolean, parent: THREE.Object3D): BusWheel => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.54, z);
    parent.add(pivot);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.36, 24), rubberMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    pivot.add(tire);

    // Rounded tire sidewall rings
    const sideRingGeo = new THREE.TorusGeometry(0.42, 0.11, 10, 24);
    for (const sy of [-0.14, 0.14]) {
      const sr = new THREE.Mesh(sideRingGeo, rubberMat);
      sr.rotation.x = Math.PI / 2;
      sr.position.y = sy;
      tire.add(sr);
    }

    // Recessed deep-dish alloy rim + 8 radial spokes + chrome center hub
    const rimBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.37, 20), darkTrimMat);
    tire.add(rimBarrel);
    const rimLip = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.032, 10, 24), rimMat);
    rimLip.rotation.x = Math.PI / 2;
    rimLip.position.y = x < 0 ? -0.18 : 0.18;
    tire.add(rimLip);

    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.z = Math.PI / 2;
      spoke.rotation.y = (s * Math.PI) / 4;
      tire.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.43, 14), chromeMat);
    tire.add(hub);

    return { pivot, spin: tire, isFront };
  };

  const wheels: BusWheel[] = [
    makeWheel(-W / 2 + 0.04, wb, true, root),
    makeWheel(W / 2 - 0.04, wb, true, root),
    makeWheel(-W / 2 + 0.04, 0, false, root),
    makeWheel(W / 2 - 0.04, 0, false, root),
  ];
  if (theme === 'luxury') {
    // Double-axle rear tag wheels for executive coach look
    wheels.push(
      makeWheel(-W / 2 + 0.04, -1.35, false, root),
      makeWheel(W / 2 - 0.04, -1.35, false, root),
    );
  }

  // Articulated trailer for MetroFlex G18 (also sculpted!)
  let trailerRoot: THREE.Group | undefined;
  let trailerBody: THREE.Group | undefined;
  let trailerWheels: BusWheel[] | undefined;
  let bellows: THREE.Group | undefined;
  if (spec.type === 'articulated' && spec.trailerLength) {
    const TL = spec.trailerLength;
    trailerRoot = new THREE.Group();
    trailerRoot.rotation.order = 'YXZ';
    trailerBody = new THREE.Group();
    trailerBody.rotation.order = 'YXZ';
    trailerRoot.add(trailerBody);

    const tLower = new THREE.Mesh(
      extrudeSideProfile(buildRoundedHullShape(-TL, 0.1, lowerBot, lowerTop, 0.08), W, 0.08, 0.09, 3),
      paintMat,
    );
    tLower.castShadow = true;
    trailerBody.add(tLower);

    const tStripe = new THREE.Mesh(
      extrudeSideProfile(buildRoundedHullShape(-TL + 0.18, 0.02, 1.06, 1.24, 0.04), W + 0.04, 0.025, 0.025, 2),
      accentMat,
    );
    trailerBody.add(tStripe);

    const tGlass = new THREE.Mesh(
      extrudeSideProfile(buildRoundedHullShape(-TL + 0.08, 0.0, lowerTop + 0.02, lowerTop + glassH, 0.1), W - 0.05, 0.05, 0.06, 3),
      glassMat,
    );
    trailerBody.add(tGlass);

    const tRoof = new THREE.Mesh(
      extrudeSideProfile(buildAeroRoofShape(-TL, 0.05, topRoofY, 0.34), W + 0.02, 0.06, 0.06, 3),
      roofMat,
    );
    trailerBody.add(tRoof);

    for (const m of brakeMeshes) {
      trailerBody.add(m);
      m.position.z = -TL - 0.06;
    }
    [leftBlinkers[1], rightBlinkers[1]].forEach((m) => {
      trailerBody!.add(m);
      m.position.z = -TL - 0.07;
    });

    bellows = new THREE.Group();
    const belMat = new THREE.MeshStandardMaterial({ color: '#22272e', roughness: 0.9 });
    for (let k = -2; k <= 2; k++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18 + (k % 2) * 0.08, 2.56, 0.26), belMat);
      rib.position.set(0, 1.85, k * 0.3);
      bellows.add(rib);
    }

    trailerWheels = [
      makeWheel(-W / 2 + 0.04, -TL + 1.8, false, trailerRoot),
      makeWheel(W / 2 - 0.04, -TL + 1.8, false, trailerRoot),
    ];

    if (spec.fuelType === 'diesel') {
      const tPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.46, 12), chromeMat);
      tPipe.rotation.x = Math.PI / 2 - 0.16;
      tPipe.position.set(exhaustLocalPos.x, exhaustLocalPos.y + 0.04, -TL - 0.04);
      trailerBody.add(tPipe);
    }
  }

  return {
    spec,
    root,
    body,
    extGroup,
    cabGroup,
    doorFront,
    doorBack,
    steeringWheel,
    wiperL,
    wiperR,
    wheels,
    headlightMeshes,
    parkingLightMeshes,
    brakeMeshes,
    leftBlinkers,
    rightBlinkers,
    strobeMeshes,
    wingGroup,
    tvFrontMesh,
    tvRearMesh,
    spotLeft,
    spotRight,
    spotTarget,
    beamLeft,
    beamRight,
    beamMaterial,
    cabinLight,
    airBrakeLever,
    retarderLever,
    gearLever,
    clutchPedalMesh,
    gasPedalMesh,
    brakePedalMesh,
    ledSignTex,
    paintMaterials,
    interiorMaterials,
    rimMaterials,
    mirrorLeftMat,
    mirrorRightMat,
    trailerRoot,
    trailerBody,
    trailerWheels,
    bellows,
    frontOffsetZ: frontZ,
    midOffsetZ: midZ,
    exhaustLocalPos,
    applyMods(next: BusModState) {
      paintMaterials.forEach((m) => m.color.set(next.liveryHex));
      interiorMaterials.forEach((m) => m.color.set(next.interiorHex));
      rimMaterials.forEach((m) => m.color.set(next.rimHex));
      wingGroup.visible = next.roofWing;
      tvFrontMesh.visible = next.tvLevel >= 1;
      tvRearMesh.visible = next.tvLevel >= 2;
      strobeMeshes.forEach((sm) => {
        sm.visible = next.strobeLed;
      });
    },
    setDestination(lineCode: string, text: string) {
      updateLedSignCanvas(ledSignTex, lineCode, text);
    },
    updateCockpitDisplays,
    dispose() {
      ledSignTex.dispose();
      clusterTex.dispose();
      tabletTex.dispose();
      tvTex.dispose();
      beamGeo.dispose();
      beamMaterial.dispose();
      itashaTex?.dispose();
    },
  };
}
