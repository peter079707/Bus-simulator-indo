import * as THREE from 'three';
import type { BusModState, BusSpec } from './types';
import { createLedSignTexture, updateLedSignCanvas } from './textures';
import { createItashaWrapTexture } from './catalogAssets';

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
  cabinLight: THREE.PointLight;
  airBrakeLever: THREE.Group;
  gearLever: THREE.Group;
  gasPedalMesh: THREE.Mesh;
  brakePedalMesh: THREE.Mesh;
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
  dispose: () => void;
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

  // --- 6. COCKPIT INTERIOR + MULTIMEDIA TV MODS ---
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 0.68, 1.02), interiorMat);
  dashBase.position.set(0, 1.4, frontZ - 0.68);
  cabGroup.add(dashBase);

  const dashAccent = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.1, 1.04), seatMat);
  dashAccent.position.set(0, 1.72, frontZ - 0.68);
  cabGroup.add(dashAccent);

  // Overhead Multimedia TV 1 & 2 (framed LED screens)
  const tvMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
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

  for (const px of [-W / 2 + 0.08, W / 2 - 0.08]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.85, 0.14), glossBlackMat);
    aPillar.position.set(px, 2.48, frontZ - 0.16);
    aPillar.rotation.x = -0.14;
    cabGroup.add(aPillar);
  }
  const browVisor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.34, 1.38), darkTrimMat);
  browVisor.position.set(0, 3.22, frontZ - 0.78);
  cabGroup.add(browVisor);

  // Side mirrors inside cab (live render target)
  const mirrorLeftMat = new THREE.MeshBasicMaterial({ map: mirrorFallbackTex });
  const mirrorRightMat = new THREE.MeshBasicMaterial({ map: mirrorFallbackTex });
  const makeCabMirror = (x: number, mat: THREE.MeshBasicMaterial) => {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.64, 0.12), glossBlackMat);
    housing.position.set(x, 2.38, frontZ - 0.22);
    housing.rotation.y = x > 0 ? -0.28 : 0.28;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.56), mat);
    face.position.set(0, 0, -0.065);
    face.rotation.y = Math.PI;
    housing.add(face);
    cabGroup.add(housing);
  };
  makeCabMirror(W / 2 + 0.18, mirrorLeftMat);
  makeCabMirror(-W / 2 - 0.18, mirrorRightMat);

  // Contoured Steering Wheel with center airbag boss
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.62, 1.88, frontZ - 1.18);
  steeringWheel.rotation.x = -0.52;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.036, 12, 32), rubberMat);
  const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.06, 16), darkTrimMat);
  hubBoss.rotation.x = Math.PI / 2;
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.048, 0.036), rimMat);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.3, 0.036), rimMat);
  spokeV.position.y = -0.15;
  steeringWheel.add(rim, hubBoss, spokeH, spokeV);
  cabGroup.add(steeringWheel);

  // Subtle recessed instrument cluster & wiper/light steering stalks inside cockpit
  const clusterPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.2, 0.08),
    new THREE.MeshBasicMaterial({ color: '#0c1a2a' }),
  );
  clusterPanel.position.set(0.62, 1.86, frontZ - 0.86);
  clusterPanel.rotation.x = -0.32;
  const clusterGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.13),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  clusterGlow.position.set(0, 0, -0.042);
  clusterGlow.rotation.y = Math.PI;
  clusterPanel.add(clusterGlow);
  cabGroup.add(clusterPanel);

  // Animated 3D Air Brake (Parking) Lever on left side console
  const airBrakeLever = new THREE.Group();
  airBrakeLever.position.set(1.06, 1.78, frontZ - 1.02);
  const abStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.26, 8), chromeMat);
  abStem.position.y = 0.13;
  const abKnob = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.055, 0.12),
    new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }),
  );
  abKnob.position.y = 0.27;
  airBrakeLever.add(abStem, abKnob);
  cabGroup.add(airBrakeLever);

  // Animated 3D Gear Shifter Lever on inner console
  const gearLever = new THREE.Group();
  gearLever.position.set(0.18, 1.72, frontZ - 1.12);
  const glStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.34, 8), chromeMat);
  glStem.position.y = 0.17;
  const glKnob = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), glossBlackMat);
  glKnob.position.y = 0.35;
  gearLever.add(glStem, glKnob);
  cabGroup.add(gearLever);

  // Floor Gas & Air-Brake Pedals inside cabin (visibly tilt when pressed!)
  const brakePedalMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.03, 0.22),
    new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.55 }),
  );
  brakePedalMesh.position.set(0.7, 1.02, frontZ - 1.14);
  brakePedalMesh.rotation.x = 0.48;
  cabGroup.add(brakePedalMesh);

  const gasPedalMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.03, 0.28),
    new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.55 }),
  );
  gasPedalMesh.position.set(0.48, 1.03, frontZ - 1.14);
  gasPedalMesh.rotation.x = 0.52;
  cabGroup.add(gasPedalMesh);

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
    cabinLight,
    airBrakeLever,
    gearLever,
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
    dispose() {
      ledSignTex.dispose();
      itashaTex?.dispose();
    },
  };
}
