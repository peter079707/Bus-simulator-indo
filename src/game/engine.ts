import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BusAudioEngine } from './audio';
import { buildBusModel, type BuiltBus } from './busBuilder';
import { fetchOsrmRiauRoute, getFallbackRoute, getGeoAtU, getStreetNameAtU } from './osrm';
import { clearSaveData, loadSaveData, persistSaveData } from './storage';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import {
  BUS_SPECS,
  CAMERA_LABELS,
  DEFAULT_HEALTH,
  MOD_PRICES,
  createDefaultMod,
  formatRp,
  type BlinkerState,
  type BusHealthState,
  type BusModState,
  type BusSpec,
  type CameraView,
  type GameMode,
  type GpsMapData,
  type HornMode,
  type HudSnapshot,
  type MissionMode,
  type SaveData,
  type SteerControlMode,
  type TimePreset,
  type TrafficDensityMode,
  type WeatherType,
} from './types';
import { buildWorld, type BuiltWorld, type PoiNode } from './world';

const TRAFFIC_COUNTS: Record<TrafficDensityMode, number> = {
  sepi: 6,
  normal: 16,
  padat: 34,
};

interface TrafficCar {
  group: THREE.Group;
  dir: 1 | -1;
  u: number;
  baseLane: number;
  laneOff: number;
  targetLane: number;
  speed: number;
  maxSpeed: number;
  length: number;
  active: boolean;
  headlights: THREE.Mesh[];
  brakes: THREE.Mesh[];
  blinkerL: THREE.Mesh;
  blinkerR: THREE.Mesh;
  wheels: THREE.Object3D[];
  smoothPitch: number;
  passCooldown: number;
}

interface AmbientWalker {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  u: number;
  dir: 1 | -1;
  offset: number;
  phase: number;
}

interface MovingPassenger {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  duration: number;
}

interface PuffParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  grow: number;
  baseOpacity: number;
}

function extrudeProfileCenteredX(
  shape: THREE.Shape,
  width: number,
  bevelThickness = 0.08,
  bevelSize = 0.07,
  bevelSegments = 2,
): THREE.ExtrudeGeometry {
  const inner = Math.max(0.06, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: inner,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });
  geo.translate(0, 0, -inner / 2);
  // Maps 2D +X -> +Z (front), +Y -> +Y (up)
  geo.rotateY(-Math.PI / 2);
  return geo;
}

const _yAxis = new THREE.Vector3(0, 1, 0);
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _lookCur = new THREE.Vector3();
const _cTop = new THREE.Color();
const _cMid = new THREE.Color();
const _cHor = new THREE.Color();
const _cFog = new THREE.Color();
const _cSun = new THREE.Color();
const _cHemiSky = new THREE.Color();
const _cHemiGnd = new THREE.Color();

export class TrayekEropaEngine {
  private container: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private onSaveChange: (save: SaveData) => void;
  private onModeChange?: (mode: GameMode) => void;
  private miniMapCanvas: HTMLCanvasElement | null = null;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mirrorCam: THREE.PerspectiveCamera;
  private mirrorRT: THREE.WebGLRenderTarget | null = null;
  private tex: ProceduralTexturePack;
  private world: BuiltWorld;
  private audio: BusAudioEngine;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private ambientLight: THREE.AmbientLight;
  private rainPoints: THREE.Points;
  private rainPositions: Float32Array;

  private cars: TrafficCar[] = [];
  private walkers: AmbientWalker[] = [];
  private movingPax: MovingPassenger[] = [];
  private puffs: PuffParticle[] = [];
  private puffGeo = new THREE.SphereGeometry(0.18, 7, 5);
  private exhaustSpawnAccum = 0;
  private spraySpawnAccum = 0;

  private bus!: BuiltBus;
  private save: SaveData;
  private mode: GameMode = 'title';
  private previewBusId: string | null = null;
  private missionMode: MissionMode = 'kota';

  // Vehicle physics
  private pos = new THREE.Vector3();
  private heading = 0;
  private roadPitch = 0;
  private trailerHeading = 0;
  private trailerPos = new THREE.Vector3();
  private speed = 0;
  private steerAngle = 0;
  private wheelSteerInput = 0; // -1..1 from draggable on-screen steering wheel
  private bodyRoll = 0;
  private bodyPitch = 0;
  private kneelY = 0;
  private rpmRatio = 0;
  private manualGear = false;
  private gearIndex = 1;
  private lastGear = 1;
  private shiftTimer = 0;
  private shiftCooldown = 0;
  private airPressure = 100;
  private braking = false;
  private brakeApplied = false;
  private retarder = false;
  private doorsOpen = false;
  private doorSlide = 0;
  private blinker: BlinkerState = 'off';
  private blinkerTimer = 0;
  private blinkerPhase = false;
  private headlightsManual = false;
  private headlightsActive = false;
  private wipersOn = false;
  private wiperPhase = 0;
  private wiperLastSide = 1;
  private hornActive = false;
  private isRegen = false;
  private currentSlope = 0;

  // Camera
  private cameraView: CameraView = 0;
  private orbitAngle = 0.65;
  private titleOrbit = 0;
  private garageOrbit = 0.7;
  private shake = 0;

  // Mission / POI state
  private nextPoiIdx = 1; // 0 is Pool Depo, start heading to first stop
  private passengers = 8;
  private stopTimeLeft = 90;
  private stopServed = false;
  private stopServiceTimer = 0;
  private boardingCount = 0;
  private alightingCount = 0;
  private refueling = false;
  private safetyScore = 100;
  private harshCooldown = 0;
  private hitCooldown = 0;
  private engineOn = false;
  private engineStarting = false;
  private starterTimer = 0;
  private starterHintCooldown = 0;
  private sessionEarnings = 0;
  private sessionFines = 0;
  private sessionStops = 0;
  private toastText = '';
  private toastType: 'info' | 'warning' | 'danger' | 'success' = 'info';
  private toastTimer = 0;

  // Environment
  private clockHour = 8.8;
  private worldTime = 0;
  private timePreset: TimePreset = 'morning';
  private weather: WeatherType = 'clear';
  private trafficMode: TrafficDensityMode = 'normal';
  private rainIntensity = 0;
  private lightningFlash = 0;
  private thunderCooldown = 7;

  // Inputs
  private keys: Record<string, boolean> = {};
  private touch = { left: false, right: false, gas: false, brake: false };
  private gamepadPrevBtns: boolean[] = [];
  private gamepadConnected = false;
  private gamepadName = '';

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private mirrorFrame = 0;
  private saveAccum = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    onHud: (snap: HudSnapshot) => void,
    onSaveChange: (save: SaveData) => void,
    onModeChange?: (mode: GameMode) => void,
  ) {
    this.container = container;
    this.onHud = onHud;
    this.onSaveChange = onSaveChange;
    this.onModeChange = onModeChange;
    this.save = loadSaveData();
    this.timePreset = this.save.preferences.timePreset;
    this.weather = this.save.preferences.weather;
    this.trafficMode = this.save.preferences.trafficMode ?? 'normal';
    this.missionMode = this.save.preferences.missionMode;
    this.applyTimePresetClock(this.timePreset);

    this.audio = new BusAudioEngine();
    this.audio.setMuted(this.save.preferences.muted);

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog('#c9dde9', 145, 460);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(64, aspect, 0.2, 740);
    this.mirrorCam = new THREE.PerspectiveCamera(54, 0.55, 0.5, 220);

    if (!this.isSoftwareGl) {
      this.mirrorRT = new THREE.WebGLRenderTarget(256, 256, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
      });
    }

    this.hemiLight = new THREE.HemisphereLight('#b8d9f8', '#526846', 0.85);
    this.scene.add(this.hemiLight);
    this.ambientLight = new THREE.AmbientLight('#dce7f5', 0.22);
    this.scene.add(this.ambientLight);
    this.sunLight = new THREE.DirectionalLight('#fff2d6', 1.55);
    this.sunLight.position.set(80, 120, 40);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sunLight.shadow.camera, {
      left: -85,
      right: 85,
      top: 85,
      bottom: -85,
      near: 10,
      far: 320,
    });
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight, this.sunLight.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.tex = createProceduralTextures(maxAniso);

    // Load immediate Riau fallback route first (zero blank screen), then upgrade to live OSRM!
    this.world = buildWorld(this.scene, this.tex, getFallbackRoute(this.missionMode));
    void this.loadLiveOsrmRoute(this.missionMode);

    // Rain particles
    const rainCount = 1100;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 65;
      this.rainPositions[i * 3 + 1] = Math.random() * 26;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 65;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({ color: '#cbd5e1', size: 0.24, transparent: true, opacity: 0.0, depthWrite: false }),
    );
    this.rainPoints.frustumCulled = false;
    this.scene.add(this.rainPoints);

    this.buildTraffic();
    this.buildWalkers();
    this.buildPuffPool();

    this.placeBusAtPool();
    this.spawnBus(this.save.activeBusId);
    this.updatePoiBeacons();

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('gamepadconnected', this.handleGamepadConnect);
    window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnect);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.onSaveChange({ ...this.save });
    this.lastTime = performance.now();
    this.emitHud();
    this.tick(this.lastTime);
  }

  private clearMovingPassengers(): void {
    for (const p of this.movingPax) {
      this.scene.remove(p.group);
    }
    this.movingPax = [];
  }

  private async loadLiveOsrmRoute(mode: MissionMode): Promise<void> {
    const live = await fetchOsrmRiauRoute(mode);
    if (this.disposed || this.missionMode !== mode) return;
    if (live.source === 'osrm-live') {
      // Preserve player's normalized road progress so switching to live OSRM never teleports mid-drive
      const prevClosest = this.world.findClosest(this.pos.x, this.pos.z);
      const keepProgress = this.mode === 'playing' && this.save.totalKm > 0.05;
      const savedU = prevClosest.sample.u;
      const savedLat = THREE.MathUtils.clamp(prevClosest.lateral, -6.5, 6.5);

      this.world.dispose();
      this.world = buildWorld(this.scene, this.tex, live);
      this.clearMovingPassengers();

      if (keepProgress) {
        const s = this.world.sampleAt(savedU);
        this.pos.copy(s.point).addScaledVector(s.right, savedLat);
        this.heading = s.yaw;
        this.trailerHeading = s.yaw;
      } else {
        this.placeBusAtPool();
      }
      this.updatePoiBeacons();
      this.updateLedToNextPoi();
      this.emitHud();
      this.toast(`Peta OSRM Riau aktif: ${live.title} (${live.realKm} km)`, 'success');
    }
  }

  public switchMissionMode(mode: MissionMode): void {
    this.missionMode = mode;
    this.save.preferences.missionMode = mode;
    persistSaveData(this.save);
    this.world.dispose();
    this.world = buildWorld(this.scene, this.tex, getFallbackRoute(mode));
    this.clearMovingPassengers();
    this.nextPoiIdx = 1;
    this.doorsOpen = false;
    this.stopServed = false;
    this.stopServiceTimer = 0;
    this.boardingCount = 0;
    this.alightingCount = 0;
    this.wheelSteerInput = 0;
    this.engineOn = false;
    this.engineStarting = false;
    this.starterTimer = 0;
    this.stopTimeLeft = mode === 'akap' ? 120 : 85;
    this.placeBusAtPool();
    this.updatePoiBeacons();
    this.updateLedToNextPoi();
    void this.loadLiveOsrmRoute(mode);
    this.onSaveChange({ ...this.save });
    this.emitHud();
    this.toast(mode === 'akap' ? 'Misi AKAP Lintas Riau dimulai — starter mesin dulu (K)' : 'Misi Bus Kota dimulai — starter mesin dulu (K)', 'info');
  }

  private placeBusAtPool(): void {
    const startSample = this.world.sampleAt(0.015);
    this.pos.copy(startSample.point).addScaledVector(startSample.right, 4.0);
    this.heading = startSample.yaw;
    this.trailerHeading = startSample.yaw;
    this.speed = 0;
    this.steerAngle = 0;
  }

  public setMiniMapCanvas(el: HTMLCanvasElement | null): void {
    this.miniMapCanvas = el;
  }

  private getSpecById(id: string): BusSpec {
    return BUS_SPECS.find((s) => s.id === id) ?? BUS_SPECS[0];
  }

  private getBusMods(id: string): BusModState {
    if (!this.save.busMods[id]) {
      this.save.busMods[id] = createDefaultMod(this.getSpecById(id));
    }
    return this.save.busMods[id];
  }

  private getBusHealth(id: string): BusHealthState {
    if (!this.save.busHealth[id]) {
      this.save.busHealth[id] = { ...DEFAULT_HEALTH };
    }
    return this.save.busHealth[id];
  }

  private spawnBus(busId: string): void {
    if (this.bus) {
      this.scene.remove(this.bus.root);
      if (this.bus.trailerRoot) this.scene.remove(this.bus.trailerRoot);
      if (this.bus.bellows) this.scene.remove(this.bus.bellows);
      this.bus.dispose();
    }
    const spec = this.getSpecById(busId);
    const mods = this.getBusMods(spec.id);
    this.bus = buildBusModel(spec, mods, this.tex.contactShadow, this.tex.mirrorFallback, true);
    this.scene.add(this.bus.root);
    if (this.bus.trailerRoot) this.scene.add(this.bus.trailerRoot);
    if (this.bus.bellows) this.scene.add(this.bus.bellows);
    this.bus.root.position.copy(this.pos);
    this.bus.root.rotation.y = this.heading;
    this.trailerHeading = this.heading;
    this.syncTrailerTransform(0.016);
    this.updateLedToNextPoi();
    this.passengers = Math.min(this.passengers, spec.capacity);

    // Respect bus default transmission (Matik vs Manual) unless user overrode it!
    const override = this.save.preferences.manualGearOverride[spec.id];
    this.manualGear = override !== undefined ? override : spec.defaultTransmission === 'manual';

    if (this.mirrorRT) {
      this.bus.mirrorLeftMat.map = this.mirrorRT.texture;
      this.bus.mirrorRightMat.map = this.mirrorRT.texture;
    }
  }

  private updateLedToNextPoi(): void {
    if (!this.bus) return;
    const poi = this.world.pois[this.nextPoiIdx] ?? this.world.pois[0];
    this.bus.setDestination(poi.lineCode, poi.name.slice(0, 16));
  }

  private buildPuffPool(): void {
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#94a3b8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.puffs.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        baseScale: 0.6,
        grow: 2.0,
        baseOpacity: 0.35,
      });
    }
  }

  private spawnPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    color: string,
    maxLife: number,
    baseScale: number,
    grow: number,
    baseOpacity: number,
  ): void {
    const slot = this.puffs.find((p) => p.life <= 0);
    if (!slot) return;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(baseScale);
    slot.mesh.visible = true;
    slot.mat.color.set(color);
    slot.mat.opacity = baseOpacity;
    slot.vel.set(vx, vy, vz);
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.baseScale = baseScale;
    slot.grow = grow;
    slot.baseOpacity = baseOpacity;
  }

  private buildTraffic(): void {
    const colors = [0x2563eb, 0xf8fafc, 0x1e293b, 0xd97706, 0x991b1b, 0x475569, 0x0f766e, 0xeab308, 0x334155, 0x15803d];
    const bodyMatCache = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.24, metalness: 0.45 }));
    const cargoMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55, metalness: 0.15 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#0f1d2e', roughness: 0.08, metalness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55, metalness: 0.35 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.18, metalness: 0.88 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#14161b', roughness: 0.88 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.82 });

    // Shared sleek wheel geometry (rounded tire + alloy rim hub)
    const wheelTireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 16);
    wheelTireGeo.rotateZ(Math.PI / 2);
    const wheelShoulderGeo = new THREE.TorusGeometry(0.31, 0.05, 8, 16);
    wheelShoulderGeo.rotateY(Math.PI / 2);
    const wheelHubGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.27, 12);
    wheelHubGeo.rotateZ(Math.PI / 2);
    const wheelSpokeGeo = new THREE.BoxGeometry(0.28, 0.37, 0.055);

    const makeWheel = (tx: number, tz: number, scale = 1): THREE.Group => {
      const wg = new THREE.Group();
      wg.position.set(tx, 0.35 * scale, tz);
      wg.scale.setScalar(scale);
      const t = new THREE.Mesh(wheelTireGeo, tireMat);
      const shL = new THREE.Mesh(wheelShoulderGeo, tireMat);
      shL.position.x = -0.1;
      const shR = new THREE.Mesh(wheelShoulderGeo, tireMat);
      shR.position.x = 0.1;
      const hub = new THREE.Mesh(wheelHubGeo, rimMat);
      const sp1 = new THREE.Mesh(wheelSpokeGeo, chromeMat);
      const sp2 = new THREE.Mesh(wheelSpokeGeo, chromeMat);
      sp2.rotation.x = Math.PI / 2;
      wg.add(t, shL, shR, hub, sp1, sp2);
      return wg;
    };

    // Pre-build 2026 aerodynamic extruded profiles (reused across all traffic cars)
    const sedanBodyShape = new THREE.Shape();
    sedanBodyShape.moveTo(-2.12, 0.32);
    sedanBodyShape.lineTo(2.05, 0.32);
    sedanBodyShape.quadraticCurveTo(2.22, 0.42, 2.18, 0.72);
    sedanBodyShape.quadraticCurveTo(2.12, 0.94, 1.55, 1.0);
    sedanBodyShape.lineTo(1.05, 1.04);
    sedanBodyShape.lineTo(-1.35, 1.04);
    sedanBodyShape.lineTo(-2.05, 0.98);
    sedanBodyShape.quadraticCurveTo(-2.22, 0.86, -2.18, 0.42);
    sedanBodyShape.closePath();
    const sedanBodyGeo = extrudeProfileCenteredX(sedanBodyShape, 1.88, 0.12, 0.08, 3);

    const sedanGlassShape = new THREE.Shape();
    sedanGlassShape.moveTo(-1.36, 1.02);
    sedanGlassShape.lineTo(1.05, 1.02);
    sedanGlassShape.lineTo(0.46, 1.52);
    sedanGlassShape.quadraticCurveTo(-0.35, 1.56, -0.88, 1.48);
    sedanGlassShape.lineTo(-1.42, 1.04);
    sedanGlassShape.closePath();
    const sedanGlassGeo = extrudeProfileCenteredX(sedanGlassShape, 1.62, 0.09, 0.05, 2);

    const vanBodyShape = new THREE.Shape();
    vanBodyShape.moveTo(-2.36, 0.34);
    vanBodyShape.lineTo(2.28, 0.34);
    vanBodyShape.quadraticCurveTo(2.44, 0.5, 2.38, 0.95);
    vanBodyShape.quadraticCurveTo(2.28, 1.15, 1.82, 1.18);
    vanBodyShape.lineTo(1.25, 1.2);
    vanBodyShape.lineTo(-2.24, 1.2);
    vanBodyShape.quadraticCurveTo(-2.42, 1.12, -2.4, 0.44);
    vanBodyShape.closePath();
    const vanBodyGeo = extrudeProfileCenteredX(vanBodyShape, 1.92, 0.12, 0.08, 3);

    const vanGlassShape = new THREE.Shape();
    vanGlassShape.moveTo(-2.14, 1.16);
    vanGlassShape.lineTo(1.36, 1.16);
    vanGlassShape.lineTo(0.95, 1.78);
    vanGlassShape.quadraticCurveTo(-0.4, 1.84, -2.02, 1.78);
    vanGlassShape.quadraticCurveTo(-2.18, 1.72, -2.18, 1.24);
    vanGlassShape.closePath();
    const vanGlassGeo = extrudeProfileCenteredX(vanGlassShape, 1.76, 0.09, 0.05, 2);

    const truckCabShape = new THREE.Shape();
    truckCabShape.moveTo(1.18, 0.4);
    truckCabShape.lineTo(3.15, 0.4);
    truckCabShape.quadraticCurveTo(3.32, 0.58, 3.24, 1.32);
    truckCabShape.lineTo(2.85, 2.18);
    truckCabShape.quadraticCurveTo(2.65, 2.34, 2.2, 2.34);
    truckCabShape.lineTo(1.25, 2.34);
    truckCabShape.quadraticCurveTo(1.14, 2.24, 1.14, 0.48);
    truckCabShape.closePath();
    const truckCabGeo = extrudeProfileCenteredX(truckCabShape, 2.14, 0.12, 0.08, 3);

    const truckFairingShape = new THREE.Shape();
    truckFairingShape.moveTo(1.26, 2.28);
    truckFairingShape.lineTo(2.62, 2.28);
    truckFairingShape.quadraticCurveTo(2.15, 2.66, 1.28, 2.74);
    truckFairingShape.closePath();
    const truckFairingGeo = extrudeProfileCenteredX(truckFairingShape, 2.02, 0.08, 0.04, 2);

    const truckCargoGeo = extrudeProfileCenteredX(
      (() => {
        const s = new THREE.Shape();
        s.moveTo(-3.26, 0.72);
        s.lineTo(1.06, 0.72);
        s.lineTo(1.06, 2.76);
        s.lineTo(-3.26, 2.76);
        s.closePath();
        return s;
      })(),
      2.22,
      0.08,
      0.05,
      2,
    );

    const count = 34;
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      g.rotation.order = 'YXZ';
      const isTruck = i % 7 === 5;
      const isVan = !isTruck && i % 4 === 3;
      const mat = bodyMatCache[i % bodyMatCache.length];
      const vLen = isTruck ? 6.6 : isVan ? 4.8 : 4.35;
      const wheels: THREE.Object3D[] = [];

      if (isTruck) {
        const cab = new THREE.Mesh(truckCabGeo, mat);
        cab.castShadow = true;
        g.add(cab);
        const fairing = new THREE.Mesh(truckFairingGeo, mat);
        g.add(fairing);
        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.68, 0.09), glassMat);
        windshield.position.set(0, 1.72, 3.07);
        windshield.rotation.x = -0.34;
        g.add(windshield);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 0.08), trimMat);
        grille.position.set(0, 0.86, 3.24);
        g.add(grille);
        const cargo = new THREE.Mesh(truckCargoGeo, i % 2 === 0 ? cargoMat : mat);
        cargo.castShadow = true;
        g.add(cargo);
        for (const tx of [-0.96, 0.96]) {
          for (const tz of [-2.2, -0.58, 2.15]) {
            const w = makeWheel(tx, tz, 1.08);
            g.add(w);
            wheels.push(w);
          }
        }
      } else if (isVan) {
        const hull = new THREE.Mesh(vanBodyGeo, mat);
        hull.castShadow = true;
        g.add(hull);
        const glass = new THREE.Mesh(vanGlassGeo, glassMat);
        g.add(glass);
        const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.09, 3.02), mat);
        roofCap.position.set(0, 1.84, -0.58);
        g.add(roofCap);
        const belt = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.05, 4.15), chromeMat);
        belt.position.set(0, 1.15, -0.08);
        g.add(belt);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.34, 0.09), trimMat);
        grille.position.set(0, 0.68, 2.38);
        g.add(grille);
        for (const tx of [-0.92, 0.92]) {
          for (const tz of [-1.42, 1.44]) {
            const w = makeWheel(tx, tz, 1.0);
            g.add(w);
            wheels.push(w);
          }
        }
      } else {
        const hull = new THREE.Mesh(sedanBodyGeo, mat);
        hull.castShadow = true;
        g.add(hull);
        const glass = new THREE.Mesh(sedanGlassGeo, glassMat);
        g.add(glass);
        const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 1.5), mat);
        roofCap.position.set(0, 1.55, -0.22);
        g.add(roofCap);
        const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.16), trimMat);
        splitter.position.set(0, 0.38, 2.16);
        g.add(splitter);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.09), trimMat);
        grille.position.set(0, 0.62, 2.19);
        g.add(grille);
        const sideMirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), mat);
        sideMirrorL.position.set(0.95, 1.08, 0.72);
        const sideMirrorR = sideMirrorL.clone();
        sideMirrorR.position.x = -0.95;
        g.add(sideMirrorL, sideMirrorR);
        for (const tx of [-0.88, 0.88]) {
          for (const tz of [-1.32, 1.32]) {
            const w = makeWheel(tx, tz, 0.96);
            g.add(w);
            wheels.push(w);
          }
        }
      }

      const hlGeo = new THREE.BoxGeometry(0.42, 0.11, 0.08);
      const brGeo = new THREE.BoxGeometry(0.46, 0.1, 0.08);
      const headlights: THREE.Mesh[] = [];
      const brakes: THREE.Mesh[] = [];
      const fz = isTruck ? 3.25 : isVan ? 2.41 : 2.19;
      const bz = isTruck ? -3.3 : isVan ? -2.41 : -2.18;
      const hlY = isTruck ? 0.86 : isVan ? 0.86 : 0.78;
      const brY = isTruck ? 0.88 : isVan ? 1.02 : 0.86;
      for (const sx of [-0.66, 0.66]) {
        const hl = new THREE.Mesh(hlGeo, new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
        hl.position.set(sx, hlY, fz);
        g.add(hl);
        headlights.push(hl);
        const br = new THREE.Mesh(brGeo, new THREE.MeshBasicMaterial({ color: '#450a0a' }));
        br.position.set(sx, brY, bz);
        g.add(br);
        brakes.push(br);
      }
      // Sleek rear LED connecting strip on modern sedans & vans
      if (!isTruck) {
        const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.045, 0.06), new THREE.MeshBasicMaterial({ color: '#7f1d1d' }));
        tailBar.position.set(0, brY, bz);
        g.add(tailBar);
        brakes.push(tailBar);
      }

      const blinkerL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: '#451a03' }));
      blinkerL.position.set(0.86, hlY, fz);
      const blinkerR = blinkerL.clone();
      blinkerR.material = new THREE.MeshBasicMaterial({ color: '#451a03' });
      blinkerR.position.set(-0.86, hlY, fz);
      g.add(blinkerL, blinkerR);

      // Grounded soft radial contact shadow beneath every traffic vehicle
      const shadowQuad = new THREE.Mesh(
        new THREE.PlaneGeometry(isTruck ? 3.2 : 2.8, vLen * 1.18),
        new THREE.MeshBasicMaterial({
          map: this.tex.contactShadow,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
        }),
      );
      shadowQuad.rotation.x = -Math.PI / 2;
      shadowQuad.position.set(0, 0.03, isTruck ? -0.1 : 0);
      g.add(shadowQuad);

      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const baseLane = dir * 3.85;
      this.scene.add(g);
      this.cars.push({
        group: g,
        dir,
        u: ((i + 0.35) / count) % 1,
        baseLane,
        laneOff: baseLane,
        targetLane: baseLane,
        speed: isTruck ? 6.5 : 8,
        maxSpeed: (isTruck ? 7.2 : 8.8) + (i % 4) * 1.35,
        length: vLen,
        active: true,
        headlights,
        brakes,
        blinkerL,
        blinkerR,
        wheels,
        smoothPitch: 0,
        passCooldown: 0,
      });
    }
    this.applyTrafficDensity();
  }

  private applyTrafficDensity(): void {
    const target = TRAFFIC_COUNTS[this.trafficMode];
    // Evenly pick indices across the 34-car ring so sparse traffic spreads smoothly around the map
    const step = this.cars.length / Math.max(1, target);
    const activeSet = new Set<number>();
    for (let k = 0; k < target; k++) {
      activeSet.add(Math.floor(k * step) % this.cars.length);
    }
    this.cars.forEach((c, idx) => {
      c.active = activeSet.has(idx);
      c.group.visible = c.active;
      if (!c.active) {
        c.laneOff = c.baseLane;
        c.targetLane = c.baseLane;
      }
    });
  }

  private makeCharacterRig(
    shirtColor: number,
    skinColor: number,
    hairColor: number,
  ): { group: THREE.Group; legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group } {
    const g = new THREE.Group();
    const pantMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });

    const legGeo = new THREE.CapsuleGeometry(0.085, 0.48, 4, 8);
    const shoeGeo = new THREE.BoxGeometry(0.14, 0.08, 0.24);
    const makeLeg = (sx: number) => {
      const lg = new THREE.Group();
      lg.position.set(sx, 0.74, 0);
      const lm = new THREE.Mesh(legGeo, pantMat);
      lm.position.y = -0.34;
      const sh = new THREE.Mesh(shoeGeo, shoeMat);
      sh.position.set(0, -0.68, 0.04);
      lg.add(lm, sh);
      return lg;
    };
    const legL = makeLeg(-0.11);
    const legR = makeLeg(0.11);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.185, 0.34, 5, 10), shirtMat);
    torso.scale.set(1.15, 1, 0.72);
    torso.position.y = 1.07;

    const armGeo = new THREE.CapsuleGeometry(0.058, 0.38, 4, 7);
    const handGeo = new THREE.SphereGeometry(0.055, 7, 6);
    const makeArm = (sx: number) => {
      const ag = new THREE.Group();
      ag.position.set(sx, 1.28, 0);
      const am = new THREE.Mesh(armGeo, shirtMat);
      am.position.y = -0.24;
      const hd = new THREE.Mesh(handGeo, skinMat);
      hd.position.y = -0.49;
      ag.add(am, hd);
      return ag;
    };
    const armL = makeArm(-0.27);
    const armR = makeArm(0.27);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), skinMat);
    neck.position.y = 1.44;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skinMat);
    head.position.y = 1.6;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.184, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
    hair.position.set(0, 1.615, -0.015);

    g.add(legL, legR, torso, armL, armR, neck, head, hair);
    return { group: g, legL, legR, armL, armR };
  }

  private buildWalkers(): void {
    const colors = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xe2e8f0, 0xf97316, 0x06b6d4];
    const skins = [0xe8be9e, 0xc6865e, 0xf3d2b8];
    const hairs = [0x111827, 0x271c19, 0x3b2f2f, 0x0f172a];

    for (let i = 0; i < 32; i++) {
      const rig = this.makeCharacterRig(
        colors[i % colors.length],
        skins[i % skins.length],
        hairs[i % hairs.length],
      );
      this.scene.add(rig.group);
      this.walkers.push({
        group: rig.group,
        legL: rig.legL,
        legR: rig.legR,
        armL: rig.armL,
        armR: rig.armR,
        u: i / 32,
        dir: i % 3 === 0 ? -1 : 1,
        offset: (i % 2 === 0 ? 1 : -1) * (8.8 + (i % 3) * 0.45),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private spawnWalkingPassenger(from: THREE.Vector3, to: THREE.Vector3, color: number, skin: number): void {
    const rig = this.makeCharacterRig(color, skin, 0x18181b);
    rig.group.position.copy(from);
    this.scene.add(rig.group);
    this.movingPax.push({
      group: rig.group,
      legL: rig.legL,
      legR: rig.legR,
      armL: rig.armL,
      armR: rig.armR,
      from: from.clone(),
      to: to.clone(),
      t: 0,
      duration: 1.5,
    });
  }

  private updatePoiBeacons(): void {
    this.world.pois.forEach((p, i) => {
      if (p.kind === 'stop') {
        p.beaconMat.opacity = i === this.nextPoiIdx ? 0.58 : 0.0;
        p.waiting.forEach((w) => (w.group.visible = i === this.nextPoiIdx));
      } else {
        p.beaconMat.opacity = i === this.nextPoiIdx ? 0.78 : 0.36;
      }
    });
  }

  private toast(text: string, type: 'info' | 'warning' | 'danger' | 'success' = 'info'): void {
    this.toastText = text;
    this.toastType = type;
    this.toastTimer = 3.4;
  }

  private unlockAchievement(id: string): void {
    if (this.save.achievements.includes(id)) return;
    this.save.achievements.push(id);
    this.save.money += 250000;
    this.save.xp += 100;
    this.recalcLevel();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.toast(`Pencapaian Baru! Bonus ${formatRp(250000)}`, 'success');
  }

  private recalcLevel(): void {
    this.save.level = Math.max(1, Math.floor(1 + this.save.xp / 250));
  }

  // --- PUBLIC ACTIONS ---
  public startPlaying(mission?: MissionMode): void {
    this.audio.unlock();
    const fromTitle = this.mode === 'title';
    if (mission && mission !== this.missionMode) {
      this.switchMissionMode(mission);
    }
    this.mode = 'playing';
    this.previewBusId = null;
    this.spawnBus(this.save.activeBusId);
    if (fromTitle) {
      this.engineOn = false;
      this.engineStarting = false;
      this.starterTimer = 0;
      this.toast(`Rute: ${this.world.route.title} — tekan Starter (K) untuk menyalakan mesin!`, 'info');
    } else if (!this.engineOn) {
      this.toast('Mesin mati — tekan Starter (K) untuk mulai berjalan', 'info');
    } else {
      this.toast(`Rute: ${this.world.route.title} — ikuti panah!`, 'info');
    }
    this.emitHud();
  }

  public setMode(mode: GameMode): void {
    this.audio.unlock();
    this.mode = mode;
    if (mode !== 'playing') {
      this.keys = {};
      this.touch = { left: false, right: false, gas: false, brake: false };
      this.wheelSteerInput = 0;
      this.setHorn(false);
    }
    if (mode === 'garage') {
      this.previewBusId = this.save.activeBusId;
      this.speed = 0;
    } else if (mode === 'playing' && this.previewBusId) {
      this.previewBusId = null;
      this.spawnBus(this.save.activeBusId);
    }
    this.onModeChange?.(mode);
    this.emitHud();
  }

  public previewGarageBus(busId: string): void {
    this.previewBusId = busId;
    this.spawnBus(busId);
  }

  public selectOrBuyBus(busId: string): { ok: boolean; message: string } {
    const spec = this.getSpecById(busId);
    if (this.save.ownedBusIds.includes(busId)) {
      this.save.activeBusId = busId;
      this.spawnBus(busId);
      persistSaveData(this.save);
      this.onSaveChange({ ...this.save });
      this.toast(`${spec.name} (${spec.defaultTransmission === 'manual' ? 'Manual' : 'Matik'}) dipilih`, 'success');
      return { ok: true, message: `${spec.name} siap jalan` };
    }
    if (this.save.money < spec.price) {
      this.audio.playFineAlert();
      return { ok: false, message: `Kurang ${formatRp(spec.price - this.save.money)}` };
    }
    this.save.money -= spec.price;
    this.save.ownedBusIds.push(busId);
    this.save.activeBusId = busId;
    this.save.busFuel[busId] = spec.fuelCapacity;
    this.save.busHealth[busId] = { ...DEFAULT_HEALTH };
    this.spawnBus(busId);
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.audio.playFareChime();
    if (this.save.ownedBusIds.length >= 3) this.unlockAchievement('fleet_3');
    return { ok: true, message: `Berhasil membeli ${spec.name}!` };
  }

  // --- MODIFICATION & MULTIMEDIA UPGRADE ACTIONS ---
  public applyBusModPatch(busId: string, patch: Partial<BusModState>, cost: number, label: string): { ok: boolean; message: string } {
    if (!this.save.ownedBusIds.includes(busId)) {
      this.audio.playFineAlert();
      return { ok: false, message: 'Beli armada ini terlebih dahulu sebelum modifikasi' };
    }
    if (cost > 0 && this.save.money < cost) {
      this.audio.playFineAlert();
      return { ok: false, message: `Saldo kurang ${formatRp(cost - this.save.money)}` };
    }
    const cur = this.getBusMods(busId);
    const next: BusModState = { ...cur, ...patch };
    this.save.money -= cost;
    this.save.busMods[busId] = next;
    if (this.bus && this.bus.spec.id === busId) {
      this.bus.applyMods(next);
    }
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.audio.playFareChime();
    this.toast(`${label} terpasang!`, 'success');
    return { ok: true, message: `${label} aktif` };
  }

  public upgradeTv(busId: string): { ok: boolean; message: string } {
    const cur = this.getBusMods(busId);
    if (cur.tvLevel >= 2) return { ok: true, message: 'Sudah maksimal' };
    const next = (cur.tvLevel + 1) as 1 | 2;
    return this.applyBusModPatch(busId, { tvLevel: next }, MOD_PRICES.tv[next], `TV Kabin Lv ${next}`);
  }

  public upgradeAc(busId: string): { ok: boolean; message: string } {
    const cur = this.getBusMods(busId);
    if (cur.acLevel >= 2) return { ok: true, message: 'Sudah maksimal' };
    const next = (cur.acLevel + 1) as 1 | 2;
    return this.applyBusModPatch(busId, { acLevel: next }, MOD_PRICES.ac[next], `AC Kabin Lv ${next}`);
  }

  public upgradeEngine(busId: string): { ok: boolean; message: string } {
    const cur = this.getBusMods(busId);
    if (cur.engineLevel >= 2) return { ok: true, message: 'Sudah maksimal' };
    const next = (cur.engineLevel + 1) as 1 | 2;
    return this.applyBusModPatch(busId, { engineLevel: next }, MOD_PRICES.engine[next], `Mesin Turbo Lv ${next}`);
  }

  public setHornMode(busId: string, horn: HornMode): { ok: boolean; message: string } {
    const cost = horn === 'telolet' && this.getBusMods(busId).hornMode !== 'telolet' ? MOD_PRICES.hornTelolet : 0;
    const res = this.applyBusModPatch(busId, { hornMode: horn }, cost, `Klakson ${horn === 'telolet' ? 'Telolet Basuri' : horn === 'air' ? 'Air Horn' : 'Standar'}`);
    if (res.ok && horn === 'telolet') this.unlockAchievement('telolet_fan');
    return res;
  }

  private advanceActivePoiIfAt(kind: 'spbu' | 'rm'): void {
    if (this.mode !== 'playing') return;
    const poi = this.world.pois[this.nextPoiIdx];
    if (!poi || poi.kind !== kind) return;
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const mx = this.pos.x + fx * this.bus.midOffsetZ;
    const mz = this.pos.z + fz * this.bus.midOffsetZ;
    if (Math.hypot(mx - poi.stopPos.x, mz - poi.stopPos.z) < 14) {
      this.advanceToNextPoi();
    }
  }

  private advanceToNextPoi(): void {
    const prevIdx = this.nextPoiIdx;
    this.nextPoiIdx = (this.nextPoiIdx + 1) % this.world.pois.length;
    if (this.nextPoiIdx === 0 || (prevIdx > this.nextPoiIdx)) {
      this.save.totalTrips += 1;
      const tripBonus = this.missionMode === 'akap' ? 250000 : 120000;
      this.save.money += tripBonus;
      this.sessionEarnings += tripBonus;
    }
    this.stopServed = false;
    this.stopServiceTimer = 0;
    this.boardingCount = 0;
    this.alightingCount = 0;
    this.stopTimeLeft = this.missionMode === 'akap' ? 120 : 85;
    this.updatePoiBeacons();
    this.updateLedToNextPoi();
  }

  // --- SPBU / RM / BENGKEL SERVICES ---
  public refuelActiveBusFull(): void {
    const spec = this.bus.spec;
    const cur = this.save.busFuel[spec.id] ?? spec.fuelCapacity;
    const missing = Math.max(0, spec.fuelCapacity - cur);
    if (missing < 2) {
      this.toast(spec.fuelType === 'electric' ? 'Baterai sudah penuh' : 'Tangki BBM sudah penuh', 'info');
      return;
    }
    const pricePerUnit = spec.fuelType === 'electric' ? 2200 : 4200;
    const cost = Math.ceil(missing * pricePerUnit);
    if (this.save.money < cost) {
      // Prevent soft-lock when tank is empty and balance is low
      if (cur < spec.fuelCapacity * 0.12) {
        const emergency = spec.fuelCapacity * 0.25;
        this.save.busFuel[spec.id] = Math.min(spec.fuelCapacity, Math.max(cur, emergency));
        persistSaveData(this.save);
        this.onSaveChange({ ...this.save });
        this.audio.playFareChime();
        this.toast('Bantuan BBM darurat 25% diberikan agar armada bisa jalan!', 'warning');
        return;
      }
      this.toast(`Butuh ${formatRp(cost)} untuk isi penuh`, 'warning');
      return;
    }
    this.save.money -= cost;
    this.save.busFuel[spec.id] = spec.fuelCapacity;
    this.speed = 0;
    this.advanceActivePoiIfAt('spbu');
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.audio.playFareChime();
    this.emitHud();
    this.toast(`BBM / Daya 100% (−${formatRp(cost)})`, 'success');
  }

  public repairActiveBus(): void {
    const h = this.getBusHealth(this.bus.spec.id);
    const damageTotal = Math.max(0, 300 - (h.engine + h.brakes + h.body));
    if (damageTotal < 2) {
      this.toast('Armada dalam kondisi prima!', 'info');
      return;
    }
    const cost = Math.ceil(damageTotal * 3500);
    if (this.save.money < cost) {
      this.toast(`Butuh ${formatRp(cost)} untuk servis`, 'warning');
      return;
    }
    this.save.money -= cost;
    this.save.busHealth[this.bus.spec.id] = { engine: 100, brakes: 100, body: 100, tempC: 83 };
    this.airPressure = 100;
    this.speed = 0;
    this.advanceActivePoiIfAt('spbu');
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.audio.playRepairSound();
    this.unlockAchievement('spbu_service');
    this.emitHud();
    this.toast(`Servis bengkel selesai (−${formatRp(cost)})`, 'success');
  }

  public restAndSleep(isRm = false): void {
    this.audio.playRestChime();
    this.speed = 0;
    this.save.driverEnergy = 100;
    this.clockHour = (this.clockHour + (isRm ? 0.75 : 4.5)) % 24;
    if (isRm) {
      this.unlockAchievement('rm_break');
      const bonus = 85000 + this.getBusMods(this.bus.spec.id).acLevel * 25000;
      this.save.money += bonus;
      this.sessionEarnings += bonus;
      this.advanceActivePoiIfAt('rm');
      this.toast(`Istirahat di Rumah Makan · Energi 100% (+${formatRp(bonus)})`, 'success');
    } else {
      this.unlockAchievement('spbu_service');
      this.engineOn = false;
      this.engineStarting = false;
      this.starterTimer = 0;
      this.advanceActivePoiIfAt('spbu');
      this.toast('Istirahat tidur selesai · Energi 100%! Tekan Starter (K) untuk lanjut', 'success');
    }
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
  }

  public toggleEngineStarter(): void {
    this.audio.unlock();
    if (this.engineStarting) return;
    if (this.engineOn) {
      if (Math.abs(this.speed) > 1.2) {
        this.toast('Hentikan bus terlebih dahulu sebelum mematikan mesin', 'warning');
        return;
      }
      this.engineOn = false;
      this.rpmRatio = 0;
      this.audio.playAirHiss(0.06);
      this.toast('Mesin dimatikan', 'info');
      this.emitHud();
      return;
    }
    const spec = this.bus.spec;
    const curFuel = this.save.busFuel[spec.id] ?? spec.fuelCapacity;
    if (curFuel <= 0.2) {
      this.audio.playFineAlert();
      this.toast(spec.fuelType === 'electric' ? 'Baterai habis! Isi daya di SPBU' : 'BBM habis! Isi bahan bakar di SPBU', 'danger');
      return;
    }
    this.engineStarting = true;
    this.starterTimer = spec.fuelType === 'electric' ? 0.45 : 1.05;
    this.audio.playEngineStarter(spec.fuelType);
    this.toast(spec.fuelType === 'electric' ? 'Menyalakan sistem listrik...' : 'Menstarter mesin diesel...', 'info');
    this.emitHud();
  }

  public setGpsTarget(poiIndex: number): void {
    const idx = ((poiIndex % this.world.pois.length) + this.world.pois.length) % this.world.pois.length;
    const poi = this.world.pois[idx];
    if (!poi) return;
    this.nextPoiIdx = idx;
    this.stopServed = false;
    this.stopServiceTimer = 0;
    this.stopTimeLeft = this.missionMode === 'akap' ? 120 : 85;
    this.updatePoiBeacons();
    this.updateLedToNextPoi();
    this.audio.playBlinkerClick(true);
    this.toast(`GPS diarahkan ke ${poi.name}`, 'success');
    this.emitHud();
  }

  public getGpsMapData(): GpsMapData {
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const mx = this.pos.x + fx * this.bus.midOffsetZ;
    const mz = this.pos.z + fz * this.bus.midOffsetZ;
    const closest = this.world.findClosest(this.pos.x, this.pos.z);
    const playerU = closest.sample.u;
    const playerGeo = getGeoAtU(this.world.route, playerU);
    const currentStreet = getStreetNameAtU(this.world.route, playerU);
    const points: { x: number; z: number }[] = [];
    for (let i = 0; i < this.world.sampleCount; i += 4) {
      const p = this.world.samples[i].point;
      points.push({ x: p.x, z: p.z });
    }
    return {
      routeTitle: this.world.route.title,
      routeSource: this.world.route.source,
      realKm: this.world.route.realKm,
      missionMode: this.missionMode,
      bridgeName: this.world.route.bridgeName,
      points,
      geoCoords: this.world.route.geoCoords,
      streetSegments: this.world.route.streetSegments,
      pois: this.world.pois.map((p, idx) => {
        const routePoi = this.world.route.pois[idx];
        const geo = routePoi ? { lat: routePoi.lat, lon: routePoi.lon } : getGeoAtU(this.world.route, p.u);
        return {
          index: idx,
          name: p.name,
          region: p.region,
          kind: p.kind,
          subtitle: p.subtitle,
          x: p.stopPos.x,
          z: p.stopPos.z,
          lat: geo.lat,
          lon: geo.lon,
          u: p.u,
          streetName: getStreetNameAtU(this.world.route, p.u),
          dist: Math.round(Math.hypot(mx - p.stopPos.x, mz - p.stopPos.z)),
        };
      }),
      activePoiIndex: this.nextPoiIdx,
      playerX: this.pos.x,
      playerZ: this.pos.z,
      playerLat: playerGeo.lat,
      playerLon: playerGeo.lon,
      playerU,
      currentStreet,
      heading: this.heading,
    };
  }

  public toggleDoors(): void {
    this.audio.unlock();
    if (Math.abs(this.speed) > 0.6) {
      this.save.money -= 50000;
      this.save.totalFines += 50000;
      this.sessionFines += 50000;
      this.safetyScore = Math.max(0, this.safetyScore - 8);
      this.audio.playFineAlert();
      this.toast(`Pintu dibuka saat jalan! Denda ${formatRp(50000)}`, 'danger');
      return;
    }
    this.doorsOpen = !this.doorsOpen;
    this.stopServiceTimer = 0;
    this.audio.playDoorChime(this.doorsOpen);
    if (!this.doorsOpen) {
      this.stopServed = false;
      this.boardingCount = 0;
      this.alightingCount = 0;
    }
  }

  public toggleRetarder(): void {
    this.audio.unlock();
    this.retarder = !this.retarder;
    this.toast(`Retarder ${this.retarder ? 'Aktif' : 'Nonaktif'}`, 'info');
  }

  public cycleCamera(): void {
    this.audio.unlock();
    this.cameraView = ((this.cameraView + 1) % 4) as CameraView;
    this.toast(CAMERA_LABELS[this.cameraView], 'info');
  }

  public setBlinker(state: BlinkerState): void {
    this.audio.unlock();
    this.blinker = this.blinker === state ? 'off' : state;
    this.blinkerTimer = 0;
    this.blinkerPhase = this.blinker !== 'off';
    if (this.blinker !== 'off') this.audio.playBlinkerClick(true);
  }

  public toggleHeadlights(): void {
    this.audio.unlock();
    this.headlightsManual = !this.headlightsManual;
    this.save.preferences.autoHeadlights = false;
    this.toast(`Lampu ${this.headlightsManual ? 'Menyala' : 'Mati'}`, 'info');
  }

  public toggleWipers(): void {
    this.audio.unlock();
    this.wipersOn = !this.wipersOn;
    this.toast(`Wiper ${this.wipersOn ? 'Aktif' : 'Mati'}`, 'info');
  }

  public setHorn(active: boolean): void {
    this.audio.unlock();
    this.hornActive = active;
  }

  public toggleManualGear(): void {
    this.audio.unlock();
    this.manualGear = !this.manualGear;
    this.save.preferences.manualGearOverride[this.bus.spec.id] = this.manualGear;
    if (this.manualGear) {
      this.gearIndex = Math.max(1, Math.min(6, 1 + Math.floor((Math.abs(this.speed) * 3.6) / 14)));
    }
    persistSaveData(this.save);
    this.toast(this.manualGear ? 'Transmisi Non-Matik / Manual (Q/E)' : 'Transmisi Matik / Otomatis', 'info');
  }

  public shiftGear(delta: -1 | 1): void {
    if (!this.manualGear) return;
    this.audio.unlock();
    const next = Math.max(1, Math.min(6, this.gearIndex + delta));
    if (next !== this.gearIndex) {
      this.gearIndex = next;
      this.shiftTimer = 0.28;
      this.shiftCooldown = 0.35;
      if (delta < 0 && this.engineOn) {
        // Smooth rev-match blip on downshift
        this.rpmRatio = Math.min(0.95, this.rpmRatio + 0.16);
      }
      this.audio.playGearShiftPuff(0.055);
    }
  }

  public setSteerMode(mode: SteerControlMode): void {
    this.save.preferences.steerMode = mode;
    this.wheelSteerInput = 0;
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
  }

  public setWheelSteer(val: number): void {
    this.audio.unlock();
    this.wheelSteerInput = THREE.MathUtils.clamp(val, -1, 1);
  }

  public setTimePreset(preset: TimePreset): void {
    this.timePreset = preset;
    this.save.preferences.timePreset = preset;
    this.applyTimePresetClock(preset);
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
  }

  private applyTimePresetClock(preset: TimePreset): void {
    if (preset === 'morning') this.clockHour = 8.4;
    else if (preset === 'noon') this.clockHour = 13.0;
    else if (preset === 'sunset') this.clockHour = 18.2;
    else if (preset === 'night') this.clockHour = 22.8;
  }

  public setWeather(weather: WeatherType): void {
    this.weather = weather;
    this.save.preferences.weather = weather;
    if ((weather === 'rain' || weather === 'storm') && !this.wipersOn) {
      this.toast(
        weather === 'storm' ? 'Badai petir! Jalan licin — aktifkan Wiper (V)!' : 'Hujan turun — aktifkan Wiper (V)!',
        'warning',
      );
    } else if (weather === 'fog') {
      this.toast('Kabut tebal Riau — jaga jarak & nyalakan lampu!', 'warning');
    } else if (weather === 'clear') {
      this.toast('Cuaca kembali cerah', 'info');
    }
    this.thunderCooldown = 2.5;
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
  }

  public setTrafficMode(mode: TrafficDensityMode): void {
    this.trafficMode = mode;
    this.save.preferences.trafficMode = mode;
    this.save.preferences.trafficDensity = mode === 'sepi' ? 0.35 : mode === 'padat' ? 2.0 : 1.0;
    this.applyTrafficDensity();
    this.toast(
      mode === 'padat'
        ? 'Lalu lintas Padat — hati-hati macet & jaga rem!'
        : mode === 'sepi'
        ? 'Lalu lintas Sepi — jalur lengang'
        : 'Lalu lintas Normal',
      'info',
    );
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
  }

  public cycleTrafficMode(): void {
    const order: TrafficDensityMode[] = ['sepi', 'normal', 'padat'];
    const next = order[(order.indexOf(this.trafficMode) + 1) % order.length];
    this.setTrafficMode(next);
  }

  public toggleMute(): void {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.save.preferences.muted = next;
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
  }

  public setTouchControl(control: 'left' | 'right' | 'gas' | 'brake', active: boolean): void {
    if (active) this.audio.unlock();
    this.touch[control] = active;
  }

  public resetBusOnRoad(): void {
    const { sample } = this.world.findClosest(this.pos.x, this.pos.z);
    this.pos.copy(sample.point).addScaledVector(sample.right, 4.0);
    this.heading = sample.yaw;
    this.trailerHeading = sample.yaw;
    this.speed = 0;
    this.steerAngle = 0;
    this.toast('Bus dikembalikan ke jalur', 'info');
  }

  public resetProgress(): void {
    this.save = clearSaveData();
    this.clearMovingPassengers();
    this.nextPoiIdx = 1;
    this.passengers = 6;
    this.safetyScore = 100;
    this.doorsOpen = false;
    this.stopServed = false;
    this.stopServiceTimer = 0;
    this.boardingCount = 0;
    this.alightingCount = 0;
    this.airPressure = 100;
    this.wheelSteerInput = 0;
    this.engineOn = false;
    this.engineStarting = false;
    this.starterTimer = 0;
    this.stopTimeLeft = this.missionMode === 'akap' ? 120 : 85;
    this.sessionEarnings = 0;
    this.sessionFines = 0;
    this.sessionStops = 0;
    this.placeBusAtPool();
    this.spawnBus(this.save.activeBusId);
    this.updatePoiBeacons();
    this.onSaveChange({ ...this.save });
    this.emitHud();
    this.toast('Progres direset ke awal', 'info');
  }

  // --- EVENTS ---
  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    this.audio.unlock();
    this.keys[k] = true;
    if (e.repeat || this.mode !== 'playing') return;

    if (k === ' ') this.toggleDoors();
    else if (k === 'r') this.toggleRetarder();
    else if (k === 'c') this.cycleCamera();
    else if (k === 'z') this.setBlinker('left');
    else if (k === 'x') this.setBlinker('right');
    else if (k === 'b') this.setBlinker('hazard');
    else if (k === 'l') this.toggleHeadlights();
    else if (k === 'v') this.toggleWipers();
    else if (k === 'h') this.setHorn(true);
    else if (k === 'm') this.toggleManualGear();
    else if (k === 'k') this.toggleEngineStarter();
    else if (k === 'q') this.shiftGear(-1);
    else if (k === 'e') this.shiftGear(1);
    else if (k === 't') this.cycleTrafficMode();
    else if (k === 'f') this.resetBusOnRoad();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys[k] = false;
    if (k === 'h') this.setHorn(false);
  };

  private handleBlur = () => {
    this.keys = {};
    this.touch = { left: false, right: false, gas: false, brake: false };
    this.wheelSteerInput = 0;
    this.setHorn(false);
  };

  private handleGamepadConnect = (e: GamepadEvent) => {
    this.gamepadConnected = true;
    this.gamepadName = e.gamepad.id.replace(/\(.*?\)/g, '').trim() || 'Gamepad';
    this.toast(`Stik terhubung: ${this.gamepadName}`, 'success');
  };

  private handleGamepadDisconnect = () => {
    this.gamepadConnected = false;
    this.gamepadName = '';
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private handleContextRestored = () => {
    this.lastTime = performance.now();
    this.tick(this.lastTime);
  };

  private pollGamepad(): { gas: number; brake: number; steer: number } {
    let pads: (Gamepad | null)[] = [];
    try {
      pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
    } catch {
      return { gas: 0, brake: 0, steer: 0 };
    }
    const gp = pads.find((p) => p && p.connected);
    if (!gp) return { gas: 0, brake: 0, steer: 0 };
    this.gamepadConnected = true;
    if (!this.gamepadName) this.gamepadName = gp.id.replace(/\(.*?\)/g, '').trim() || 'DualSense';

    const deadzone = (val: number) => (Math.abs(val) < 0.12 ? 0 : val);
    const steer = -deadzone(gp.axes[0] ?? 0);
    const brake = gp.buttons[6]?.value ?? 0;
    const gas = gp.buttons[7]?.value ?? 0;

    const pressedEdge = (idx: number) => {
      const now = !!gp.buttons[idx]?.pressed;
      const prev = !!this.gamepadPrevBtns[idx];
      this.gamepadPrevBtns[idx] = now;
      return now && !prev;
    };

    if (pressedEdge(9)) {
      if (this.mode === 'playing') this.setMode('paused');
      else if (this.mode === 'paused') this.setMode('playing');
    }
    if (this.mode === 'playing') {
      if (pressedEdge(0)) this.toggleDoors();
      if (pressedEdge(1)) this.toggleRetarder();
      if (pressedEdge(3)) this.cycleCamera();
      if (pressedEdge(4)) (this.manualGear ? this.shiftGear(-1) : this.setBlinker('left'));
      if (pressedEdge(5)) (this.manualGear ? this.shiftGear(1) : this.setBlinker('right'));
      if (pressedEdge(8)) this.toggleManualGear();
      if (pressedEdge(10)) this.toggleEngineStarter();
      if (pressedEdge(12)) this.toggleWipers();
      if (pressedEdge(13)) this.setBlinker('hazard');
      if (pressedEdge(14)) this.shiftGear(-1);
      if (pressedEdge(15)) this.shiftGear(1);
      const hornNow = !!gp.buttons[2]?.pressed;
      if (hornNow !== this.hornActive) this.setHorn(hornNow);
    }
    return { gas, brake, steer };
  }

  private getNearestSpbu(): { poi: PoiNode; dist: number; bearing: number } {
    const spbus = this.world.pois.filter((p) => p.kind === 'spbu');
    let best = spbus[0] ?? this.world.pois[0];
    let bestDist = Infinity;
    for (const p of spbus) {
      const d = Math.hypot(this.pos.x - p.stopPos.x, this.pos.z - p.stopPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    let bearing = Math.atan2(best.stopPos.x - this.pos.x, best.stopPos.z - this.pos.z) - this.heading;
    bearing = Math.atan2(Math.sin(bearing), Math.cos(bearing));
    return { poi: best, dist: bestDist, bearing };
  }

  private updateEnvironment(dt: number): void {
    this.worldTime += dt;
    if (this.timePreset === 'auto' && this.mode !== 'garage') {
      this.clockHour = (this.clockHour + dt * 0.085) % 24;
    }

    const h = this.clockHour;
    const sunAngle = ((h - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const dayFactor = THREE.MathUtils.clamp((sunY + 0.14) / 0.55, 0, 1);
    const twilight = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.04) / 0.28, 0, 1);
    const nightFactor = 1 - dayFactor;

    const targetRain = this.weather === 'storm' ? 1.35 : this.weather === 'rain' ? 0.95 : 0;
    this.rainIntensity = THREE.MathUtils.damp(this.rainIntensity, targetRain, 1.8, dt);
    const isFog = this.weather === 'fog';
    const isStorm = this.weather === 'storm';
    const isWet = this.weather === 'rain' || isStorm;
    const overcast =
      this.weather === 'overcast' ? 0.65 : isFog ? 0.72 : this.weather === 'rain' ? 0.9 : isStorm ? 1.0 : 0;

    // Periodic lightning flash & thunder audio during heavy storm
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.1);
    if (isStorm) {
      this.thunderCooldown -= dt;
      if (this.thunderCooldown <= 0) {
        this.thunderCooldown = 5.5 + Math.random() * 8.5;
        this.lightningFlash = 1.0;
        if (this.mode === 'playing') this.audio.playThunder();
      }
    }

    _cTop.set('#1f5699').lerp(_cSun.set('#1e2f4f'), twilight * 0.55).lerp(_cFog.set('#050a14'), nightFactor);
    _cMid.set('#96c5e8').lerp(_cSun.set('#d97d54'), twilight * 0.65).lerp(_cFog.set('#0f192b'), nightFactor);
    _cHor.set('#efe3cc').lerp(_cSun.set('#f59e56'), twilight * 0.78).lerp(_cFog.set('#172338'), nightFactor);

    if (isFog) {
      _cFog.set(nightFactor > 0.5 ? '#262930' : '#c8bda6');
      _cTop.lerp(_cFog, 0.85);
      _cMid.lerp(_cFog, 0.88);
      _cHor.lerp(_cFog, 0.92);
    } else if (overcast > 0.05) {
      _cFog.set(isStorm ? (nightFactor > 0.5 ? '#0d131c' : '#404b59') : nightFactor > 0.5 ? '#1b2430' : '#7b8794');
      _cTop.lerp(_cFog, overcast * 0.78);
      _cMid.lerp(_cFog, overcast * 0.78);
      _cHor.lerp(_cFog, overcast * 0.64);
    }

    if (this.lightningFlash > 0.05) {
      _cFog.set('#dbeafe');
      _cTop.lerp(_cFog, this.lightningFlash * 0.6);
      _cMid.lerp(_cFog, this.lightningFlash * 0.5);
    }

    this.world.skyMaterial.uniforms.uTopColor.value.copy(_cTop);
    this.world.skyMaterial.uniforms.uMidColor.value.copy(_cMid);
    this.world.skyMaterial.uniforms.uHorizonColor.value.copy(_cHor);
    this.world.skyMaterial.uniforms.uStarStrength.value = THREE.MathUtils.clamp((nightFactor - 0.35) * 1.5, 0, 1) * (1 - overcast * 0.95);
    this.world.skyMaterial.uniforms.uSunDir.value.set(sunX, Math.max(-0.2, sunY), 0.32).normalize();
    this.world.sunDisc.position.set(this.pos.x + sunX * 420, sunY * 360 + 20, this.pos.z + 130);
    this.world.sunDisc.visible = sunY > -0.05 && overcast < 0.7;
    this.world.moonDisc.position.set(this.pos.x - sunX * 400, -sunY * 340 + 20, this.pos.z - 120);
    this.world.moonDisc.visible = sunY < 0.08 && !isFog;

    // Gentle drifting clouds tinted by time of day & weather
    this.world.cloudGroup.position.set(this.pos.x, 0, this.pos.z);
    this.world.cloudGroup.rotation.y = this.worldTime * (isStorm ? 0.022 : 0.008);
    this.world.cloudMaterial.color
      .set('#ffffff')
      .lerp(_cSun.set('#fed7aa'), twilight * 0.65)
      .lerp(_cFog.set(isStorm ? '#475569' : '#94a3b8'), overcast * 0.72)
      .lerp(_cFog.set('#1e293b'), nightFactor * 0.75);
    this.world.cloudMaterial.opacity = THREE.MathUtils.lerp(
      0.55,
      isStorm ? 0.88 : overcast > 0.3 ? 0.82 : 0.64,
      overcast,
    ) * (1 - nightFactor * 0.55);

    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(_cHor);
    fog.near = isFog ? 26 : isStorm ? 40 : isWet ? 70 : this.weather === 'overcast' ? 115 : 145;
    fog.far = isFog ? 135 : isStorm ? 175 : isWet ? 250 : this.weather === 'overcast' ? 380 : 460;

    this.sunLight.color.set('#fff1d1').lerp(_cSun.set('#ff9b54'), twilight * 0.7).lerp(_cFog.set('#7fa4d6'), nightFactor);
    this.sunLight.intensity =
      Math.max(0.24, (dayFactor * 1.65 + twilight * 0.55) * (1 - overcast * 0.52)) + this.lightningFlash * 2.1;
    // Texel-snap shadow camera anchor to eliminate shadow swimming/shimmer while moving
    const sxSnap = Math.round(this.pos.x * 0.5) * 2;
    const szSnap = Math.round(this.pos.z * 0.5) * 2;
    this.sunLight.position.set(sxSnap + Math.max(-90, sunX * 110), Math.max(28, sunY * 120 + 25), szSnap + 45);
    this.sunLight.target.position.set(sxSnap, this.pos.y, szSnap);

    _cHemiSky.set('#b8d9f8').lerp(_cFog.set('#223254'), nightFactor);
    _cHemiGnd.set('#4c6b41').lerp(_cFog.set('#141923'), nightFactor);
    this.hemiLight.color.copy(_cHemiSky);
    this.hemiLight.groundColor.copy(_cHemiGnd);
    this.hemiLight.intensity = 0.45 + dayFactor * 0.56 + this.lightningFlash * 0.8;
    this.ambientLight.intensity = 0.18 + nightFactor * 0.24;

    if (this.save.preferences.autoHeadlights) {
      this.headlightsActive = nightFactor > 0.35 || isWet || isFog;
    } else {
      this.headlightsActive = this.headlightsManual;
    }

    const lampOn = nightFactor > 0.35 || isWet || isFog;
    this.world.lampMaterials.forEach((m) => m.color.set(lampOn ? '#ffde99' : '#64748b'));
    this.world.facadeMaterials.forEach((m) => {
      m.emissiveIntensity = THREE.MathUtils.lerp(0.04, 1.35, THREE.MathUtils.clamp(nightFactor * 1.35, 0, 1));
    });

    const wetness = Math.min(1, this.rainIntensity);
    this.world.roadMaterial.roughness = THREE.MathUtils.lerp(0.8, 0.16, wetness);
    this.world.roadMaterial.metalness = THREE.MathUtils.lerp(0.08, 0.46, wetness);

    if (this.world.waterMaterial.map) {
      this.world.waterMaterial.map.offset.x = (this.worldTime * (isStorm ? 0.08 : 0.03)) % 1;
    }

    const rMat = this.rainPoints.material as THREE.PointsMaterial;
    rMat.opacity = Math.min(0.82, this.rainIntensity * 0.6);
    rMat.size = isStorm ? 0.31 : 0.24;
    if (this.rainIntensity > 0.04) {
      const rp = this.rainPositions;
      const fallSpeed = isStorm ? 39 : 28;
      const windX = isStorm ? 6.5 : 0.8;
      for (let i = 0; i < rp.length; i += 3) {
        rp[i] += windX * dt;
        rp[i + 1] -= fallSpeed * dt;
        if (rp[i + 1] < -2) {
          rp[i] = (Math.random() - 0.5) * 60;
          rp[i + 1] = 24 + Math.random() * 4;
          rp[i + 2] = (Math.random() - 0.5) * 60;
        }
      }
      this.rainPoints.position.set(this.camera.position.x, Math.max(0, this.camera.position.y - 6), this.camera.position.z);
      (this.rainPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private syncTrailerTransform(dt: number): void {
    if (!this.bus.trailerRoot || !this.bus.bellows || !this.bus.spec.trailerLength) return;
    const hitchDist = -2.85;
    const hx = this.pos.x + Math.sin(this.heading) * hitchDist;
    const hz = this.pos.z + Math.cos(this.heading) * hitchDist;
    const angleDiff = Math.atan2(Math.sin(this.heading - this.trailerHeading), Math.cos(this.heading - this.trailerHeading));
    const followSpeed = Math.min(1, Math.abs(this.speed) * 0.38 * dt);
    const nextAngle = Math.atan2(
      Math.sin(this.trailerHeading + angleDiff * followSpeed),
      Math.cos(this.trailerHeading + angleDiff * followSpeed),
    );
    const clampedDiff = THREE.MathUtils.clamp(
      Math.atan2(Math.sin(this.heading - nextAngle), Math.cos(this.heading - nextAngle)),
      -0.62,
      0.62,
    );
    this.trailerHeading = this.heading - clampedDiff;
    this.trailerPos.set(hx, this.pos.y, hz);
    this.bus.trailerRoot.position.copy(this.trailerPos);
    this.bus.trailerRoot.rotation.set(this.roadPitch * 0.85, this.trailerHeading, this.bodyRoll * 0.35);
    this.bus.bellows.position.set(hx, this.pos.y + this.kneelY, hz);
    this.bus.bellows.rotation.set(this.roadPitch, this.heading - clampedDiff * 0.5, this.bodyRoll * 0.5);
    this.bus.trailerWheels?.forEach((w) => (w.spin.rotation.x += (this.speed * dt) / 0.53));
  }

  private updateTraffic(dt: number, fx: number, fz: number): void {
    const L = this.world.roadLength;
    const busFrontX = this.pos.x + fx * this.bus.frontOffsetZ;
    const busFrontZ = this.pos.z + fz * this.bus.frontOffsetZ;
    const busHealth = this.getBusHealth(this.bus.spec.id);

    this.world.lights.forEach((l, k) => {
      const cycle = (this.worldTime + k * 7.5) % 20;
      l.isRed = cycle >= 12.5;
      l.isAmber = cycle >= 10.5 && cycle < 12.5;
      (l.redMesh.material as THREE.MeshBasicMaterial).color.set(l.isRed ? '#ff2b2b' : '#3a0d0d');
      (l.amberMesh.material as THREE.MeshBasicMaterial).color.set(l.isAmber ? '#fbbf24' : '#3d2105');
      (l.greenMesh.material as THREE.MeshBasicMaterial).color.set(!l.isRed && !l.isAmber ? '#22c55e' : '#082b15');
      if (this.mode === 'playing') {
        const dx = busFrontX - l.worldPos.x;
        const dz = busFrontZ - l.worldPos.z;
        const signed = dx * l.tangent.x + dz * l.tangent.z;
        const near = Math.hypot(dx, dz) < 26;
        if (l.isRed && near && l.lastFrontDist < 0 && signed >= 0 && this.speed > 1.2) {
          this.save.money -= 75000;
          this.save.totalFines += 75000;
          this.sessionFines += 75000;
          this.safetyScore = Math.max(0, this.safetyScore - 10);
          this.audio.playFineAlert();
          this.toast(`Menerobos lampu merah! Denda ${formatRp(75000)}`, 'danger');
        }
        l.lastFrontDist = near ? signed : 0;
      }
    });

    const trafficSpeedScale = this.trafficMode === 'padat' ? 0.68 : this.trafficMode === 'sepi' ? 1.15 : 1.0;
    const weatherSpeedScale = this.weather === 'storm' ? 0.72 : this.weather === 'fog' ? 0.76 : this.weather === 'rain' ? 0.85 : 1.0;

    for (const c of this.cars) {
      if (!c.active) continue;
      c.passCooldown = Math.max(0, c.passCooldown - dt);
      const s = this.world.sampleAt(c.u);
      const yaw = s.yaw + (c.dir < 0 ? Math.PI : 0);
      const cx = Math.sin(yaw);
      const cz = Math.cos(yaw);
      const carX = s.point.x + s.right.x * c.laneOff;
      const carZ = s.point.z + s.right.z * c.laneOff;
      const laneSteerYaw = THREE.MathUtils.clamp((c.targetLane - c.laneOff) * -0.095 * c.dir, -0.22, 0.22);
      const targetPitch = -Math.atan(s.slope * c.dir);
      c.smoothPitch = THREE.MathUtils.damp(c.smoothPitch, targetPitch, 9.0, dt);
      c.group.position.set(carX, s.point.y + 0.03, carZ);
      c.group.rotation.set(c.smoothPitch, yaw + laneSteerYaw, 0);

      const isAhead = (px: number, pz: number, dist: number, w: number) => {
        const f = (px - carX) * cx + (pz - carZ) * cz;
        const side = Math.abs((px - carX) * cz - (pz - carZ) * cx);
        return f > 0 && f < dist && side < w;
      };
      const busBlocked = [0, 0.45, 0.85, 1].some((k) =>
        isAhead(this.pos.x + fx * this.bus.frontOffsetZ * k, this.pos.z + fz * this.bus.frontOffsetZ * k, 12.5, 2.6),
      );
      const carBlocked = this.cars.some(
        (o) => o.active && o !== c && isAhead(o.group.position.x, o.group.position.z, c.length * 0.5 + 8.5, 2.2),
      );
      const redStop = this.world.lights.some((l) => {
        const m = ((((l.u - c.u) * c.dir) % 1) + 1) % 1 * L;
        return l.isRed && m > 3.5 && m < 10.5;
      });

      const targetMax = c.maxSpeed * trafficSpeedScale * weatherSpeedScale;
      if (busBlocked && !redStop && c.passCooldown <= 0 && Math.abs(this.speed) < targetMax * 0.65 && this.trafficMode !== 'padat') {
        const clear = !this.cars.some(
          (o) => o.active && o !== c && o.dir !== c.dir && Math.hypot(o.group.position.x - carX, o.group.position.z - carZ) < 34,
        );
        if (clear) {
          c.targetLane = -c.dir * 3.8;
          c.passCooldown = 4.5;
        }
      } else if (Math.abs(c.laneOff - c.baseLane) > 0.5 && c.passCooldown < 1.5 && !busBlocked) {
        c.targetLane = c.baseLane;
      }

      c.laneOff = THREE.MathUtils.damp(c.laneOff, c.targetLane, 2.6, dt);
      const shouldStop = (busBlocked && Math.abs(c.targetLane - c.baseLane) < 1.0) || carBlocked || redStop;
      c.speed = THREE.MathUtils.damp(c.speed, shouldStop ? 0 : targetMax, shouldStop ? 6.5 : 1.4, dt);
      c.u = (((c.u + (c.dir * c.speed * dt) / L) % 1) + 1) % 1;
      for (const w of c.wheels) w.rotation.x += (c.speed * dt) / 0.35;

      c.headlights.forEach((h) => (h.material as THREE.MeshBasicMaterial).color.set(this.headlightsActive ? '#fef9c3' : '#94a3b8'));
      c.brakes.forEach((b) => (b.material as THREE.MeshBasicMaterial).color.set(shouldStop ? '#ff2222' : '#450a0a'));
      const laneDiff = c.targetLane - c.laneOff;
      const blinkOn = Math.floor(this.worldTime * 4) % 2 === 0;
      (c.blinkerL.material as THREE.MeshBasicMaterial).color.set(laneDiff < -0.3 && blinkOn ? '#f59e0b' : '#451a03');
      (c.blinkerR.material as THREE.MeshBasicMaterial).color.set(laneDiff > 0.3 && blinkOn ? '#f59e0b' : '#451a03');

      if (this.mode === 'playing' && this.hitCooldown <= 0) {
        const hitDist = c.length > 5.5 ? 3.1 : 2.55;
        const hit = [0, 0.35, 0.7, 1].some(
          (k) => Math.hypot(this.pos.x + fx * this.bus.frontOffsetZ * k - carX, this.pos.z + fz * this.bus.frontOffsetZ * k - carZ) < hitDist,
        );
        if (hit && (Math.abs(this.speed) > 0.8 || c.speed > 1.2)) {
          this.hitCooldown = 2.6;
          this.shake = 0.55;
          this.speed *= -0.25;
          c.speed = 0;
          busHealth.body = Math.max(10, busHealth.body - 16);
          busHealth.engine = Math.max(15, busHealth.engine - 9);
          busHealth.brakes = Math.max(20, busHealth.brakes - 6);
          this.save.money -= 120000;
          this.save.totalFines += 120000;
          this.sessionFines += 120000;
          this.safetyScore = Math.max(0, this.safetyScore - 14);
          this.audio.playCrash();
          persistSaveData(this.save);
          this.onSaveChange({ ...this.save });
          this.toast(`Tabrakan! Bodi & mesin rusak · Denda ${formatRp(120000)}`, 'danger');
        }
      }
    }

    const walkerCap =
      (this.trafficMode === 'sepi' ? 12 : this.trafficMode === 'padat' ? 32 : 22) *
      (this.weather === 'storm' ? 0.3 : this.weather === 'rain' ? 0.55 : 1);
    this.walkers.forEach((w, idx) => {
      const visible = idx < walkerCap;
      w.group.visible = visible;
      if (!visible) return;
      w.u = (((w.u + (w.dir * 1.25 * dt) / L) % 1) + 1) % 1;
      const s = this.world.sampleAt(w.u);
      const stride = this.worldTime * 6.4 + w.phase;
      const bob = Math.abs(Math.sin(stride)) * 0.048;
      w.group.position.set(s.point.x + s.right.x * w.offset, s.point.y + bob, s.point.z + s.right.z * w.offset);
      w.group.rotation.y = s.yaw + (w.dir < 0 ? Math.PI : 0);
      const swing = Math.sin(stride) * 0.48;
      w.legL.rotation.x = swing;
      w.legR.rotation.x = -swing;
      w.armL.rotation.x = -swing * 0.72;
      w.armR.rotation.x = swing * 0.72;
    });
  }

  private tick = (now: number) => {
    if (this.disposed) return;
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    this.harshCooldown = Math.max(0, this.harshCooldown - dt);
    this.toastTimer = Math.max(0, this.toastTimer - dt);
    this.shake = Math.max(0, this.shake - dt * 1.8);

    if (this.blinker !== 'off') {
      this.blinkerTimer += dt;
      if (this.blinkerTimer >= 0.42) {
        this.blinkerTimer = 0;
        this.blinkerPhase = !this.blinkerPhase;
        if (this.mode === 'playing') this.audio.playBlinkerClick(this.blinkerPhase);
      }
    } else {
      this.blinkerPhase = false;
    }

    const gp = this.pollGamepad();
    const spec = this.bus.spec;
    const mods = this.getBusMods(spec.id);
    const health = this.getBusHealth(spec.id);
    let curFuel = this.save.busFuel[spec.id] ?? spec.fuelCapacity;

    this.starterHintCooldown = Math.max(0, this.starterHintCooldown - dt);
    if (this.engineStarting) {
      this.starterTimer -= dt;
      if (this.starterTimer <= 0) {
        this.engineStarting = false;
        this.engineOn = true;
        this.toast('Mesin menyala — siap jalan!', 'success');
        this.emitHud();
      }
    }

    if (this.mode === 'playing') {
      const kGas = this.keys.arrowup || this.keys.w || this.touch.gas ? 1 : 0;
      const kBrk = this.keys.arrowdown || this.keys.s || this.touch.brake ? 1 : 0;
      const kTurn = (this.keys.arrowleft || this.keys.a || this.touch.left ? 1 : 0) -
                    (this.keys.arrowright || this.keys.d || this.touch.right ? 1 : 0);

      const rawGas = Math.max(kGas, gp.gas);
      if (rawGas > 0.1 && !this.engineOn && !this.engineStarting && this.starterHintCooldown <= 0) {
        this.starterHintCooldown = 2.6;
        this.toast('Nyalakan mesin dulu — tekan K atau tombol Starter!', 'warning');
      }
      const gas = this.engineOn && !this.doorsOpen && curFuel > 0.2 ? rawGas : 0;
      const brk = Math.max(kBrk, gp.brake);
      const steerInput =
        Math.abs(gp.steer) > 0.05
          ? gp.steer
          : Math.abs(this.wheelSteerInput) > 0.02
          ? this.wheelSteerInput
          : kTurn;

      const oldSpeed = this.speed;
      this.isRegen = false;

      const closest = this.world.findClosest(this.pos.x, this.pos.z);
      const fx = Math.sin(this.heading);
      const fz = Math.cos(this.heading);
      const alignDir = fx * closest.sample.tangent.x + fz * closest.sample.tangent.z >= 0 ? 1 : -1;
      this.currentSlope = closest.sample.slope * alignDir;
      this.pos.y = THREE.MathUtils.damp(this.pos.y, closest.sample.point.y, 12, dt);
      this.roadPitch = THREE.MathUtils.damp(this.roadPitch, -Math.atan(this.currentSlope), 8, dt);

      const enginePowerFactor = (1 + mods.engineLevel * 0.14) * (health.engine < 45 ? 0.68 : 1.0);
      const brakeFactor = health.brakes < 40 ? 0.62 : 1.0;

      const kmhAbs = Math.abs(this.speed) * 3.6;
      const topKmh = Math.max(40, spec.topSpeed * (1 + mods.engineLevel * 0.08) * 3.6);
      const GEAR_FRAC = [0.22, 0.37, 0.53, 0.69, 0.85, 1.04];

      this.shiftTimer = Math.max(0, this.shiftTimer - dt);
      this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);

      let gearMult = 1;
      if (this.manualGear) {
        const gearTop = topKmh * GEAR_FRAC[this.gearIndex - 1];
        const prevTop = this.gearIndex === 1 ? 0 : topKmh * GEAR_FRAC[this.gearIndex - 2];
        if (kmhAbs > gearTop * 1.02) gearMult = 0.06; // gentle rev limiter
        else if (this.gearIndex >= 3 && kmhAbs < prevTop * 0.52) gearMult = 0.52; // bogging in high gear
      } else if (this.shiftCooldown <= 0 && this.speed >= -0.15) {
        const curTop = topKmh * GEAR_FRAC[this.gearIndex - 1];
        const prevTop = this.gearIndex === 1 ? 0 : topKmh * GEAR_FRAC[this.gearIndex - 2];
        const upshiftRatio = gas > 0.75 ? 0.88 : 0.74;
        const downshiftRatio = gas > 0.82 ? 0.78 : 0.56;
        if (this.gearIndex < 6 && kmhAbs > curTop * upshiftRatio) {
          this.gearIndex += 1;
          this.shiftTimer = spec.fuelType === 'electric' ? 0.06 : 0.32;
          this.shiftCooldown = 0.78;
        } else if (this.gearIndex > 1 && kmhAbs < prevTop * downshiftRatio) {
          this.gearIndex -= 1;
          this.shiftTimer = spec.fuelType === 'electric' ? 0.04 : 0.24;
          this.shiftCooldown = 0.72;
        }
      }

      // Smooth clutch torque cut during gear transitions (no harsh slam or jerk!)
      const shiftTorque =
        this.shiftTimer > 0 && spec.fuelType !== 'electric'
          ? 0.28 + 0.72 * (1 - Math.sin((this.shiftTimer / 0.32) * Math.PI * 0.5))
          : 1.0;

      if (gas > 0.01) {
        const topRatio = Math.max(0, this.speed) / (spec.topSpeed * (1 + mods.engineLevel * 0.08));
        // Gentle low-end torque curve for butter-smooth starts
        const launchEase = THREE.MathUtils.clamp(0.72 + (kmhAbs / 12) * 0.28, 0.72, 1.0);
        this.speed += spec.accel * enginePowerFactor * gas * gearMult * shiftTorque * launchEase * (1 - topRatio * 0.7) * dt;
        const load = 1 + Math.max(0, this.currentSlope) * 6.5;
        curFuel = Math.max(0, curFuel - spec.fuelBurnRate * gas * load * dt * 0.45);
        health.tempC = THREE.MathUtils.damp(health.tempC, 92 + this.currentSlope * 90 + (this.rpmRatio > 0.88 ? 18 : 0), 0.25, dt);
        health.engine = Math.max(10, health.engine - (health.tempC > 105 ? 0.22 : 0.028) * gas * dt);
      } else {
        health.tempC = THREE.MathUtils.damp(health.tempC, 82, 0.3, dt);
      }

      // Driver stamina drops gradually (faster at night!)
      if (Math.abs(this.speed) > 1.0) {
        const isNight = this.clockHour >= 21 || this.clockHour < 5;
        this.save.driverEnergy = Math.max(5, this.save.driverEnergy - (isNight ? 0.42 : 0.22) * dt);
      }

      this.brakeApplied = brk > 0.08;
      if (this.brakeApplied) {
        if (this.speed > 0.35) {
          if (!this.braking) {
            this.airPressure = Math.max(0, this.airPressure - 6.5);
            this.braking = true;
          }
          const airFactor = this.airPressure > 24 ? 1.0 : 0.42;
          const wetGrip = this.weather === 'storm' ? 0.72 : this.weather === 'rain' ? 0.86 : 1.0;
          this.speed = Math.max(0, this.speed - spec.brakePower * brakeFactor * wetGrip * brk * airFactor * dt);
          health.brakes = Math.max(12, health.brakes - 0.08 * brk * dt);
          if (spec.fuelType === 'electric') {
            this.isRegen = true;
            curFuel = Math.min(spec.fuelCapacity, curFuel + 0.9 * brk * dt);
          }
        } else if (this.engineOn && !this.doorsOpen && !this.braking) {
          this.speed = Math.max(-4.5, this.speed - 2.4 * brk * dt);
        }
      } else {
        if (this.braking) this.audio.playAirHiss(0.09);
        this.braking = false;
      }

      this.airPressure = Math.min(100, this.airPressure + 4.8 * dt);
      const drag = (0.14 + this.speed * this.speed * 0.0022 + (this.retarder && gas < 0.05 && this.speed > 0.5 ? 1.95 : 0)) * dt;
      this.speed += -this.currentSlope * 5.6 * dt;
      if (Math.abs(this.speed) < drag && gas < 0.05) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;

      if (closest.distSq > 84 && Math.abs(this.speed) > 6) {
        this.speed -= Math.sign(this.speed) * 7.5 * dt;
      }
      this.speed = Math.min(this.speed, spec.topSpeed * (1 + mods.engineLevel * 0.08));

      const maxSteer = 0.6 / (1 + Math.abs(this.speed) * 0.085);
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * maxSteer, 5.5, dt);
      const yawRate = (this.speed * Math.tan(this.steerAngle)) / spec.wheelbase;
      this.heading += yawRate * dt;
      const nfx = Math.sin(this.heading);
      const nfz = Math.cos(this.heading);
      this.pos.x += nfx * this.speed * dt;
      this.pos.z += nfz * this.speed * dt;
      this.save.totalKm += (Math.abs(this.speed) * dt) / 1000;

      const accel = (this.speed - oldSpeed) / Math.max(0.001, dt);
      const latAccel = this.speed * yawRate;
      this.bodyRoll = THREE.MathUtils.damp(
        this.bodyRoll,
        THREE.MathUtils.clamp(latAccel * 0.013 * spec.maxRollFactor, -0.095, 0.095) + (this.doorsOpen ? 0.032 : 0),
        5.0,
        dt,
      );
      this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, THREE.MathUtils.clamp(-accel * 0.008, -0.055, 0.055), 5.0, dt);
      this.kneelY = THREE.MathUtils.damp(this.kneelY, this.doorsOpen ? -0.1 : 0, 4.5, dt);

      if ((Math.abs(latAccel) > 4.0 || accel < -5.8) && this.passengers > 0 && this.harshCooldown <= 0) {
        this.save.money -= 15000;
        this.save.totalFines += 15000;
        this.sessionFines += 15000;
        this.safetyScore = Math.max(0, this.safetyScore - 2);
        this.harshCooldown = 4.2;
        this.audio.playFineAlert();
        this.toast(`Mengemudi terlalu kasar! −${formatRp(15000)}`, 'warning');
      }

      // Physically-linked damped RPM curve matched to active gear ratio (zero modulo snapping!)
      const gTopKmh = topKmh * GEAR_FRAC[this.gearIndex - 1];
      const gBaseKmh = this.gearIndex === 1 ? 0 : topKmh * GEAR_FRAC[this.gearIndex - 2] * 0.45;
      const gRatio = THREE.MathUtils.clamp((kmhAbs - gBaseKmh) / Math.max(12, gTopKmh - gBaseKmh), 0, 1.08);
      const targetRpm = this.engineOn
        ? this.speed < -0.15
          ? THREE.MathUtils.clamp(0.2 + (kmhAbs / 18) * 0.52 + (brk > 0.05 ? 0.08 : 0), 0.16, 0.85)
          : THREE.MathUtils.clamp(
              0.16 + gRatio * 0.72 + (gas > 0.05 ? 0.08 : -0.03) - (this.shiftTimer > 0 ? 0.1 : 0),
              0.14,
              0.98,
            )
        : this.engineStarting
        ? 0.34
        : 0;
      this.rpmRatio = THREE.MathUtils.damp(this.rpmRatio, targetRpm, this.shiftTimer > 0 ? 5.2 : 8.5, dt);
      this.save.busFuel[spec.id] = curFuel;

      // Active POI Boarding / Mission Advance
      const poi = this.world.pois[this.nextPoiIdx];
      const busMidX = this.pos.x + nfx * this.bus.midOffsetZ;
      const busMidZ = this.pos.z + nfz * this.bus.midOffsetZ;
      const poiDist = Math.hypot(busMidX - poi.stopPos.x, busMidZ - poi.stopPos.z);
      this.stopTimeLeft -= dt;

      if (poiDist < 8.6 && this.doorsOpen && !this.stopServed && Math.abs(this.speed) < 0.7) {
        if (this.stopServiceTimer === 0 && poi.kind === 'stop') {
          const down = Math.min(this.passengers, Math.floor(Math.random() * (Math.min(this.passengers, 5) + 1)));
          const up = Math.min(4, spec.capacity - (this.passengers - down));
          this.alightingCount = down;
          this.boardingCount = up;
          const rightX = -nfz;
          const rightZ = nfx;
          const doorX = this.pos.x + nfx * (this.bus.frontOffsetZ - 1.7) + rightX * (spec.width / 2 + 0.5);
          const doorZ = this.pos.z + nfz * (this.bus.frontOffsetZ - 1.7) + rightZ * (spec.width / 2 + 0.5);
          const doorWorld = new THREE.Vector3(doorX, this.pos.y, doorZ);
          for (let j = 0; j < Math.min(up, poi.waiting.length); j++) {
            const wp = poi.waiting[j];
            const startW = new THREE.Vector3();
            wp.group.getWorldPosition(startW);
            wp.group.visible = false;
            this.spawnWalkingPassenger(startW, doorWorld, wp.color, wp.skin);
          }
        }
        this.stopServiceTimer += dt;
        if (this.stopServiceTimer >= 1.9) {
          this.stopServed = true;
          const up = poi.kind === 'stop' ? this.boardingCount : 0;
          const down = poi.kind === 'stop' ? this.alightingCount : 0;
          this.passengers = Math.max(0, Math.min(spec.capacity, this.passengers + up - down));
          // Base Rupiah fare scales dramatically with AKAP + Multimedia TV + AC mods!
          const perPax = (this.missionMode === 'akap' ? 65000 : 12000) + mods.tvLevel * 4500 + mods.acLevel * 5500;
          const totalGain = up * perPax + (this.stopTimeLeft > 0 ? (this.missionMode === 'akap' ? 95000 : 35000) : 0);
          this.save.money += totalGain;
          this.save.xp += 35 + up * 8;
          this.save.totalPassengers += up;
          this.sessionEarnings += totalGain;
          this.sessionStops += 1;
          this.recalcLevel();
          this.audio.playFareChime();
          this.unlockAchievement('first_stop');
          if (this.missionMode === 'akap') this.unlockAchievement('akap_driver');
          if (this.clockHour >= 20 || this.clockHour < 5) this.unlockAchievement('night_owl');
          if (this.save.totalPassengers >= 50) this.unlockAchievement('pax_50');

          const servedName = poi.name;
          const servedKind = poi.kind;
          this.advanceToNextPoi();
          persistSaveData(this.save);
          this.onSaveChange({ ...this.save });
          this.toast(
            servedKind === 'stop'
              ? `${up} naik, ${down} turun (+${formatRp(totalGain)})`
              : `Check-in ${servedName}! Lanjut ke halte berikutnya`,
            'success',
          );
        }
      }

      this.saveAccum += dt;
      if (this.saveAccum > 4) {
        this.saveAccum = 0;
        persistSaveData(this.save);
      }
    } else {
      this.speed = 0;
      this.rpmRatio = 0.12;
      this.isRegen = false;
    }

    // Apply bus transforms & animations
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    this.bus.root.position.copy(this.pos);
    this.bus.root.rotation.set(0, this.heading, 0);
    const idleVib =
      this.engineOn && spec.fuelType === 'diesel'
        ? Math.sin(this.worldTime * 48) * 0.0042 * (Math.abs(this.speed) < 1 ? 1.25 : 0.45)
        : 0;
    this.bus.body.rotation.set(this.roadPitch + this.bodyPitch, 0, this.bodyRoll);
    this.bus.body.position.y = this.kneelY + idleVib;

    // Pneumatic pop-out sliding doors
    this.doorSlide = THREE.MathUtils.damp(this.doorSlide, this.doorsOpen ? 0.65 : 0, 5.5, dt);
    const doorPop = Math.sin(Math.min(1, this.doorSlide / 0.65) * Math.PI * 0.5) * 0.14;
    this.bus.doorFront.position.x = -spec.width / 2 - 0.02 - doorPop;
    this.bus.doorBack.position.x = -spec.width / 2 - 0.02 - doorPop;
    this.bus.doorFront.position.z = this.bus.frontOffsetZ - 1.38 + this.doorSlide;
    this.bus.doorBack.position.z = this.bus.frontOffsetZ - 2.14 - this.doorSlide;

    // Pneumatic gear-shift air puff sound
    if (this.gearIndex !== this.lastGear) {
      if (this.mode === 'playing' && this.engineOn && Math.abs(this.speed) > 2.0) {
        this.audio.playGearShiftPuff(0.05);
      }
      this.lastGear = this.gearIndex;
    }

    // Diesel exhaust smoke puffs & wet-road tire water spray
    const throttledNow = this.keys.arrowup || this.keys.w || this.touch.gas || gp.gas > 0.08;
    if (spec.fuelType === 'diesel' && (this.engineOn || this.engineStarting)) {
      this.exhaustSpawnAccum += dt;
      const interval = this.engineStarting ? 0.09 : throttledNow ? 0.075 : 0.24;
      if (this.exhaustSpawnAccum >= interval) {
        this.exhaustSpawnAccum = 0;
        _v1.copy(this.bus.exhaustLocalPos).applyAxisAngle(_yAxis, this.heading).add(this.pos);
        const kick = Math.max(0.8, Math.abs(this.speed) * 0.22);
        this.spawnPuff(
          _v1.x,
          _v1.y + 0.04,
          _v1.z,
          -fx * kick + (Math.random() - 0.5) * 0.45,
          0.55 + Math.random() * 0.35,
          -fz * kick + (Math.random() - 0.5) * 0.45,
          this.engineStarting || throttledNow ? '#475569' : '#94a3b8',
          this.engineStarting ? 1.1 : 0.85,
          this.engineStarting ? 0.72 : throttledNow ? 0.65 : 0.42,
          2.2,
          this.engineStarting ? 0.38 : throttledNow ? 0.28 : 0.14,
        );
      }
    }
    if ((this.weather === 'rain' || this.weather === 'storm') && Math.abs(this.speed) > 4.2) {
      this.spraySpawnAccum += dt;
      const sInterval = this.weather === 'storm' ? 0.055 : 0.085;
      if (this.spraySpawnAccum >= sInterval) {
        this.spraySpawnAccum = 0;
        const side = Math.random() > 0.5 ? 1 : -1;
        _v2.set(side * (spec.width * 0.44), 0.26, this.bus.midOffsetZ - spec.length * 0.34);
        _v2.applyAxisAngle(_yAxis, this.heading).add(this.pos);
        const sprayBack = Math.max(1.2, Math.abs(this.speed) * 0.38);
        this.spawnPuff(
          _v2.x,
          _v2.y,
          _v2.z,
          -fx * sprayBack + (Math.random() - 0.5) * 1.1,
          0.7 + Math.random() * 0.65,
          -fz * sprayBack + (Math.random() - 0.5) * 1.1,
          '#e0f2fe',
          0.55,
          0.68,
          2.4,
          this.weather === 'storm' ? 0.32 : 0.22,
        );
      }
    }
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const prog = 1 - p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 1.6));
      p.mesh.scale.setScalar(p.baseScale * (1 + prog * p.grow));
      p.mat.opacity = p.baseOpacity * (1 - prog) * (1 - prog);
    }

    this.bus.wheels.forEach((w) => {
      w.spin.rotation.x += (this.speed * dt) / 0.53;
      if (w.isFront) w.pivot.rotation.y = this.steerAngle;
    });
    this.bus.steeringWheel.rotation.z = -this.steerAngle * 6.5;

    // Animated Strobe LED Mod!
    if (mods.strobeLed) {
      const idxWave = Math.floor(this.worldTime * 10) % 6;
      this.bus.strobeMeshes.forEach((sm, i) => {
        (sm.material as THREE.MeshBasicMaterial).color.set(
          i === idxWave || i === (idxWave + 3) % 6 ? '#ffffff' : i % 2 === 0 ? '#0284c7' : '#ef4444',
        );
      });
    }

    if (this.wipersOn) {
      this.wiperPhase += dt * (this.weather === 'storm' ? 6.8 : this.weather === 'rain' ? 4.8 : 3.2);
      const sweep = Math.sin(this.wiperPhase) * 0.85;
      this.bus.wiperL.rotation.z = sweep;
      this.bus.wiperR.rotation.z = sweep;
      if (Math.sign(sweep) !== this.wiperLastSide && Math.sign(sweep) !== 0 && this.mode === 'playing') {
        this.wiperLastSide = Math.sign(sweep);
        this.audio.playWiperSwish();
      }
    } else {
      this.bus.wiperL.rotation.z = THREE.MathUtils.damp(this.bus.wiperL.rotation.z, -0.82, 5, dt);
      this.bus.wiperR.rotation.z = THREE.MathUtils.damp(this.bus.wiperR.rotation.z, -0.82, 5, dt);
    }

    this.bus.headlightMeshes.forEach((m) => (m.material as THREE.MeshBasicMaterial).color.set(this.headlightsActive ? '#fff8cc' : '#94a3b8'));
    this.bus.spotLeft.intensity = this.headlightsActive ? 58 : 0;
    this.bus.spotRight.intensity = this.headlightsActive ? 58 : 0;
    this.bus.brakeMeshes.forEach((m) => (m.material as THREE.MeshBasicMaterial).color.set(this.brakeApplied || this.doorsOpen ? '#ff2424' : '#551111'));
    const leftOn = (this.blinker === 'left' || this.blinker === 'hazard') && this.blinkerPhase;
    const rightOn = (this.blinker === 'right' || this.blinker === 'hazard') && this.blinkerPhase;
    this.bus.leftBlinkers.forEach((m) => (m.material as THREE.MeshBasicMaterial).color.set(leftOn ? '#f59e0b' : '#451a03'));
    this.bus.rightBlinkers.forEach((m) => (m.material as THREE.MeshBasicMaterial).color.set(rightOn ? '#f59e0b' : '#451a03'));

    this.syncTrailerTransform(dt);
    this.updateEnvironment(dt);
    this.updateTraffic(dt, fx, fz);

    // Moving passengers
    for (let i = this.movingPax.length - 1; i >= 0; i--) {
      const p = this.movingPax[i];
      p.t += dt;
      const k = Math.min(1, p.t / p.duration);
      p.group.position.lerpVectors(p.from, p.to, k);
      const stride = p.t * 10.5;
      p.group.position.y += Math.abs(Math.sin(stride)) * 0.045;
      p.group.rotation.y = Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z);
      const sw = Math.sin(stride) * 0.56;
      p.legL.rotation.x = sw;
      p.legR.rotation.x = -sw;
      p.armL.rotation.x = -sw * 0.72;
      p.armR.rotation.x = sw * 0.72;
      if (k >= 1) {
        this.scene.remove(p.group);
        this.movingPax.splice(i, 1);
      }
    }

    const throttleAudible =
      this.mode === 'playing' &&
      this.engineOn &&
      !this.doorsOpen &&
      curFuel > 0.2 &&
      (this.keys.arrowup || this.keys.w || this.touch.gas || gp.gas > 0.05);
    this.audio.updateEngine(
      this.engineOn ? this.rpmRatio : 0,
      this.speed,
      throttleAudible,
      spec.fuelType,
      this.mode === 'playing',
      this.rainIntensity,
      this.isRegen,
      this.hornActive,
      mods.hornMode,
      dt,
      this.engineOn,
    );

    const isCockpit = this.mode === 'playing' && this.cameraView === 1;
    this.bus.extGroup.visible = !isCockpit;
    this.bus.cabGroup.visible = isCockpit;
    this.bus.root.updateMatrixWorld(true);

    const midX = this.pos.x + fx * this.bus.midOffsetZ;
    const midZ = this.pos.z + fz * this.bus.midOffsetZ;
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.45 : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.35 : 0;

    if (this.mode === 'title') {
      this.titleOrbit += dt * 0.16;
      const dist = spec.type === 'articulated' ? 21 : 16.5;
      _camGoal.set(midX + Math.sin(this.titleOrbit) * dist, this.pos.y + 5.2, midZ + Math.cos(this.titleOrbit) * dist);
      _lookGoal.set(midX, this.pos.y + 1.8, midZ);
      this.camera.position.lerp(_camGoal, Math.min(1, 3 * dt));
      _lookCur.lerp(_lookGoal, Math.min(1, 4 * dt));
      this.camera.lookAt(_lookCur);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 3, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'garage') {
      this.garageOrbit += dt * 0.36;
      const dist = spec.type === 'articulated' ? 20.5 : spec.type === 'doubledecker' ? 16 : 14.5;
      _camGoal.set(midX + Math.sin(this.garageOrbit) * dist, this.pos.y + 3.8, midZ + Math.cos(this.garageOrbit) * dist);
      _lookGoal.set(midX, this.pos.y + 1.75, midZ);
      this.camera.position.lerp(_camGoal, Math.min(1, 4.5 * dt));
      _lookCur.lerp(_lookGoal, Math.min(1, 5.5 * dt));
      this.camera.lookAt(_lookCur);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 3, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraView === 0) {
      const followDist = spec.type === 'articulated' ? 20 : spec.length + 7.5;
      const followH = spec.type === 'doubledecker' ? 8.2 : 6.4;
      _camGoal.set(midX - fx * followDist + shakeX, this.pos.y + followH + shakeY, midZ - fz * followDist);
      _lookGoal.set(midX + fx * 10, this.pos.y + 2.1, midZ + fz * 10);
      this.camera.position.lerp(_camGoal, Math.min(1, 5.5 * dt));
      _lookCur.lerp(_lookGoal, Math.min(1, 7.5 * dt));
      this.camera.lookAt(_lookCur);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62 + Math.min(10, Math.abs(this.speed) * 0.45), 4, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraView === 1) {
      _v1.set(0.62, spec.type === 'doubledecker' ? 2.58 : 2.48, this.bus.frontOffsetZ - 1.72);
      this.bus.body.localToWorld(_v1);
      _v2.set(0.35, 2.08, this.bus.frontOffsetZ + 12);
      this.bus.body.localToWorld(_v2);
      this.camera.position.set(_v1.x + shakeX * 0.3, _v1.y + shakeY * 0.3, _v1.z);
      this.camera.lookAt(_v2);
      this.camera.fov = 72;
      this.camera.updateProjectionMatrix();
      if (this.mirrorRT && this.mirrorFrame % 2 === 0) {
        _v1.set(spec.width / 2 + 0.35, 2.4, this.bus.frontOffsetZ - 0.5);
        this.bus.body.localToWorld(_v1);
        _v2.set(spec.width / 2 + 0.9, 1.9, this.bus.frontOffsetZ - 18);
        this.bus.body.localToWorld(_v2);
        this.mirrorCam.position.copy(_v1);
        this.mirrorCam.lookAt(_v2);
        // Hide cabGroup during mirror render to prevent WebGL feedback loop with mirrorRT
        this.bus.cabGroup.visible = false;
        this.renderer.setRenderTarget(this.mirrorRT);
        this.renderer.render(this.scene, this.mirrorCam);
        this.renderer.setRenderTarget(null);
        this.bus.cabGroup.visible = true;
      }
      this.mirrorFrame++;
    } else if (this.cameraView === 2) {
      _v1.set(-5.8, 3.6, this.bus.frontOffsetZ + 4.8);
      this.bus.body.localToWorld(_v1);
      _v2.set(-1.1, 1.4, this.bus.frontOffsetZ - 1.8);
      this.bus.body.localToWorld(_v2);
      this.camera.position.lerp(_v1, Math.min(1, 6 * dt));
      this.camera.lookAt(_v2);
    } else {
      this.orbitAngle += dt * 0.32;
      const dist = spec.type === 'articulated' ? 21 : 16;
      this.camera.position.set(midX + Math.sin(this.orbitAngle) * dist, this.pos.y + 5.6, midZ + Math.cos(this.orbitAngle) * dist);
      this.camera.lookAt(midX, this.pos.y + 2.0, midZ);
    }

    this.renderer.render(this.scene, this.camera);
    if (this.mode === 'playing') this.drawMiniMap();

    this.hudAccum += dt;
    if (this.hudAccum >= 0.07) {
      this.hudAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(() => this.tick(performance.now()));
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private drawMiniMap(): void {
    const canvas = this.miniMapCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(11, 17, 24, 0.9)';
    ctx.fillRect(0, 0, w, h);

    // Auto-fit bounds to current OSRM route!
    let maxExt = 150;
    for (let i = 0; i < this.world.sampleCount; i += 8) {
      const p = this.world.samples[i].point;
      maxExt = Math.max(maxExt, Math.abs(p.x), Math.abs(p.z));
    }
    const scale = (Math.min(w, h) * 0.41) / maxExt;
    const cx = w / 2;
    const cz = h / 2;
    const tx = (x: number) => cx + x * scale;
    const tz = (z: number) => cz + z * scale;

    // Road polyline
    ctx.strokeStyle = this.missionMode === 'akap' ? '#f59e0b' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= this.world.sampleCount; i += 4) {
      const p = this.world.samples[i % this.world.sampleCount].point;
      if (i === 0) ctx.moveTo(tx(p.x), tz(p.z));
      else ctx.lineTo(tx(p.x), tz(p.z));
    }
    ctx.stroke();

    // Dashed repair guidance line when bus is damaged!
    const health = this.getBusHealth(this.bus.spec.id);
    const damaged = health.engine < 55 || health.brakes < 50 || health.body < 55;
    if (damaged) {
      const spbu = this.getNearestSpbu().poi;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx(this.pos.x), tz(this.pos.z));
      ctx.lineTo(tx(spbu.stopPos.x), tz(spbu.stopPos.z));
      ctx.stroke();
      ctx.restore();
    }

    // POIs: Pool (blue), Halte (amber), RM (orange), SPBU (green)
    this.world.pois.forEach((p, idx) => {
      const isNext = idx === this.nextPoiIdx;
      const color =
        p.kind === 'spbu'
          ? '#22c55e'
          : p.kind === 'rm'
          ? '#f97316'
          : p.kind === 'pool'
          ? '#38bdf8'
          : '#facc15';
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(tx(p.stopPos.x), tz(p.stopPos.z), isNext ? 5.6 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      if (isNext) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    });

    // Traffic dots
    ctx.fillStyle = this.trafficMode === 'padat' ? 'rgba(251,146,60,0.85)' : 'rgba(203,213,225,0.75)';
    for (const c of this.cars) {
      if (!c.active) continue;
      ctx.fillRect(tx(c.group.position.x) - 1.2, tz(c.group.position.z) - 1.2, 2.4, 2.4);
    }

    // Player bus arrow
    ctx.save();
    ctx.translate(tx(this.pos.x), tz(this.pos.z));
    ctx.rotate(-this.heading + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5.0);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.6, 5.0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private emitHud(): void {
    const spec = this.bus.spec;
    const mods = this.getBusMods(spec.id);
    const health = this.getBusHealth(spec.id);
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const mx = this.pos.x + fx * this.bus.midOffsetZ;
    const mz = this.pos.z + fz * this.bus.midOffsetZ;

    const closest = this.world.findClosest(this.pos.x, this.pos.z);
    const poi = this.world.pois[this.nextPoiIdx];
    const poiDist = Math.hypot(mx - poi.stopPos.x, mz - poi.stopPos.z);
    let bearing = Math.atan2(poi.stopPos.x - mx, poi.stopPos.z - mz) - this.heading;
    bearing = Math.atan2(Math.sin(bearing), Math.cos(bearing));

    const spbuInfo = this.getNearestSpbu();
    const atSpbu = spbuInfo.dist < 14;
    const atPool = this.world.pois.some((p) => p.kind === 'pool' && Math.hypot(mx - p.stopPos.x, mz - p.stopPos.z) < 14);
    const atRm = this.world.pois.some((p) => p.kind === 'rm' && Math.hypot(mx - p.stopPos.x, mz - p.stopPos.z) < 14);

    const curFuel = this.save.busFuel[spec.id] ?? spec.fuelCapacity;
    const kmh = Math.round(Math.abs(this.speed) * 3.6);
    const gearLabel =
      !this.engineOn && kmh < 1
        ? 'OFF'
        : this.speed < -0.15
        ? 'R'
        : kmh < 1 && !this.manualGear
        ? 'N'
        : `${this.manualGear ? 'M' : 'D'}${this.gearIndex}`;

    const redLightAhead = this.world.lights.some((l) => l.isRed && Math.hypot(mx - l.worldPos.x, mz - l.worldPos.z) < 28);

    const damagedParts: string[] = [];
    if (health.engine < 55) damagedParts.push('Mesin');
    if (health.brakes < 50) damagedParts.push('Rem');
    if (health.body < 55) damagedParts.push('Bodi');

    this.onHud({
      speedKmh: kmh,
      speedMs: this.speed,
      rpmRatio: this.rpmRatio,
      gearLabel,
      manualGear: this.manualGear,
      transmissionType: this.manualGear ? 'manual' : 'automatic',
      airPressure: Math.round(this.airPressure),
      airBar: Math.round((this.airPressure / 100) * 9.5 * 10) / 10,
      fuelPct: Math.round((curFuel / spec.fuelCapacity) * 100),
      fuelType: spec.fuelType,
      engineHealth: Math.round(health.engine),
      brakeHealth: Math.round(health.brakes),
      bodyHealth: Math.round(health.body),
      engineTempC: Math.round(health.tempC),
      damageAlert: damagedParts.length > 0,
      damageSummary: damagedParts.join(' · '),
      nearestRepairDist: Math.round(spbuInfo.dist),
      nearestRepairBearingRad: spbuInfo.bearing,
      nearestRepairName: spbuInfo.poi.name,
      driverEnergy: Math.round(this.save.driverEnergy),
      passengers: this.passengers,
      capacity: spec.capacity,
      money: Math.floor(this.save.money),
      xp: this.save.xp,
      level: this.save.level,
      safetyScore: Math.round(this.safetyScore),
      busId: spec.id,
      busName: spec.name,
      busType: spec.type,
      busHeight: spec.height,
      tvLevel: mods.tvLevel,
      acLevel: mods.acLevel,
      hornMode: mods.hornMode,
      missionMode: this.missionMode,
      routeTitle: this.world.route.title,
      routeSource: this.world.route.source,
      regionName: poi.region,
      poiName: poi.name,
      poiKind: poi.kind,
      poiDistance: Math.round(poiDist),
      poiBearingRad: bearing,
      timeRemaining: Math.ceil(this.stopTimeLeft),
      atStop: poiDist < 8.6 && poi.kind === 'stop',
      atPool,
      atRm,
      atSpbu,
      spbuName: spbuInfo.poi.name,
      spbuDist: Math.round(spbuInfo.dist),
      refueling: this.refueling,
      doorsOpen: this.doorsOpen,
      boardingCount: this.boardingCount,
      alightingCount: this.alightingCount,
      boardingProgress: this.stopServed ? 1 : Math.min(1, this.stopServiceTimer / 1.9),
      retarder: this.retarder,
      blinker: this.blinker,
      blinkerOn: this.blinkerPhase,
      headlights: this.headlightsActive,
      wipers: this.wipersOn,
      strobeLed: mods.strobeLed,
      hornActive: this.hornActive,
      cameraView: this.cameraView,
      cameraLabel: CAMERA_LABELS[this.cameraView],
      clockHour: this.clockHour,
      weather: this.weather,
      trafficMode: this.trafficMode,
      activeTrafficCount: TRAFFIC_COUNTS[this.trafficMode],
      timePreset: this.timePreset,
      elevationM: Math.round(this.pos.y * 4.5),
      slopePct: Math.round(this.currentSlope * 100),
      offRoad: closest.distSq > 84,
      redLightAhead,
      toastText: this.toastText,
      toastType: this.toastType,
      toastAlpha: this.toastTimer > 0 ? Math.min(1, this.toastTimer) : 0,
      gamepadConnected: this.gamepadConnected,
      gamepadName: this.gamepadName,
      sessionEarnings: Math.floor(this.sessionEarnings),
      sessionFines: Math.floor(this.sessionFines),
      sessionStops: this.sessionStops,
      totalKm: this.save.totalKm,
      totalPassengers: this.save.totalPassengers,
      totalTrips: this.save.totalTrips,
      isRegen: this.isRegen,
      steerAngle: this.steerAngle,
      steerMode: this.save.preferences.steerMode,
      engineOn: this.engineOn,
      engineStarting: this.engineStarting,
      activePoiIndex: this.nextPoiIdx,
      currentStreet: getStreetNameAtU(this.world.route, closest.sample.u),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('gamepadconnected', this.handleGamepadConnect);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnect);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.audio.dispose();
    this.bus?.dispose();
    this.clearMovingPassengers();
    this.rainPoints.geometry.dispose();
    (this.rainPoints.material as THREE.Material).dispose();
    this.puffGeo.dispose();
    this.puffs.forEach((p) => p.mat.dispose());
    this.world.dispose();
    this.tex.dispose();
    this.mirrorRT?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
