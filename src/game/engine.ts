import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BusAudioEngine } from './audio';
import { buildBusModel, type BuiltBus } from './busBuilder';
import { evaluateMissions, getRatingFareMultiplier } from './missions';
import { NavVoiceAssistant } from './navVoice';
import { fetchOsrmRiauRoute, getFallbackRoute, getGeoAtU, getStreetNameAtU, resolveRouteDef } from './osrm';
import { buildDailyPiket } from './piket';
import { createPostProcessingPipeline, type PostProcessingPipeline } from './postProcessing';
import { clearSaveData, loadSaveData, persistSaveData } from './storage';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import { TRAFFIC_VEHICLE_CATALOG, buildCatalogNpc } from './catalogAssets';
import {
  BUS_SPECS,
  CAMERA_LABELS,
  DEFAULT_AUDIO_MIXER,
  DEFAULT_HEALTH,
  MOD_PRICES,
  MUSIC_TRACKS,
  ROOM_ITEMS,
  createDefaultMod,
  formatRp,
  type AudioMixerSettings,
  type BlinkerState,
  type BusHealthState,
  type BusModState,
  type BusSpec,
  type CameraView,
  type DailyPiketInfo,
  type GameMode,
  type GpsMapData,
  type HornMode,
  type HudSnapshot,
  type LightMode,
  type MissionMode,
  type MusicTrackId,
  type NavAction,
  type RetarderLevel,
  type RoomItemId,
  type SaveData,
  type ShiftStage,
  type SteerControlMode,
  type TimePreset,
  type TrafficDensityMode,
  type WeatherType,
  type WiperMode,
} from './types';
import { buildWorld, ROAD_DECK_Y, SIDEWALK_Y, type BuiltWorld, type PoiNode } from './world';

const NPC_DOOR_LINES = [
  'Ayo naik, masih kosong!',
  'Pintu dibuka, silakan naik ya!',
  'Hati-hati tangga busnya, silakan masuk.',
];
const NPC_BOARD_LINES = [
  'Permisi Pak, ke depan ya.',
  'Bang, satu tiket ya!',
  'Assalamualaikum Pak Sopir, numpang ke halte depan.',
  'Pagi Pak, ikut sampai terminal ya.',
  'Makasih Pak sudah berhenti.',
];
const NPC_ALIGHT_LINES = [
  'Kiri Pak, makasih ya!',
  'Terima kasih Pak Sopir, hati-hati di jalan!',
  'Sampai sini aja Bang, mantap!',
  'Makasih banyak ya Pak.',
];
const NPC_HONK_LINES = [
  'Om telolet om! Mantap Bang!',
  'Klaksonnya keren banget Pak!',
  'Hoi! Hati-hati Bang!',
];
const NPC_BRAKE_LINES = [
  'Aduh Pak, pelan-pelan ngeremnya!',
  'Waduh hampir jatuh nih, hati-hati Pak!',
  'Santai aja Pak Sopir, bawa penumpang nih!',
];
const NPC_CRASH_LINES = [
  'Astaga! Aduh tabrakan!',
  'Waduh Pak, hati-hati dong!',
];
const NPC_CRUISE_LINES = [
  'Enak banget AC-nya dingin ya.',
  'Jalanan Pekanbaru lumayan ramai hari ini.',
  'Nanti turun di depan simpang ya Pak.',
];

const TRAFFIC_COUNTS: Record<TrafficDensityMode, number> = {
  sepi: 6,
  normal: 16,
  padat: 39,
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
  wheelRadius: number;
  smoothYaw: number;
  smoothPitch: number;
  latVel: number;
  stoppedTime: number;
  damageTimer: number;
  passCooldown: number;
  isNpcBus?: boolean;
  npcName?: string;
  npcPo?: string;
  npcLine?: string;
  npcAccent?: string;
  npcStopTimer?: number;
  npcStopCooldown?: number;
  npcWaitAtStop?: number;
  vehicleKind?: 'car' | 'moto' | 'truck' | 'bus';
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
  private postFx: PostProcessingPipeline | null = null;
  private lastAtmosphereFactor = 0;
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
  private activeRouteId = 'pku-sudirman';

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
  private bodyRollVel = 0;
  private bodyPitchVel = 0;
  private suspY = 0;
  private suspVelY = 0;
  private smoothAccel = 0;
  private smoothLatAccel = 0;
  private lastRoadPitch = 0;
  private lastOnBridge = false;
  private lastCornerY = [0, 0, 0, 0];
  private cornerReady = false;
  private kneelY = 0;
  private rpmRatio = 0;
  private manualGear = false;
  private gearIndex = 1; // -1 = R, 0 = N, 1..6 = M1..M6
  private autoDriveMode: 'R' | 'N' | 'D' = 'D';
  private lastGear = 1;
  private shiftTimer = 0;
  private shiftCooldown = 0;
  private airPressure = 100;
  private airBrake = false;
  private airBrakeHintCooldown = 0;
  private braking = false;
  private brakeApplied = false;
  private retarder = false;
  private retarderLevel: RetarderLevel = 0;
  private doorsOpen = false;
  private doorSlide = 0;
  private blinker: BlinkerState = 'off';
  private blinkerTimer = 0;
  private blinkerPhase = false;
  private blinkerArmed = false;
  private blinkerTurnedAccum = 0;
  private damageSmokeAccum = 0;
  private lightMode: LightMode = 'off';
  private headlightsActive = false;
  private highBeamFlash = false;
  private cabinLight = false;
  private wipersOn = false;
  private wiperMode: WiperMode = 'off';
  private wiperPhase = 0;
  private wiperPauseTimer = 0;
  private wiperLastSide = 1;
  private gasPedal = 0;
  private brakePedal = 0;
  private brakePeakPress = 0;
  private hornActive = false;
  private isRegen = false;
  private currentSlope = 0;

  // Camera
  private cameraView: CameraView = 0;
  private orbitAngle = 0.65;
  private titleOrbit = 0;
  private garageOrbit = 0.7;
  private shake = 0;
  private camYawOffset = 0;
  private camPitchOffset = 0;
  private camZoom = 1.0;
  private camLastDragAt = 0;
  private camLastTapAt = 0;
  private camPinchDist = 0;
  private camPointers = new Map<number, { x: number; y: number }>();

  // Mission / Daily Piket Shift state
  private nextPoiIdx = 1; // 0 is Pool Depo, start heading to first stop
  private shiftStage: ShiftStage = 'home';
  private shiftCloseDue = false;
  private shiftClosePrompted = false;
  private overtimeActive = false;
  private tvOn = false;
  private dailyPiket: DailyPiketInfo;
  private piketStopsDone = 0;
  private ceklokTime = '';
  private nearbyNpcName = '';
  private npcBusCount = 0;
  private passengers = 8;
  private stopTimeLeft = 195;
  private stopServed = false;
  private stopServiceTimer = 0;
  private boardingCount = 0;
  private alightingCount = 0;
  private refueling = false;
  private safetyScore = 100;
  private harshCooldown = 0;
  private hitCooldown = 0;
  private npcHonkCooldown = 0;
  private npcCruiseTimer = 18;
  private nearestCarDist = 999;
  private nearestCarSpeed = 0;
  private nearestMotoDist = 999;
  private nearestMotoSpeed = 0;
  private nearestTruckDist = 999;
  private nearestTruckSpeed = 0;
  private nearestWalkerDist = 999;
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
  private cockpitDisplayAccum = 0;
  private clutchPress = 0;
  private mirrorFrame = 0;
  private saveAccum = 0;
  private streamAccum = 0;
  private disposed = false;

  // Turn-by-turn Maps Assistant & 3D road chevron arrows
  private navVoice: NavVoiceAssistant;
  private navChevrons: THREE.Mesh[] = [];
  private navAnimPhase = 0;
  private navAction: NavAction = 'straight';
  private navInstruction = 'Lurus terus';
  private navDistanceM = 120;
  private navTargetStreet = '';
  private lastNavVoiceKey = '';
  private lastNavOffRoadAt = 0;
  private lastNavChimeAt = 0;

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
    this.activeRouteId = this.save.preferences.routeId ?? (this.missionMode === 'akap' ? 'akap-kampar' : 'pku-sudirman');
    this.dailyPiket = buildDailyPiket(this.save.shiftDay, this.save.level, this.save.lastPiketRouteId);
    this.applyTimePresetClock(this.timePreset);

    this.audio = new BusAudioEngine();
    this.audio.setMuted(this.save.preferences.muted);
    const savedAudio = this.save.preferences.audio ?? { ...DEFAULT_AUDIO_MIXER };
    this.audio.setMixer(savedAudio);
    this.audio.setTvOn(this.tvOn);
    this.navVoice = new NavVoiceAssistant();
    this.navVoice.setVolume(savedAudio.voice);
    this.navVoice.setOnSpeakingChange((speaking) => {
      this.audio.setVoiceDucking(speaking);
    });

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
      this.postFx = createPostProcessingPipeline(
        this.renderer,
        this.scene,
        this.camera,
        container.clientWidth || window.innerWidth,
        container.clientHeight || window.innerHeight,
      );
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
    this.world = buildWorld(this.scene, this.tex, getFallbackRoute(this.activeRouteId), this.isSoftwareGl);
    void this.loadLiveOsrmRoute(this.activeRouteId);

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
    this.buildNavChevrons();

    this.placeBusAtPool();
    this.spawnBus(this.save.activeBusId);
    this.updatePoiBeacons();
    this.world.updateStreaming(this.pos.x, this.pos.z);

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('gamepadconnected', this.handleGamepadConnect);
    window.addEventListener('gamepaddisconnected', this.handleGamepadDisconnect);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';
    this.renderer.domElement.addEventListener('pointerdown', this.handleCamPointerDown);
    window.addEventListener('pointermove', this.handleCamPointerMove);
    window.addEventListener('pointerup', this.handleCamPointerUp);
    window.addEventListener('pointercancel', this.handleCamPointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleCamWheel, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.handleCanvasContextMenu);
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

  private async loadLiveOsrmRoute(routeId: string): Promise<void> {
    const live = await fetchOsrmRiauRoute(routeId);
    if (this.disposed || this.activeRouteId !== live.id) return;
    if (live.source === 'osrm-live') {
      // Preserve player's normalized road progress so switching to live OSRM never teleports mid-drive
      const prevClosest = this.world.findClosest(this.pos.x, this.pos.z, this.pos.y);
      const keepProgress = this.mode === 'playing' && this.save.totalKm > 0.05;
      const savedU = prevClosest.sample.u;
      const savedLat = THREE.MathUtils.clamp(prevClosest.lateral, -6.5, 6.5);

      this.world.dispose();
      this.world = buildWorld(this.scene, this.tex, live, this.isSoftwareGl);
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
      this.world.updateStreaming(this.pos.x, this.pos.z);
      this.emitHud();
      this.toast(`Peta OSRM Riau aktif: ${live.title} (${live.realKm} km)`, 'success');
    }
  }

  public switchRoute(routeId: string): void {
    const def = resolveRouteDef(routeId);
    this.activeRouteId = def.id;
    this.missionMode = def.mode;
    this.save.preferences.missionMode = def.mode;
    this.save.preferences.routeId = def.id;
    persistSaveData(this.save);
    this.world.dispose();
    this.world = buildWorld(this.scene, this.tex, getFallbackRoute(def.id), this.isSoftwareGl);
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
    this.stopTimeLeft = def.mode === 'akap' ? 260 : 190;
    this.placeBusAtPool();
    this.updatePoiBeacons();
    this.updateLedToNextPoi();
    this.world.updateStreaming(this.pos.x, this.pos.z);
    void this.loadLiveOsrmRoute(def.id);
    this.onSaveChange({ ...this.save });
    this.emitHud();
    this.toast(`Rute ${def.title} (${def.region}) dimuat — starter mesin dulu (K)`, 'info');
  }

  public switchMissionMode(mode: MissionMode): void {
    this.switchRoute(mode === 'akap' ? 'akap-kampar' : 'pku-sudirman');
  }

  private clearTrafficNearBus(safeDistM = 48): void {
    if (!this.world || this.cars.length === 0) return;
    const L = Math.max(100, this.world.roadLength);
    const busC = this.world.findClosest(this.pos.x, this.pos.z, this.pos.y);
    let pushFwdIdx = 0;
    let pushBwdIdx = 0;
    for (const c of this.cars) {
      const fwd = ((((c.u - busC.sample.u) % 1) + 1) % 1) * L;
      const bwd = L - fwd;
      const dist = Math.min(fwd, bwd);
      if (dist < safeDistM) {
        // Stagger cleared cars along their lane so they never stack on each other
        const offsetM = c.dir > 0 ? 58 + pushFwdIdx++ * 26 : -(58 + pushBwdIdx++ * 26);
        c.u = (((busC.sample.u + offsetM / L) % 1) + 1) % 1;
        c.laneOff = c.baseLane;
        c.targetLane = c.baseLane;
        c.latVel = 0;
        c.speed = Math.min(c.speed, 4.0);
        c.stoppedTime = 0;
        c.damageTimer = 0;
        const s = this.world.sampleAt(c.u);
        c.smoothYaw = s.yaw + (c.dir < 0 ? Math.PI : 0);
        c.smoothPitch = -Math.atan(s.slope * c.dir);
      }
    }
  }

  private placeBusAtPool(): void {
    const startSample = this.world.sampleAt(0.015);
    this.pos.copy(startSample.point).addScaledVector(startSample.right, 4.0);
    this.pos.y = startSample.point.y + ROAD_DECK_Y;
    this.heading = startSample.yaw;
    this.trailerHeading = startSample.yaw;
    this.roadPitch = -Math.atan(startSample.slope);
    this.speed = 0;
    this.steerAngle = 0;
    this.resetSuspension();
    this.clearTrafficNearBus(52);
  }

  private resetSuspension(): void {
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.bodyRollVel = 0;
    this.bodyPitchVel = 0;
    this.suspY = 0;
    this.suspVelY = 0;
    this.smoothAccel = 0;
    this.smoothLatAccel = 0;
    this.lastRoadPitch = this.roadPitch;
    this.lastOnBridge = false;
    this.cornerReady = false;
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
    for (let i = 0; i < 56; i++) {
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
      // Matches exact outer radius of wheelShoulderGeo (0.31 + 0.05 = 0.36) so tires sit flush on asphalt
      wg.position.set(tx, 0.36 * scale, tz);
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

    const npcBusIndices = [3, 12, 22, 32];
    const busBodyShape = new THREE.Shape();
    busBodyShape.moveTo(-5.2, 0.44);
    busBodyShape.lineTo(5.1, 0.44);
    busBodyShape.quadraticCurveTo(5.45, 0.65, 5.42, 1.45);
    busBodyShape.lineTo(5.26, 2.95);
    busBodyShape.quadraticCurveTo(5.12, 3.22, 4.65, 3.24);
    busBodyShape.lineTo(-4.85, 3.24);
    busBodyShape.quadraticCurveTo(-5.3, 3.16, -5.32, 2.55);
    busBodyShape.lineTo(-5.32, 0.65);
    busBodyShape.closePath();
    const npcBusBodyGeo = extrudeProfileCenteredX(busBodyShape, 2.42, 0.14, 0.1, 3);
    const ledSignMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
    const riderSkinMat = new THREE.MeshStandardMaterial({ color: '#e8be9e', roughness: 0.65 });
    const helmetColors = ['#111827', '#f8fafc', '#dc2626', '#2563eb', '#f59e0b', '#16a34a'];

    let catalogIdx = 0;
    const count = 39;
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      g.rotation.order = 'YXZ';
      const npcSlot = npcBusIndices.indexOf(i);
      const isNpcBus = npcSlot >= 0;
      const colleague = isNpcBus ? this.dailyPiket.colleagues[npcSlot % this.dailyPiket.colleagues.length] : null;
      const vDef = !isNpcBus ? TRAFFIC_VEHICLE_CATALOG[catalogIdx++ % TRAFFIC_VEHICLE_CATALOG.length] : null;
      const isMoto = !isNpcBus && vDef?.category === 'moto';
      const isPickup = !isNpcBus && vDef?.kind === 'pickup';
      const isTruck = !isNpcBus && vDef?.category === 'truck' && !isPickup;
      const isSuvOrVan = !isNpcBus && !!vDef && ['suv', 'mpv', 'offroad_box', 'hatch'].includes(vDef.kind);
      const isSporty = !isNpcBus && !!vDef && ['sports', 'muscle'].includes(vDef.kind);
      const mat = isNpcBus && colleague
        ? new THREE.MeshStandardMaterial({ color: colleague.liveryHex, roughness: 0.22, metalness: 0.42 })
        : vDef
          ? new THREE.MeshStandardMaterial({
              color: vDef.color,
              roughness: isSporty || vDef.kind === 'luxury_sedan' ? 0.16 : 0.28,
              metalness: isSporty || vDef.kind === 'ev_sedan' || vDef.kind === 'truck_ev' ? 0.55 : 0.35,
            })
          : bodyMatCache[i % bodyMatCache.length];
      const accentMatV = new THREE.MeshStandardMaterial({
        color: vDef?.accent ?? '#1e293b',
        roughness: 0.4,
        metalness: 0.35,
      });
      const vLen = isNpcBus ? 10.8 : vDef ? vDef.length : 4.35;
      const wheels: THREE.Object3D[] = [];

      if (isNpcBus && colleague) {
        const body = new THREE.Mesh(npcBusBodyGeo, mat);
        body.castShadow = true;
        g.add(body);
        const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(2.58, 1.02, 8.85), glassMat);
        sideGlass.position.set(0, 2.18, -0.15);
        g.add(sideGlass);
        const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(2.22, 1.28, 0.16), glassMat);
        frontGlass.position.set(0, 2.12, 5.26);
        frontGlass.rotation.x = -0.12;
        g.add(frontGlass);
        const ledBoard = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 0.12), ledSignMat);
        ledBoard.position.set(0, 2.94, 5.25);
        g.add(ledBoard);
        const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.34, 3.2), cargoMat);
        acPod.position.set(0, 3.42, 0.4);
        g.add(acPod);
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(2.62, 0.22, 10.1),
          new THREE.MeshBasicMaterial({ color: colleague.accentHex }),
        );
        stripe.position.set(0, 1.38, -0.02);
        g.add(stripe);
        for (const sx of [-1.18, 1.18]) {
          for (const sz of [3.2, -2.9]) {
            const w = makeWheel(sx, sz, 1.38);
            g.add(w);
            wheels.push(w);
          }
        }
      } else if (isMoto && vDef) {
        // Compact 2-wheel motorcycle silhouette with stylized helmeted rider
        const wScale = vDef.kind === 'moto_adv' ? 0.94 : vDef.kind === 'moto_cruiser' ? 0.9 : 0.82;
        const wFront = makeWheel(0, 0.68, wScale);
        const wRear = makeWheel(0, -0.68, wScale);
        g.add(wFront, wRear);
        wheels.push(wFront, wRear);

        const chassisH = vDef.kind === 'moto_scooter' || vDef.kind === 'moto_vespa' ? 0.42 : 0.34;
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.42, chassisH, 1.32), mat);
        chassis.position.set(0, 0.64, 0);
        chassis.castShadow = true;
        g.add(chassis);

        if (vDef.kind === 'moto_sport' || vDef.kind === 'moto_adv' || vDef.kind === 'moto_ev') {
          const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.56), mat);
          fairing.position.set(0, 0.9, 0.48);
          fairing.rotation.x = 0.28;
          const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.08), glassMat);
          visor.position.set(0, 1.15, 0.62);
          visor.rotation.x = -0.5;
          g.add(fairing, visor);
        } else if (vDef.kind === 'moto_vespa') {
          const apron = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.2), mat);
          apron.position.set(0, 0.82, 0.52);
          g.add(apron);
        }

        const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.06), chromeMat);
        handleBar.position.set(0, 1.06, 0.44);
        g.add(handleBar);

        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.66), trimMat);
        seat.position.set(0, 0.86, -0.18);
        g.add(seat);

        // Rider torso + helmet
        const riderJacket = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 4, 8), accentMatV);
        riderJacket.position.set(0, 1.24, -0.12);
        riderJacket.rotation.x = vDef.kind === 'moto_sport' ? 0.42 : 0.1;
        const riderHead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), riderSkinMat);
        riderHead.position.set(0, 1.62, vDef.kind === 'moto_sport' ? 0.04 : -0.06);
        const helmet = new THREE.Mesh(
          new THREE.SphereGeometry(0.18, 10, 8),
          new THREE.MeshStandardMaterial({ color: helmetColors[i % helmetColors.length], roughness: 0.25, metalness: 0.3 }),
        );
        helmet.position.set(0, 1.65, vDef.kind === 'moto_sport' ? 0.05 : -0.06);
        g.add(riderJacket, riderHead, helmet);
      } else if (isPickup && vDef) {
        // Double-cab 4x4 pickup (Hilux GR / Raptor R)
        const lower = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.62, 5.15), mat);
        lower.position.set(0, 0.82, 0);
        lower.castShadow = true;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.72, 2.05), mat);
        cab.position.set(0, 1.46, 0.65);
        cab.castShadow = true;
        const cabGlass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.52, 1.8), glassMat);
        cabGlass.position.set(0, 1.48, 0.68);
        const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.18, 2.2), trimMat);
        bedFloor.position.set(0, 0.96, -1.35);
        const rollBar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.55, 0.14), trimMat);
        rollBar.position.set(0, 1.38, -0.45);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 0.09), trimMat);
        grille.position.set(0, 0.86, 2.58);
        g.add(lower, cab, cabGlass, bedFloor, rollBar, grille);
        for (const tx of [-0.94, 0.94]) {
          for (const tz of [-1.52, 1.56]) {
            const w = makeWheel(tx, tz, 1.16);
            g.add(w);
            wheels.push(w);
          }
        }
      } else if (isTruck && vDef) {
        const isEvSemi = vDef.kind === 'truck_ev';
        const isDump = vDef.kind === 'truck_dump';
        const is6x6 = vDef.kind === 'truck_6x6';
        const cab = new THREE.Mesh(truckCabGeo, mat);
        cab.castShadow = true;
        g.add(cab);
        const fairing = new THREE.Mesh(truckFairingGeo, isEvSemi ? accentMatV : mat);
        g.add(fairing);
        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.68, 0.09), glassMat);
        windshield.position.set(0, 1.72, 3.07);
        windshield.rotation.x = -0.34;
        g.add(windshield);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.42, 0.08), trimMat);
        grille.position.set(0, 0.86, 3.24);
        g.add(grille);
        if (isDump) {
          const hopper = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.35, 4.1), accentMatV);
          hopper.position.set(0, 1.48, -1.15);
          hopper.castShadow = true;
          g.add(hopper);
        } else if (is6x6) {
          const rigBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.85, 4.1), mat);
          rigBox.position.set(0, 1.78, -1.15);
          rigBox.castShadow = true;
          const rack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.6), trimMat);
          rack.position.set(0, 2.52, 2.05);
          g.add(rigBox, rack);
        } else {
          const cargo = new THREE.Mesh(truckCargoGeo, vDef.kind === 'truck_wingbox' || isEvSemi ? accentMatV : cargoMat);
          cargo.castShadow = true;
          g.add(cargo);
          const sideBand = new THREE.Mesh(
            new THREE.BoxGeometry(2.28, 0.24, 3.8),
            new THREE.MeshBasicMaterial({ color: isEvSemi ? '#38bdf8' : vDef.color }),
          );
          sideBand.position.set(0, 1.75, -1.1);
          g.add(sideBand);
        }
        for (const tx of [-0.96, 0.96]) {
          for (const tz of [-2.2, -0.58, 2.15]) {
            const w = makeWheel(tx, tz, is6x6 ? 1.18 : 1.08);
            g.add(w);
            wheels.push(w);
          }
        }
      } else if (isSuvOrVan && vDef) {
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
        if (vDef.kind === 'suv' || vDef.kind === 'offroad_box') {
          for (const rx of [-0.62, 0.62]) {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 2.4), trimMat);
            rail.position.set(rx, 1.92, -0.55);
            g.add(rail);
          }
          if (vDef.kind === 'offroad_box') {
            const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 12), tireMat);
            spare.rotation.x = Math.PI / 2;
            spare.position.set(0, 1.08, -2.42);
            g.add(spare);
          }
        } else if (vDef.kind === 'hatch') {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.1, 0.34), accentMatV);
          wing.position.set(0, 1.96, -2.18);
          g.add(wing);
        }
        const suvScale = vDef.kind === 'suv' ? 1.08 : 1.0;
        for (const tx of [-0.92, 0.92]) {
          for (const tz of [-1.42, 1.44]) {
            const w = makeWheel(tx, tz, suvScale);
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
        const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 1.5), isSporty ? accentMatV : mat);
        roofCap.position.set(0, 1.55, -0.22);
        g.add(roofCap);
        const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.16), trimMat);
        splitter.position.set(0, 0.38, 2.16);
        g.add(splitter);
        const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 0.09), trimMat);
        grille.position.set(0, 0.62, 2.19);
        g.add(grille);
        if (vDef?.kind === 'sports') {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 0.34), accentMatV);
          wing.position.set(0, 1.24, -2.02);
          g.add(wing);
        } else if (vDef?.kind === 'muscle') {
          const stripeH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 3.85), accentMatV);
          stripeH.position.set(0, 1.04, 0.15);
          g.add(stripeH);
        } else if (vDef?.kind === 'ev_sedan') {
          const drlBar = new THREE.Mesh(
            new THREE.BoxGeometry(1.42, 0.045, 0.08),
            new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
          );
          drlBar.position.set(0, 0.82, 2.18);
          g.add(drlBar);
        }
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

      const hlGeo = new THREE.BoxGeometry(isMoto ? 0.24 : 0.42, isMoto ? 0.1 : 0.11, 0.08);
      const brGeo = new THREE.BoxGeometry(isMoto ? 0.22 : 0.46, 0.1, 0.08);
      const headlights: THREE.Mesh[] = [];
      const brakes: THREE.Mesh[] = [];
      const fz = isNpcBus ? 5.38 : isMoto ? 0.82 : isPickup ? 2.6 : isTruck ? 3.25 : isSuvOrVan ? 2.41 : 2.19;
      const bz = isNpcBus ? -5.36 : isMoto ? -0.82 : isPickup ? -2.58 : isTruck ? -3.3 : isSuvOrVan ? -2.41 : -2.18;
      const hlY = isNpcBus ? 0.92 : isMoto ? 0.92 : isPickup ? 0.98 : isTruck ? 0.86 : isSuvOrVan ? 0.86 : 0.78;
      const brY = isNpcBus ? 1.05 : isMoto ? 0.82 : isPickup ? 1.04 : isTruck ? 0.88 : isSuvOrVan ? 1.02 : 0.86;
      for (const sx of isNpcBus ? [-0.92, 0.92] : isMoto ? [0] : [-0.66, 0.66]) {
        const hl = new THREE.Mesh(hlGeo, new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
        hl.position.set(sx, hlY, fz);
        g.add(hl);
        headlights.push(hl);
        const br = new THREE.Mesh(brGeo, new THREE.MeshBasicMaterial({ color: '#450a0a' }));
        br.position.set(sx, brY, bz);
        g.add(br);
        brakes.push(br);
      }
      if (!isTruck && !isMoto) {
        const tailBar = new THREE.Mesh(
          new THREE.BoxGeometry(isNpcBus ? 1.72 : 1.06, 0.05, 0.06),
          new THREE.MeshBasicMaterial({ color: '#7f1d1d' }),
        );
        tailBar.position.set(0, brY, bz);
        g.add(tailBar);
        brakes.push(tailBar);
      }

      const blinkerL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: '#451a03' }));
      blinkerL.position.set(isNpcBus ? 1.12 : isMoto ? 0.24 : 0.86, hlY, fz);
      const blinkerR = blinkerL.clone();
      blinkerR.material = new THREE.MeshBasicMaterial({ color: '#451a03' });
      blinkerR.position.set(isNpcBus ? -1.12 : isMoto ? -0.24 : -0.86, hlY, fz);
      g.add(blinkerL, blinkerR);

      const shadowQuad = new THREE.Mesh(
        new THREE.PlaneGeometry(isNpcBus ? 3.55 : isMoto ? 1.25 : isTruck ? 3.2 : 2.8, vLen * 1.15),
        new THREE.MeshBasicMaterial({
          map: this.tex.contactShadow,
          transparent: true,
          opacity: 0.56,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      );
      shadowQuad.rotation.x = -Math.PI / 2;
      shadowQuad.position.set(0, 0.02, isTruck ? -0.1 : 0);
      g.add(shadowQuad);

      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const baseLane = isMoto ? dir * 5.05 : dir * 3.85;
      const initU = ((i + 0.35) / count) % 1;
      const initS = this.world.sampleAt(initU);
      const wheelRadius = isNpcBus ? 0.5 : 0.36 * (isMoto ? 0.84 : isPickup ? 1.16 : isTruck ? 1.08 : isSuvOrVan ? 1.0 : 0.96);
      const speedMult = vDef?.speedMult ?? 1.0;
      this.scene.add(g);
      this.cars.push({
        group: g,
        dir,
        u: initU,
        baseLane,
        laneOff: baseLane,
        targetLane: baseLane,
        speed: isNpcBus ? 7.8 : (isTruck ? 6.8 : 8.5) * speedMult,
        maxSpeed: isNpcBus ? 8.6 + (i % 2) * 0.7 : ((isTruck ? 7.8 : 9.6) + (i % 3) * 0.8) * speedMult,
        length: vLen,
        active: true,
        headlights,
        brakes,
        blinkerL,
        blinkerR,
        wheels,
        wheelRadius,
        smoothYaw: initS.yaw + (dir < 0 ? Math.PI : 0),
        smoothPitch: -Math.atan(initS.slope * dir),
        latVel: 0,
        stoppedTime: 0,
        damageTimer: 0,
        passCooldown: 0,
        isNpcBus,
        npcName: colleague?.driverName,
        npcPo: colleague?.poName,
        npcLine: colleague?.lineCode,
        npcAccent: colleague?.accentHex,
        npcStopTimer: 0,
        npcStopCooldown: isNpcBus ? 6 + npcSlot * 4 : 0,
        npcWaitAtStop: 0,
        vehicleKind: isNpcBus ? 'bus' : isMoto ? 'moto' : isTruck ? 'truck' : 'car',
      });
    }
    this.applyTrafficDensity();
  }

  private applyTrafficDensity(): void {
    const target = TRAFFIC_COUNTS[this.trafficMode];
    const step = this.cars.length / Math.max(1, target);
    const activeSet = new Set<number>();
    for (let k = 0; k < target; k++) {
      activeSet.add(Math.floor(k * step) % this.cars.length);
    }
    // Always keep colleague NPC PO Riau buses active on the map (at least 2 on 'sepi', all 4 otherwise!)
    let npcKept = 0;
    const npcTarget = this.trafficMode === 'sepi' ? 2 : 4;
    this.cars.forEach((c, idx) => {
      if (c.isNpcBus && npcKept < npcTarget) {
        activeSet.add(idx);
        npcKept++;
      }
    });
    this.npcBusCount = npcKept;
    this.cars.forEach((c, idx) => {
      const wasActive = c.active;
      c.active = activeSet.has(idx);
      c.group.visible = c.active;
      if (!c.active || !wasActive) {
        c.laneOff = c.baseLane;
        c.targetLane = c.baseLane;
        c.latVel = 0;
        c.stoppedTime = 0;
        c.passCooldown = 1.5;
        const s = this.world.sampleAt(c.u);
        c.smoothYaw = s.yaw + (c.dir < 0 ? Math.PI : 0);
        c.smoothPitch = -Math.atan(s.slope * c.dir);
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
    for (let i = 0; i < 32; i++) {
      const npc = buildCatalogNpc(i, 0, 0);
      this.scene.add(npc.group);
      this.walkers.push({
        group: npc.group,
        legL: npc.legL,
        legR: npc.legR,
        armL: new THREE.Group(),
        armR: new THREE.Group(),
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
  public getDailyPiket(): DailyPiketInfo {
    return this.dailyPiket;
  }

  private ensureFullFuelForActiveBus(): void {
    const spec = this.bus?.spec ?? BUS_SPECS.find((b) => b.id === this.save.activeBusId);
    if (!spec) return;
    this.save.busFuel[spec.id] = spec.fuelCapacity;
  }

  /** Berangkat dari rumah menuju Kantor Pool untuk Ceklok In */
  public startCommuteToPool(): void {
    this.audio.unlock();
    this.navVoice.unlock();
    this.dailyPiket = buildDailyPiket(this.save.shiftDay, this.save.level, this.save.lastPiketRouteId);
    if (this.activeRouteId !== this.dailyPiket.routeId) {
      this.switchRoute(this.dailyPiket.routeId);
    }
    this.shiftStage = 'commute';
    this.piketStopsDone = 0;
    this.ceklokTime = '';
    this.clockHour = this.dailyPiket.shiftStartHour;
    this.mode = 'playing';
    this.onModeChange?.('playing');
    this.previewBusId = null;
    this.spawnBus(this.save.activeBusId);
    this.ensureFullFuelForActiveBus();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    // Start slightly before the Kantor Pool depot (commuting from home area!)
    const commuteSample = this.world.sampleAt(0.955);
    this.pos.copy(commuteSample.point).addScaledVector(commuteSample.right, 4.0);
    this.pos.y = commuteSample.point.y + ROAD_DECK_Y;
    this.heading = commuteSample.yaw;
    this.trailerHeading = commuteSample.yaw;
    this.roadPitch = -Math.atan(commuteSample.slope);
    this.speed = 0;
    this.steerAngle = 0;
    this.resetSuspension();
    this.nextPoiIdx = 0; // Target = Pool Depo (Ceklok In!)
    this.updatePoiBeacons();
    this.updateLedToNextPoi();
    this.clearTrafficNearBus(52);
    this.engineOn = false;
    this.engineStarting = false;
    this.starterTimer = 0;
    this.toast(`Hari ${this.dailyPiket.day}: BBM Full 100% · Menuju Kantor Pool untuk Ceklok In!`, 'info');
    this.navVoice.speak(`Selamat pagi. BBM sudah terisi penuh. Menuju kantor pool untuk ceklok masuk dan mengambil tugas rute hari ini.`);
    this.emitHud();
  }

  /** Punch in at Kantor Pool clock to officially receive today's assigned route */
  public ceklokInToday(): void {
    this.audio.playFareChime();
    const h = Math.floor(((this.clockHour % 24) + 24) % 24);
    const m = Math.floor((this.clockHour - Math.floor(this.clockHour)) * 60);
    this.ceklokTime = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    this.shiftStage = 'duty';
    this.piketStopsDone = 0;
    this.stopServed = false;
    this.stopServiceTimer = 0;
    this.ensureFullFuelForActiveBus();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.nextPoiIdx = Math.min(1, this.world.pois.length - 1);
    this.updatePoiBeacons();
    this.updateLedToNextPoi();
    this.toast(
      `Ceklok In ${this.ceklokTime} · BBM Full 100% · Tugas: ${this.dailyPiket.routeTitle}`,
      'success',
    );
    this.navVoice.speak(`Absen masuk tercatat pukul ${this.ceklokTime}. BBM sudah dipastikan penuh. Tugas hari ini rute ${this.dailyPiket.routeTitle}. Selamat bertugas.`);
    this.emitHud();
  }

  /** Punch out, collect daily shift salary + safety bonus, and advance to next workday */
  public completeShiftAndNextDay(): { salary: number; safetyBonus: number; total: number } {
    const salary = this.dailyPiket.baseSalaryRp;
    const safetyBonus = Math.round((this.safetyScore / 100) * 65000);
    const total = salary + safetyBonus;
    this.save.money += total;
    this.save.xp += 120;
    this.save.totalShiftsDone += 1;
    this.save.lastPiketRouteId = this.dailyPiket.routeId;
    this.save.shiftDay += 1;
    this.save.driverStress = Math.max(0, this.save.driverStress - 18);
    this.save.dailyStopsServed = 0;
    this.save.dailyPaxServed = 0;
    this.save.dailyEarnings = 0;
    this.save.claimedDailyIds = [];
    this.save.lastMissionDay = this.save.shiftDay;
    this.recalcLevel();
    this.dailyPiket = buildDailyPiket(this.save.shiftDay, this.save.level, this.save.lastPiketRouteId);
    this.shiftStage = 'home';
    this.piketStopsDone = 0;
    this.ceklokTime = '';
    this.shiftCloseDue = false;
    this.shiftClosePrompted = false;
    this.overtimeActive = false;
    this.clockHour = this.dailyPiket.shiftStartHour;
    this.ensureFullFuelForActiveBus();
    this.audio.playRestChime();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.toast(`Shift selesai! Gaji + Bonus (+${formatRp(total)}) · BBM diisi Full untuk besok`, 'success');
    this.setMode('title');
    this.emitHud();
    return { salary, safetyBonus, total };
  }

  public acceptOvertime(): void {
    this.shiftCloseDue = false;
    this.overtimeActive = true;
    this.toast('Mode Lembur aktif — lanjutkan perjalanan Anda', 'info');
    this.emitHud();
  }

  public dismissShiftClose(): void {
    this.shiftCloseDue = false;
    this.emitHud();
  }

  public setAudioMixer(patch: Partial<AudioMixerSettings>): void {
    this.audio.unlock();
    const cur = this.save.preferences.audio ?? { ...DEFAULT_AUDIO_MIXER };
    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const next: AudioMixerSettings = {
      master: patch.master !== undefined ? clamp01(patch.master) : cur.master,
      bus: patch.bus !== undefined ? clamp01(patch.bus) : cur.bus,
      music: patch.music !== undefined ? clamp01(patch.music) : cur.music,
      voice: patch.voice !== undefined ? clamp01(patch.voice) : cur.voice,
      tv: patch.tv !== undefined ? clamp01(patch.tv) : cur.tv,
      ambience: patch.ambience !== undefined ? clamp01(patch.ambience) : cur.ambience,
      npc: patch.npc !== undefined ? clamp01(patch.npc) : cur.npc,
      musicOn: patch.musicOn !== undefined ? patch.musicOn : cur.musicOn,
      musicTrack: patch.musicTrack !== undefined ? patch.musicTrack : cur.musicTrack,
    };
    this.save.preferences.audio = next;
    this.audio.setMixer(next);
    this.navVoice.setVolume(next.voice);
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
  }

  public setMusicTrack(track: MusicTrackId): void {
    this.audio.playSwitchClick(true);
    this.setAudioMixer({ musicTrack: track, musicOn: true });
  }

  public setExternalMusicActive(active: boolean): void {
    this.audio.setExternalMusicActive(active);
  }

  private speakRandomNpc(lines: string[], pitchMin = 0.88, pitchMax = 1.26): void {
    if (this.save.preferences.muted) return;
    const npcVol = this.save.preferences.audio?.npc ?? DEFAULT_AUDIO_MIXER.npc;
    if (npcVol <= 0.04 || lines.length === 0) return;
    const line = lines[Math.floor(Math.random() * lines.length)];
    const pitch = pitchMin + Math.random() * (pitchMax - pitchMin);
    this.navVoice.speakNpc(line, npcVol, pitch, 1.04);
  }

  public toggleMusic(): void {
    const cur = this.save.preferences.audio?.musicOn ?? false;
    this.audio.playSwitchClick(!cur);
    this.setAudioMixer({ musicOn: !cur });
    this.toast(`Musik / Soundtrack ${!cur ? 'ON' : 'OFF'}`, 'info');
  }

  public toggleCabinTv(): void {
    this.audio.unlock();
    this.tvOn = !this.tvOn;
    this.audio.setTvOn(this.tvOn);
    this.audio.playSwitchClick(this.tvOn);
    const hasTv = this.getBusMods(this.bus.spec.id).tvLevel > 0;
    this.toast(
      this.tvOn
        ? hasTv
          ? 'TV Kabin ON — audio hiburan menyala'
          : 'Audio TV Kabin ON (upgrade TV di Garasi untuk layar ganda)'
        : 'TV Kabin OFF',
      'info',
    );
    this.emitHud();
  }

  public claimMission(missionId: string): { ok: boolean; message: string } {
    const health = this.getBusHealth(this.bus.spec.id);
    const list = evaluateMissions(this.save, {
      safetyScore: this.safetyScore,
      bodyHealth: health.body,
      routeTitle: this.world.route.title,
    });
    const m = list.find((item) => item.id === missionId);
    if (!m) return { ok: false, message: 'Misi tidak ditemukan' };
    if (m.claimed) return { ok: false, message: 'Hadiah sudah diklaim' };
    if (!m.completed) return { ok: false, message: 'Target misi belum tercapai' };

    if (m.kind === 'daily') {
      if (this.save.lastMissionDay !== this.save.shiftDay) {
        this.save.claimedDailyIds = [];
        this.save.lastMissionDay = this.save.shiftDay;
      }
      this.save.claimedDailyIds = Array.from(new Set([...this.save.claimedDailyIds, m.id]));
    } else {
      this.save.claimedStoryIds = Array.from(new Set([...this.save.claimedStoryIds, m.id]));
    }

    this.save.money += m.rewardRp;
    this.save.xp += m.rewardXp;
    this.save.poRating = Math.min(5, Math.round((this.save.poRating + m.rewardRating) * 100) / 100);
    this.recalcLevel();
    this.audio.playFareChime();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.toast(`Misi selesai: ${m.title} (+${formatRp(m.rewardRp)})`, 'success');
    this.emitHud();
    return { ok: true, message: `Hadiah +${formatRp(m.rewardRp)} & +${m.rewardRating.toFixed(2)}★ diterima!` };
  }

  public startPlaying(mission?: MissionMode, routeId?: string): void {
    this.audio.unlock();
    const fromTitle = this.mode === 'title';
    if (routeId && routeId !== this.activeRouteId) {
      this.switchRoute(routeId);
    } else if (mission && mission !== this.missionMode) {
      this.switchMissionMode(mission);
    }
    this.mode = 'playing';
    this.previewBusId = null;
    this.spawnBus(this.save.activeBusId);
    this.clearTrafficNearBus(52);
    this.audio.unlock();
    this.navVoice.unlock();
    if (fromTitle) {
      this.engineOn = false;
      this.engineStarting = false;
      this.starterTimer = 0;
      if (this.shiftStage === 'home') {
        this.shiftStage = 'duty';
        this.piketStopsDone = 0;
        this.ensureFullFuelForActiveBus();
        persistSaveData(this.save);
        this.onSaveChange({ ...this.save });
      }
      this.toast(`Rute: ${this.world.route.title} · BBM Full 100% — ketuk Starter!`, 'info');
      this.lastNavVoiceKey = '';
      this.navVoice.speak(`Rute ${this.world.route.title}. BBM penuh. Nyalakan mesin untuk memulai perjalanan.`);
    } else if (!this.engineOn) {
      this.toast('Mesin mati — ketuk Starter untuk mulai berjalan', 'info');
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

  private get isUnlimitedMoney(): boolean {
    return this.save.cheatUnlimitedMoney === true;
  }

  private chargeMoney(amount: number): void {
    if (this.isUnlimitedMoney || amount <= 0) return;
    this.save.money -= amount;
  }

  public toggleUnlimitedMoneyCheat(): boolean {
    const next = !this.isUnlimitedMoney;
    this.save.cheatUnlimitedMoney = next;
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
    if (next) {
      this.audio.playFareChime();
      this.toast('CHEAT AKTIF (7797): Uang Unlimited (Rp ∞)! Tekan 7797 lagi untuk matikan', 'success');
    } else {
      this.audio.playDoorChime(false);
      this.toast(`CHEAT NONAKTIF (7797): Saldo kembali ${formatRp(this.save.money)}`, 'info');
    }
    return next;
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
    if (!this.isUnlimitedMoney && this.save.money < spec.price) {
      this.audio.playFineAlert();
      return { ok: false, message: `Kurang ${formatRp(spec.price - this.save.money)}` };
    }
    this.chargeMoney(spec.price);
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
    if (!this.isUnlimitedMoney && cost > 0 && this.save.money < cost) {
      this.audio.playFineAlert();
      return { ok: false, message: `Saldo kurang ${formatRp(cost - this.save.money)}` };
    }
    const cur = this.getBusMods(busId);
    const next: BusModState = { ...cur, ...patch };
    this.chargeMoney(cost);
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
    this.stopTimeLeft = this.missionMode === 'akap' ? 260 : 190;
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
    if (!this.isUnlimitedMoney && this.save.money < cost) {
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
    this.chargeMoney(cost);
    this.save.busFuel[spec.id] = spec.fuelCapacity;
    this.speed = 0;
    this.advanceActivePoiIfAt('spbu');
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.audio.playFareChime();
    this.emitHud();
    this.toast(this.isUnlimitedMoney ? 'BBM / Daya 100% (Gratis · Rp ∞)' : `BBM / Daya 100% (−${formatRp(cost)})`, 'success');
  }

  public repairActiveBus(): void {
    const h = this.getBusHealth(this.bus.spec.id);
    const damageTotal = Math.max(0, 300 - (h.engine + h.brakes + h.body));
    if (damageTotal < 2) {
      this.toast('Armada dalam kondisi prima!', 'info');
      return;
    }
    const cost = Math.ceil(damageTotal * 3500);
    if (!this.isUnlimitedMoney && this.save.money < cost) {
      this.toast(`Butuh ${formatRp(cost)} untuk servis`, 'warning');
      return;
    }
    this.chargeMoney(cost);
    this.save.busHealth[this.bus.spec.id] = { engine: 100, brakes: 100, body: 100, tempC: 83 };
    this.airPressure = 100;
    this.speed = 0;
    this.advanceActivePoiIfAt('spbu');
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.audio.playRepairSound();
    this.unlockAchievement('spbu_service');
    this.emitHud();
    this.toast(this.isUnlimitedMoney ? 'Servis bengkel selesai (Gratis · Rp ∞)' : `Servis bengkel selesai (−${formatRp(cost)})`, 'success');
  }

  public restAndSleep(isRm = false): void {
    this.audio.playRestChime();
    this.speed = 0;
    const hasAc = this.save.roomItems.includes('ac_room');
    const hasBed = this.save.roomItems.includes('springbed');
    this.save.driverEnergy = 100;
    const relief = isRm ? 52 : hasAc ? 100 : 78;
    this.save.driverStress = Math.max(0, this.save.driverStress - relief);
    this.clockHour = (this.clockHour + (isRm ? 0.75 : hasBed ? 3.5 : 4.5)) % 24;
    if (isRm) {
      this.unlockAchievement('rm_break');
      const bonus = 85000 + this.getBusMods(this.bus.spec.id).acLevel * 25000;
      this.save.money += bonus;
      this.sessionEarnings += bonus;
      this.advanceActivePoiIfAt('rm');
      this.toast(`Istirahat di Rumah Makan · Energi 100%, Stres −${relief}% (+${formatRp(bonus)})`, 'success');
    } else {
      this.unlockAchievement('spbu_service');
      this.engineOn = false;
      this.engineStarting = false;
      this.starterTimer = 0;
      this.advanceActivePoiIfAt('spbu');
      this.toast(`Istirahat tidur selesai · Energi 100%, Stres turun! Ketuk Starter untuk lanjut`, 'success');
    }
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
  }

  public buyRoomItem(id: RoomItemId): { ok: boolean; message: string } {
    const def = ROOM_ITEMS.find((r) => r.id === id);
    if (!def) return { ok: false, message: 'Item tidak ditemukan' };
    if (this.save.roomItems.includes(id)) return { ok: false, message: 'Sudah dimiliki' };
    if (!this.isUnlimitedMoney && this.save.money < def.cost) return { ok: false, message: `Saldo kurang (${formatRp(def.cost)})` };
    this.chargeMoney(def.cost);
    this.save.roomItems = [...this.save.roomItems, id];
    this.save.driverStress = Math.max(0, this.save.driverStress - 10);
    this.audio.playFareChime();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
    this.toast(`Membeli ${def.name} untuk Kamar Sopir!`, 'success');
    return { ok: true, message: `${def.name} terpasang di kamar!` };
  }

  public useRoomActivity(action: 'coffee' | 'sleep' | 'tv'): { ok: boolean; message: string } {
    const owned = this.save.roomItems;
    if (action === 'coffee') {
      const free = owned.includes('coffee_bar');
      const cost = free ? 0 : 12000;
      if (!this.isUnlimitedMoney && !free && this.save.money < cost) return { ok: false, message: 'Saldo kurang untuk beli kopi' };
      this.chargeMoney(cost);
      const stressCut = free ? 35 : 22;
      this.save.driverStress = Math.max(0, this.save.driverStress - stressCut);
      this.save.driverEnergy = Math.min(100, this.save.driverEnergy + (free ? 24 : 16));
      this.audio.playRestChime();
      persistSaveData(this.save);
      this.onSaveChange({ ...this.save });
      this.emitHud();
      const msg = free ? `Ngopi O Riau gratis! Stres −${stressCut}%, Energi +24%` : `Ngopi santai (−${formatRp(cost)}). Stres −${stressCut}%`;
      this.toast(msg, 'success');
      return { ok: true, message: msg };
    }
    if (action === 'tv') {
      if (!owned.includes('smart_tv')) return { ok: false, message: 'Beli TV Smart dulu untuk santai hiburan' };
      this.save.driverStress = Math.max(0, this.save.driverStress - 45);
      this.save.driverEnergy = Math.min(100, this.save.driverEnergy + 12);
      this.clockHour = (this.clockHour + 0.5) % 24;
      this.audio.playRestChime();
      persistSaveData(this.save);
      this.onSaveChange({ ...this.save });
      this.emitHud();
      const msg = 'Santai nonton TV & lagu Melayu! Stres −45%';
      this.toast(msg, 'success');
      return { ok: true, message: msg };
    }
    const hasAc = owned.includes('ac_room');
    const hasBed = owned.includes('springbed');
    this.speed = 0;
    this.save.driverEnergy = 100;
    this.save.driverStress = Math.max(0, this.save.driverStress - (hasAc ? 100 : 75));
    this.clockHour = (this.clockHour + (hasBed ? 3.5 : 4.5)) % 24;
    this.audio.playRestChime();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
    const msg = hasAc ? 'Tidur nyenyak ber-AC! Energi 100% · Stres 0%' : 'Istirahat selesai! Energi 100% · Stres berkurang drastis';
    this.toast(msg, 'success');
    return { ok: true, message: msg };
  }

  public rewardMiniGame(bonusRp: number, bonusXp: number, stressRelief: number, label: string): void {
    this.save.money += Math.max(0, bonusRp);
    this.save.xp += Math.max(0, bonusXp);
    this.sessionEarnings += Math.max(0, bonusRp);
    this.save.driverStress = Math.max(0, this.save.driverStress - Math.max(0, stressRelief));
    this.recalcLevel();
    this.audio.playFareChime();
    persistSaveData(this.save);
    this.onSaveChange({ ...this.save });
    this.emitHud();
    this.toast(`${label} (+${formatRp(bonusRp)}, Stres −${stressRelief}%)`, 'success');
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
    this.stopTimeLeft = this.missionMode === 'akap' ? 260 : 190;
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
    const closest = this.world.findClosest(this.pos.x, this.pos.z, this.pos.y);
    const playerU = closest.sample.u;
    const playerGeo = getGeoAtU(this.world.route, playerU);
    const currentStreet = getStreetNameAtU(this.world.route, playerU);
    const points: { x: number; z: number }[] = [];
    for (let i = 0; i < this.world.sampleCount; i += 4) {
      const p = this.world.samples[i].point;
      points.push({ x: p.x, z: p.z });
    }
    return {
      routeId: this.world.route.id,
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
      this.chargeMoney(50000);
      this.save.totalFines += 50000;
      this.sessionFines += 50000;
      this.safetyScore = Math.max(0, this.safetyScore - 8);
      this.save.poRating = Math.max(1, Math.round((this.save.poRating - 0.05) * 100) / 100);
      this.audio.playFineAlert();
      this.toast(`Pintu dibuka saat jalan! Denda ${formatRp(50000)}`, 'danger');
      return;
    }
    this.doorsOpen = !this.doorsOpen;
    this.stopServiceTimer = 0;
    this.audio.playDoorChime(this.doorsOpen);
    if (this.doorsOpen) {
      const poi = this.world.pois[this.nextPoiIdx];
      if (poi && Math.hypot(this.pos.x - poi.stopPos.x, this.pos.z - poi.stopPos.z) < 16) {
        this.speakRandomNpc(NPC_DOOR_LINES, 0.92, 1.15);
      }
    } else {
      this.stopServed = false;
      this.boardingCount = 0;
      this.alightingCount = 0;
    }
  }

  public setRetarderLevel(lvl: RetarderLevel): void {
    this.audio.unlock();
    const wasOn = this.retarderLevel > 0;
    this.retarderLevel = lvl;
    this.retarder = lvl > 0;
    if (wasOn !== this.retarder) {
      this.audio.playServiceAirBrake(this.retarder);
    } else {
      this.audio.playSwitchClick(lvl > 0);
    }
    this.toast(
      lvl === 0
        ? 'Rem Angin OFF — melaju bebas'
        : `Rem Angin ON (Tahap ${lvl}/3) — laju ditahan halus`,
      lvl > 0 ? 'info' : 'success',
    );
    this.emitHud();
  }

  public toggleRetarder(): void {
    this.audio.unlock();
    const next: RetarderLevel = this.retarderLevel > 0 ? 0 : 2;
    this.setRetarderLevel(next);
  }

  public cycleCamera(): void {
    this.audio.unlock();
    this.cameraView = ((this.cameraView + 1) % 5) as CameraView;
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.camZoom = 1.0;
    this.toast(CAMERA_LABELS[this.cameraView], 'info');
  }

  public resetCameraView(): void {
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.camZoom = 1.0;
    this.toast('Sudut kamera direset', 'info');
  }

  private handleCanvasContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleCamPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    this.camPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.camLastDragAt = performance.now();
    if (this.camPointers.size === 1) {
      this.renderer.domElement.style.cursor = 'grabbing';
      const now = performance.now();
      if (now - this.camLastTapAt < 300) {
        this.camYawOffset = 0;
        this.camPitchOffset = 0;
        this.camZoom = 1.0;
      }
      this.camLastTapAt = now;
    } else if (this.camPointers.size === 2) {
      const pts = Array.from(this.camPointers.values());
      this.camPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  private handleCamPointerMove = (e: PointerEvent): void => {
    const prev = this.camPointers.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;
    this.camLastDragAt = performance.now();

    if (this.camPointers.size >= 2) {
      const pts = Array.from(this.camPointers.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (this.camPinchDist > 12 && dist > 12) {
        const factor = this.camPinchDist / dist;
        this.camZoom = THREE.MathUtils.clamp(this.camZoom * factor, 0.62, 1.9);
      }
      this.camPinchDist = dist;
      return;
    }

    if (this.mode === 'garage') {
      this.garageOrbit -= dx * 0.0075;
      this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.005, -0.25, 0.68);
    } else if (this.mode === 'title') {
      this.titleOrbit -= dx * 0.0065;
      this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.0045, -0.22, 0.55);
    } else if (this.cameraView === 3) {
      this.orbitAngle -= dx * 0.0075;
      this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.005, -0.28, 0.85);
    } else if (this.cameraView === 1 || this.cameraView === 4) {
      // Cockpit / Full Cabin Interior: look freely at pedals, tablet, levers, mirrors & passenger deck!
      this.camYawOffset = THREE.MathUtils.clamp(this.camYawOffset - dx * 0.006, -2.6, 2.6);
      this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset - dy * 0.005, -0.88, 0.58);
    } else {
      // Chase & Door: free 360-degree orbit around the bus!
      this.camYawOffset -= dx * 0.0072;
      this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.0052, -0.22, 0.88);
    }
  };

  private handleCamPointerUp = (e: PointerEvent): void => {
    this.camPointers.delete(e.pointerId);
    if (this.camPointers.size < 2) this.camPinchDist = 0;
    if (this.camPointers.size === 0) {
      this.renderer.domElement.style.cursor = 'grab';
    }
  };

  private handleCamWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.camLastDragAt = performance.now();
    this.camZoom = THREE.MathUtils.clamp(this.camZoom + Math.sign(e.deltaY) * 0.08, 0.62, 1.9);
  };

  public setBlinker(state: BlinkerState): void {
    this.audio.unlock();
    this.blinker = this.blinker === state ? 'off' : state;
    this.blinkerTimer = 0;
    this.blinkerArmed = false;
    this.blinkerTurnedAccum = 0;
    this.blinkerPhase = this.blinker !== 'off';
    if (this.blinker !== 'off') this.audio.playBlinkerClick(true);
  }

  public setLightMode(mode: LightMode): void {
    this.audio.unlock();
    this.lightMode = mode;
    this.save.preferences.autoHeadlights = false;
    this.audio.playSwitchClick(mode !== 'off');
    const labels: Record<LightMode, string> = {
      off: 'Lampu Utama: MATI',
      parking: 'Lampu Senja / Kota',
      low: 'Lampu Dekat (Low Beam)',
      high: 'Lampu Jauh (High Beam)',
    };
    this.toast(labels[mode], 'info');
    this.emitHud();
  }

  public toggleHeadlights(): void {
    const order: LightMode[] = ['off', 'parking', 'low', 'high'];
    const curIdx = order.indexOf(this.lightMode);
    this.setLightMode(order[(curIdx + 1) % order.length]);
  }

  public setHighBeamFlash(active: boolean): void {
    if (active) this.audio.unlock();
    this.highBeamFlash = active;
  }

  public toggleCabinLight(): void {
    this.audio.unlock();
    this.cabinLight = !this.cabinLight;
    this.audio.playSwitchClick(this.cabinLight);
    this.toast(`Lampu Kabin ${this.cabinLight ? 'Menyala' : 'Mati'}`, 'info');
    this.emitHud();
  }

  public setWiperMode(mode: WiperMode): void {
    this.audio.unlock();
    this.wiperMode = mode;
    this.wipersOn = mode !== 'off';
    this.wiperPauseTimer = 0;
    this.audio.playSwitchClick(this.wipersOn);
    const labels: Record<WiperMode, string> = {
      off: 'Wiper: MATI',
      int: 'Wiper: Pelan (INT)',
      low: 'Wiper: Sedang (LOW)',
      high: 'Wiper: Cepat (HIGH)',
    };
    this.toast(labels[mode], 'info');
    this.emitHud();
  }

  public toggleWipers(): void {
    const order: WiperMode[] = ['off', 'int', 'low', 'high'];
    const curIdx = order.indexOf(this.wiperMode);
    this.setWiperMode(order[(curIdx + 1) % order.length]);
  }

  public setHorn(active: boolean): void {
    this.audio.unlock();
    const justPressed = active && !this.hornActive;
    this.hornActive = active;
    if (justPressed && this.mode === 'playing' && this.npcHonkCooldown <= 0) {
      if (this.nearestWalkerDist < 28 || this.nearestCarDist < 16) {
        this.npcHonkCooldown = 6.5;
        const isTelolet = this.getBusMods(this.bus.spec.id).hornMode === 'telolet';
        this.audio.playNpcReaction(isTelolet ? 'honk_cheer' : 'board');
        this.speakRandomNpc(
          isTelolet ? NPC_HONK_LINES.slice(0, 2) : NPC_HONK_LINES,
          isTelolet ? 1.05 : 0.88,
          isTelolet ? 1.32 : 1.15,
        );
      }
    }
  }

  public toggleManualGear(): void {
    this.audio.unlock();
    this.manualGear = !this.manualGear;
    this.save.preferences.manualGearOverride[this.bus.spec.id] = this.manualGear;
    if (this.manualGear) {
      if (this.speed < -0.2) this.gearIndex = -1;
      else if (Math.abs(this.speed) < 0.25 && this.autoDriveMode === 'N') this.gearIndex = 0;
      else this.gearIndex = Math.max(1, Math.min(6, 1 + Math.floor((Math.abs(this.speed) * 3.6) / 14)));
    } else {
      this.autoDriveMode = this.gearIndex === -1 ? 'R' : this.gearIndex === 0 ? 'N' : 'D';
      if (this.gearIndex < 1) this.gearIndex = 1;
    }
    persistSaveData(this.save);
    this.toast(this.manualGear ? 'Persneling Manual (R · N · 1–6 / Q-E)' : 'Transmisi Matik (R · N · D)', 'info');
    this.emitHud();
  }

  public setGear(target: number): void {
    this.audio.unlock();
    const clamped = Math.max(-1, Math.min(6, Math.round(target)));
    if (clamped === -1 && this.speed > 2.2) {
      this.toast('Hentikan bus dulu sebelum masuk gigi Mundur (R)!', 'warning');
      return;
    }
    if (clamped > 0 && this.speed < -2.2) {
      this.toast('Hentikan bus dulu sebelum pindah ke gigi maju!', 'warning');
      return;
    }
    if (!this.manualGear) {
      this.setAutoDrive(clamped === -1 ? 'R' : clamped === 0 ? 'N' : 'D');
      return;
    }
    if (clamped !== this.gearIndex) {
      const down = clamped < this.gearIndex;
      this.gearIndex = clamped;
      this.shiftTimer = 0.24;
      this.shiftCooldown = 0.3;
      if (down && clamped >= 1 && this.engineOn) {
        this.rpmRatio = Math.min(0.95, this.rpmRatio + 0.14);
      }
      this.audio.playGearShiftPuff(0.055);
      if (clamped === -1) this.toast('Gigi Mundur (R) — injak Gas untuk mundur', 'info');
      else if (clamped === 0) this.toast('Gigi Netral (N)', 'info');
      this.emitHud();
    }
  }

  public setAutoDrive(mode: 'R' | 'N' | 'D'): void {
    this.audio.unlock();
    if (mode === 'R' && this.speed > 2.2) {
      this.toast('Hentikan bus dulu sebelum pindah ke Mundur (R)!', 'warning');
      return;
    }
    if (mode === 'D' && this.speed < -2.2) {
      this.toast('Hentikan bus dulu sebelum pindah ke Maju (D)!', 'warning');
      return;
    }
    if (mode !== this.autoDriveMode) {
      this.autoDriveMode = mode;
      if (mode === 'D' && this.gearIndex < 1) this.gearIndex = 1;
      this.shiftTimer = 0.2;
      this.audio.playGearShiftPuff(0.05);
      this.toast(
        mode === 'R'
          ? 'Posisi Mundur (R) — injak Gas untuk mundur'
          : mode === 'N'
          ? 'Posisi Netral (N)'
          : 'Posisi Jalan (D)',
        'info',
      );
      this.emitHud();
    }
  }

  public shiftGear(delta: -1 | 1): void {
    this.audio.unlock();
    if (!this.manualGear) {
      const order: ('R' | 'N' | 'D')[] = ['R', 'N', 'D'];
      const idx = order.indexOf(this.autoDriveMode);
      const next = order[Math.max(0, Math.min(2, idx + delta))];
      this.setAutoDrive(next);
      return;
    }
    this.setGear(this.gearIndex + delta);
  }

  public toggleAirBrake(): void {
    this.audio.unlock();
    this.airBrake = !this.airBrake;
    this.audio.playAirBrakeLever(this.airBrake);
    if (this.airBrake) {
      this.airPressure = Math.max(12, this.airPressure - 4.5);
      this.toast('Rem Tangan (P) DITARIK — bus terkunci aman', 'info');
    } else {
      this.toast('Rem Tangan (P) DILEPAS — siap jalan', 'success');
    }
    this.emitHud();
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
    const { sample } = this.world.findClosest(this.pos.x, this.pos.z, this.pos.y);
    this.pos.copy(sample.point).addScaledVector(sample.right, 4.0);
    this.pos.y = sample.point.y + ROAD_DECK_Y;
    this.heading = sample.yaw;
    this.trailerHeading = sample.yaw;
    this.roadPitch = -Math.atan(sample.slope);
    this.speed = 0;
    this.steerAngle = 0;
    this.resetSuspension();
    this.clearTrafficNearBus(48);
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
    this.stopTimeLeft = this.missionMode === 'akap' ? 260 : 190;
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
    this.postFx?.resize(w, h, this.renderer.getPixelRatio());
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
    else if (k === 'j') this.setHighBeamFlash(true);
    else if (k === 'i') this.toggleCabinLight();
    else if (k === 'y') this.toggleCabinTv();
    else if (k === 'v') this.toggleWipers();
    else if (k === 'h') this.setHorn(true);
    else if (k === 'm') this.toggleManualGear();
    else if (k === 'k') this.toggleEngineStarter();
    else if (k === 'q') this.shiftGear(-1);
    else if (k === 'e') this.shiftGear(1);
    else if (k === 'u') this.toggleAirBrake();
    else if (k === 'n') this.setGear(0);
    else if (k === 't') this.cycleTrafficMode();
    else if (k === 'f') this.resetBusOnRoad();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    this.keys[k] = false;
    if (k === 'h') this.setHorn(false);
    else if (k === 'j') this.setHighBeamFlash(false);
  };

  private handleBlur = () => {
    this.keys = {};
    this.touch = { left: false, right: false, gas: false, brake: false };
    this.wheelSteerInput = 0;
    this.highBeamFlash = false;
    this.camPointers.clear();
    this.camPinchDist = 0;
    this.renderer.domElement.style.cursor = 'grab';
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

    // 17:00 daily shift-closing event (Warung-Simulator style closing prompt)
    if (
      this.mode === 'playing' &&
      this.shiftStage !== 'home' &&
      !this.overtimeActive &&
      !this.shiftClosePrompted &&
      this.clockHour >= 17.0 &&
      this.clockHour < 22.0
    ) {
      this.shiftClosePrompted = true;
      this.shiftCloseDue = true;
      this.audio.playRestChime();
      this.toast('Pukul 17:00 WIB — Jam kerja selesai! Ceklok pulang atau lanjut lembur.', 'warning');
      this.navVoice.speak(
        'Pukul tujuh belas nol nol. Jam operasional hari ini selesai. Silakan ceklok pulang ke mes atau lanjut lembur.',
        true,
      );
      this.emitHud();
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
      this.lightMode = nightFactor > 0.35 || isWet || isFog ? 'low' : 'off';
    }
    this.headlightsActive = this.lightMode === 'low' || this.lightMode === 'high' || this.highBeamFlash;

    const lampOn = nightFactor > 0.35 || isWet || isFog;
    this.lastAtmosphereFactor = Math.min(1, nightFactor + (isFog ? 0.65 : 0) + (isWet ? 0.45 : 0));

    this.world.lampMaterials.forEach((m, idx) => {
      if (!lampOn) {
        m.color.set('#64748b');
      } else if (idx === 0) {
        // HDR amber streetlamp bulbs trigger crisp selective emissive bloom
        m.color.setRGB(2.4, 1.85, 0.95);
      } else {
        // Reflective roadside delineator bollards
        m.color.setRGB(1.9, 0.72, 0.16);
      }
    });
    // Volumetric downward amber cones beneath instanced streetlamps
    const targetLampCone = lampOn
      ? Math.min(0.24, 0.08 + nightFactor * 0.11 + (isFog ? 0.06 : 0) + (isWet ? 0.04 : 0))
      : 0;
    this.world.lampConeMaterial.uniforms.uOpacity.value = THREE.MathUtils.damp(
      this.world.lampConeMaterial.uniforms.uOpacity.value,
      targetLampCone,
      3.5,
      dt,
    );

    this.world.facadeMaterials.forEach((m) => {
      m.emissiveIntensity = THREE.MathUtils.lerp(0.04, 1.85, THREE.MathUtils.clamp(nightFactor * 1.35, 0, 1));
    });

    // Golden-hour & morning atmospheric volumetric god-ray shafts toward sun
    const shaftTarget =
      sunY > 0.02 && overcast < 0.72
        ? (0.04 + twilight * 0.095 + (isFog ? 0.035 : 0)) * (1 - overcast * 0.8) * dayFactor
        : 0;
    this.world.sunShafts.material.uniforms.uIntensity.value = THREE.MathUtils.damp(
      this.world.sunShafts.material.uniforms.uIntensity.value,
      shaftTarget,
      2.5,
      dt,
    );
    this.world.sunShafts.material.uniforms.uTime.value = this.worldTime;
    this.world.sunShafts.material.uniforms.uColor.value
      .set('#ffe4a3')
      .lerp(_cSun.set('#ff9e58'), twilight * 0.85);
    this.world.sunShafts.group.visible = this.world.sunShafts.material.uniforms.uIntensity.value > 0.004;
    if (this.world.sunShafts.group.visible) {
      this.world.sunShafts.group.position.set(
        this.pos.x + sunX * 195,
        Math.max(22, sunY * 135 + 16),
        this.pos.z + 65,
      );
      this.world.sunShafts.group.lookAt(this.pos.x, this.pos.y + 8, this.pos.z);
    }

    // Dynamic wet-rain asphalt PBR clearcoat & mirror-like grazing sheen
    const wetness = Math.min(1, this.rainIntensity);
    this.world.roadMaterial.roughness = THREE.MathUtils.lerp(0.78, 0.14, wetness);
    this.world.roadMaterial.metalness = THREE.MathUtils.lerp(0.08, 0.42, wetness);
    this.world.roadMaterial.clearcoat = THREE.MathUtils.lerp(0.0, 0.92, wetness);
    this.world.roadMaterial.clearcoatRoughness = THREE.MathUtils.lerp(0.28, 0.06, wetness);
    this.world.roadMaterial.envMapIntensity = THREE.MathUtils.lerp(1.0, 1.85, wetness);

    if (this.world.waterMaterial.map) {
      this.world.waterMaterial.map.offset.x = (this.worldTime * (isStorm ? 0.08 : 0.03)) % 1;
    }
    if (this.world.waterMaterial.normalMap) {
      this.world.waterMaterial.normalMap.offset.x = (this.worldTime * (isStorm ? 0.11 : 0.045)) % 1;
      this.world.waterMaterial.normalMap.offset.y = (this.worldTime * (isStorm ? 0.06 : 0.02)) % 1;
    }

    // Update HDR selective bloom + dynamic cinematic color grading pipeline
    this.postFx?.update({
      dt,
      nightFactor,
      twilight,
      overcast,
      isFog,
      isStorm,
      lightningFlash: this.lightningFlash,
    });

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
    const rearDist = Math.max(2.0, this.bus.spec.trailerLength - 1.8);
    const tax = hx - Math.sin(this.trailerHeading) * rearDist;
    const taz = hz - Math.cos(this.trailerHeading) * rearDist;
    const hitchG = this.world.findClosest(hx, hz, this.pos.y);
    const axleG = this.world.findClosest(tax, taz, this.pos.y);
    const hitchY = hitchG.distSq <= 115 ? hitchG.sample.point.y + ROAD_DECK_Y : this.world.getTerrainY(hx, hz) + 0.03;
    const axleY = axleG.distSq <= 115 ? axleG.sample.point.y + ROAD_DECK_Y : this.world.getTerrainY(tax, taz) + 0.03;
    const trailerPitch = -Math.atan2(hitchY - axleY, rearDist);
    this.trailerPos.set(hx, hitchY, hz);
    this.bus.trailerRoot.position.copy(this.trailerPos);
    this.bus.trailerRoot.rotation.order = 'YXZ';
    this.bus.trailerRoot.rotation.set(trailerPitch, this.trailerHeading, this.bodyRoll * 0.35);
    this.bus.bellows.position.set(hx, hitchY + this.kneelY, hz);
    this.bus.bellows.rotation.order = 'YXZ';
    this.bus.bellows.rotation.set((this.roadPitch + trailerPitch) * 0.5, this.heading - clampedDiff * 0.5, this.bodyRoll * 0.5);
    this.bus.trailerWheels?.forEach((w) => (w.spin.rotation.x += (this.speed * dt) / 0.53));
  }

  private spawnImpactSparks(x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 6.5;
      const isDebris = i % 3 === 0;
      this.spawnPuff(
        x + (Math.random() - 0.5) * 0.4,
        y + (Math.random() - 0.3) * 0.4,
        z + (Math.random() - 0.5) * 0.4,
        Math.cos(ang) * spd,
        2.0 + Math.random() * 3.8,
        Math.sin(ang) * spd,
        isDebris ? '#475569' : i % 2 === 0 ? '#facc15' : '#f97316',
        isDebris ? 0.65 : 0.34,
        isDebris ? 0.72 : 0.34,
        isDebris ? 2.1 : 0.4,
        isDebris ? 0.52 : 0.92,
      );
    }
  }

  private resolveWorldCollisions(
    fx: number,
    fz: number,
    busHealth: { engine: number; brakes: number; body: number; tempC: number },
    closest: { sample: { u: number; right: THREE.Vector3 }; lateral: number },
  ): void {
    const busHalfW = this.bus.spec.width * 0.5;
    const busOffsets = [-this.bus.spec.length * 0.22, this.bus.midOffsetZ, this.bus.frontOffsetZ - 0.9];
    let hitLabel = '';
    let hitX = this.pos.x;
    let hitZ = this.pos.z;
    let maxImpact = 0;

    // 1. Solid OBB collisions against Pool Depo warehouse, SPBU workshop/lodge/pumps, RM, Halte, buildings & bridge pylons
    for (const col of this.world.colliders) {
      // Quick broad-phase rejection
      if (Math.hypot(this.pos.x - col.x, this.pos.z - col.z) > col.hw + col.hd + this.bus.spec.length) {
        continue;
      }
      const cosY = Math.cos(col.yaw);
      const sinY = Math.sin(col.yaw);

      for (const bo of busOffsets) {
        const bx = this.pos.x + fx * bo;
        const bz = this.pos.z + fz * bo;
        const dx = bx - col.x;
        const dz = bz - col.z;
        // Transform into collider local space (inverse of rotation.y = col.yaw)
        const lx = dx * cosY - dz * sinY;
        const lz = dx * sinY + dz * cosY;

        const cx = THREE.MathUtils.clamp(lx, -col.hw, col.hw);
        const cz = THREE.MathUtils.clamp(lz, -col.hd, col.hd);
        const ex = lx - cx;
        const ez = lz - cz;
        const distSq = ex * ex + ez * ez;

        if (distSq < busHalfW * busHalfW) {
          let lnx = 0;
          let lnz = 0;
          let pen = 0;
          if (distSq > 0.00001) {
            const d = Math.sqrt(distSq);
            lnx = ex / d;
            lnz = ez / d;
            pen = busHalfW - d;
          } else {
            // Center inside box — push out nearest face
            const px = col.hw - Math.abs(lx);
            const pz = col.hd - Math.abs(lz);
            if (px <= pz) {
              lnx = lx >= 0 ? 1 : -1;
              pen = px + busHalfW;
            } else {
              lnz = lz >= 0 ? 1 : -1;
              pen = pz + busHalfW;
            }
          }

          // Transform push normal back to world space
          const wnx = lnx * cosY + lnz * sinY;
          const wnz = -lnx * sinY + lnz * cosY;
          this.pos.x += wnx * (pen + 0.04);
          this.pos.z += wnz * (pen + 0.04);

          const impact = Math.abs(this.speed);
          const headDot = this.speed * (fx * wnx + fz * wnz);
          if (headDot < -0.2) {
            this.speed = -Math.sign(this.speed || 1) * Math.min(2.8, Math.abs(this.speed) * 0.28 + 0.35);
          } else {
            this.speed *= 0.72;
          }
          if (impact > maxImpact) {
            maxImpact = impact;
            hitLabel = col.label;
            hitX = col.x + cx * cosY + cz * sinY;
            hitZ = col.z - cx * sinY + cz * cosY;
          }
        }
      }
    }

    // 2. Solid bridge & flyover concrete jersey parapet rails (ETS2 viaduct containment — never fall through!)
    const onBridgeWall = this.world.isOnBridge(closest.sample.u);
    const onFlyoverWall = this.world.isOnFlyover(closest.sample.u);
    if (onBridgeWall || onFlyoverWall) {
      const wallInner = onFlyoverWall ? 8.75 : 10.6;
      const railLimit = wallInner - busHalfW * 0.85;
      if (Math.abs(closest.lateral) > railLimit) {
        const sign = Math.sign(closest.lateral);
        const push = Math.abs(closest.lateral) - railLimit;
        this.pos.x -= closest.sample.right.x * sign * push;
        this.pos.z -= closest.sample.right.z * sign * push;
        if (Math.abs(this.speed) > maxImpact) {
          maxImpact = Math.abs(this.speed) * 0.7;
          hitLabel = onFlyoverWall ? 'Pembatas Flyover' : 'Pembatas Jembatan';
          hitX = this.pos.x + closest.sample.right.x * sign * busHalfW;
          hitZ = this.pos.z + closest.sample.right.z * sign * busHalfW;
        }
        this.speed *= 0.88;
      }
    }

    if (hitLabel && maxImpact > 1.2 && this.hitCooldown <= 0) {
      this.hitCooldown = 0.95;
      this.shake = Math.min(0.75, 0.28 + maxImpact * 0.035);
      this.spawnImpactSparks(hitX, this.pos.y + 1.15, hitZ, 10);
      const dmg = Math.max(4, Math.min(18, Math.round(maxImpact * 0.95)));
      busHealth.body = Math.max(10, busHealth.body - dmg);
      busHealth.engine = Math.max(12, busHealth.engine - Math.round(dmg * 0.45));
      this.safetyScore = Math.max(0, this.safetyScore - 6);
      this.audio.playCrash();
      persistSaveData(this.save);
      this.onSaveChange({ ...this.save });
      this.toast(`Menabrak ${hitLabel}! Bodi rusak (${busHealth.body}%)`, 'danger');
    }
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
          this.chargeMoney(75000);
          this.save.totalFines += 75000;
          this.sessionFines += 75000;
          this.safetyScore = Math.max(0, this.safetyScore - 10);
          this.audio.playFineAlert();
          this.toast(`Menerobos lampu merah! Denda ${formatRp(75000)}`, 'danger');
        }
        l.lastFrontDist = near ? signed : 0;
      }
    });

    // Update animated Gerbang Tol barrier arms & automatic e-Toll payment
    for (const gate of this.world.tollGates) {
      if (gate.paidCooldown > 0) gate.paidCooldown = Math.max(0, gate.paidCooldown - dt);
      const busDist3 = Math.hypot(
        busFrontX - gate.worldPos.x,
        this.pos.y - gate.worldPos.y,
        busFrontZ - gate.worldPos.z,
      );
      let anyNear = busDist3 < 34;
      if (!anyNear) {
        for (let ci = 0; ci < this.cars.length; ci++) {
          const tc = this.cars[ci];
          if (!tc.group.visible) continue;
          const cp = tc.group.position;
          if (Math.hypot(cp.x - gate.worldPos.x, cp.y - gate.worldPos.y, cp.z - gate.worldPos.z) < 26) {
            anyNear = true;
            break;
          }
        }
      }
      const targetOpen = anyNear ? 1 : 0;
      gate.openRatio = THREE.MathUtils.damp(gate.openRatio, targetOpen, anyNear ? 7.5 : 4.0, dt);
      gate.armLeft.rotation.z = -gate.openRatio * Math.PI * 0.46;
      gate.armRight.rotation.z = gate.openRatio * Math.PI * 0.46;
      const lampHex = anyNear ? '#22c55e' : '#ef4444';
      gate.lampL.color.set(lampHex);
      gate.lampR.color.set(lampHex);

      if (this.mode === 'playing') {
        const dx = busFrontX - gate.worldPos.x;
        const dz = busFrontZ - gate.worldPos.z;
        const near = Math.hypot(dx, this.pos.y - gate.worldPos.y, dz) < 22;
        const signed = dx * gate.tangent.x + dz * gate.tangent.z;
        if (near && gate.paidCooldown <= 0 && gate.lastFrontDist < 0 && signed >= 0 && Math.abs(this.speed) > 0.6) {
          gate.paidCooldown = 14;
          const fee = gate.feeRp;
          this.chargeMoney(fee);
          this.save.xp += 10;
          this.recalcLevel();
          this.audio.playFareChime();
          this.toast(this.isUnlimitedMoney ? `e-Toll Berhasil · ${gate.name} (Rp ∞)` : `e-Toll Berhasil · ${gate.name} (−${formatRp(fee)})`, 'info');
          persistSaveData(this.save);
          this.onSaveChange({ ...this.save });
        }
        gate.lastFrontDist = near ? signed : 0;
      }
    }

    const trafficSpeedScale = this.trafficMode === 'padat' ? 0.78 : this.trafficMode === 'sepi' ? 1.12 : 1.0;
    const weatherSpeedScale = this.weather === 'storm' ? 0.72 : this.weather === 'fog' ? 0.78 : this.weather === 'rain' ? 0.86 : 1.0;

    // Sample full bus footprint in spline coordinates (rear, mid, front + trailer if articulated!)
    const busSampleOffsets = [-this.bus.spec.length * 0.35, this.bus.midOffsetZ, this.bus.frontOffsetZ - 0.35];
    const busPts: { u: number; lat: number }[] = busSampleOffsets.map((off) => {
      const hit = this.world.findClosest(this.pos.x + fx * off, this.pos.z + fz * off, this.pos.y);
      return { u: hit.sample.u, lat: hit.lateral };
    });
    if (this.bus.trailerRoot && this.bus.spec.trailerLength) {
      const th = this.trailerHeading;
      const tTail = this.bus.spec.trailerLength * 0.9;
      const thit = this.world.findClosest(
        this.trailerPos.x - Math.sin(th) * tTail,
        this.trailerPos.z - Math.cos(th) * tTail,
        this.pos.y,
      );
      busPts.push({ u: thit.sample.u, lat: thit.lateral });
    }
    const busClosest = this.world.findClosest(
      this.pos.x + fx * this.bus.midOffsetZ,
      this.pos.z + fz * this.bus.midOffsetZ,
      this.pos.y,
    );
    const busAlignedDir = fx * busClosest.sample.tangent.x + fz * busClosest.sample.tangent.z >= 0 ? 1 : -1;
    const busHalfW = this.bus.spec.width * 0.5;

    // PHASE 1: Snapshot previous frame state so every car computes identical, order-independent IDM physics!
    const snap = this.cars.map((c) => ({
      active: c.active,
      dir: c.dir,
      u: c.u,
      laneOff: c.laneOff,
      speed: c.speed,
      length: c.length,
      x: c.group.position.x,
      z: c.group.position.z,
      hx: Math.sin(c.smoothYaw),
      hz: Math.cos(c.smoothYaw),
    }));

    const carBrakingFlags: boolean[] = new Array(this.cars.length).fill(false);

    const arcAhead = (fromU: number, toU: number, dir: 1 | -1) => ((((toU - fromU) * dir) % 1) + 1) % 1 * L;
    const lerpAngleShort = (a: number, b: number, alpha: number) => {
      const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
      return a + diff * alpha;
    };

    this.nearestCarDist = 999;
    this.nearestCarSpeed = 0;
    this.nearestMotoDist = 999;
    this.nearestMotoSpeed = 0;
    this.nearestTruckDist = 999;
    this.nearestTruckSpeed = 0;
    this.nearestWalkerDist = 999;

    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active) continue;
      c.passCooldown = Math.max(0, c.passCooldown - dt);
      c.damageTimer = Math.max(0, c.damageTimer - dt);

      // Pelan di tikungan: batasi kecepatan sesuai lengkung jalan ~18 m di depan
      const yawNow = this.world.sampleAt(c.u).yaw;
      const yawNext = this.world.sampleAt(c.u + (c.dir * 18) / L).yaw;
      const bend = Math.abs(Math.atan2(Math.sin(yawNext - yawNow), Math.cos(yawNext - yawNow)));
      const vCurve = Math.sqrt((2.0 * 18) / Math.max(0.05, bend));
      const vMax = Math.max(3.5, Math.min(vCurve, c.maxSpeed * trafficSpeedScale * weatherSpeedScale));
      const carHalfW = c.length > 5.5 ? 1.15 : 1.0;

      // 1) Nearest leader vehicle ahead along the spline (zero false braking on curves!)
      let bestGap = 9999;
      let leaderSpeed = vMax;
      for (let j = 0; j < snap.length; j++) {
        if (j === i) continue;
        const o = snap[j];
        if (!o.active) continue;
        const latDiff = Math.abs(o.laneOff - c.laneOff);
        if (o.dir === c.dir && latDiff > 2.45) continue;
        if (o.dir !== c.dir && latDiff > 2.8) continue;
        const centerDist = arcAhead(c.u, o.u, c.dir);
        const bumperGap = centerDist - (c.length + o.length) * 0.5;
        if (bumperGap > -2.5 && bumperGap < bestGap) {
          bestGap = Math.max(0.05, bumperGap);
          leaderSpeed = o.dir === c.dir ? o.speed : -o.speed;
        }
      }

      // 1b) Persimpangan: beri jalan ke kendaraan dari ruas lain (tidak saling tembus)
      c.stoppedTime = c.speed < 0.3 ? c.stoppedTime + dt : 0;
      const me = snap[i];
      for (let j = 0; j < snap.length; j++) {
        const o = snap[j];
        if (j === i || !o.active) continue;
        if (Math.abs(me.hx * o.hx + me.hz * o.hz) > 0.7) continue; // searah/berlawanan: sudah diatur lajur
        const rx = o.x - me.x;
        const rz = o.z - me.z;
        const ahead = rx * me.hx + rz * me.hz;
        const side = Math.abs(rx * me.hz - rz * me.hx);
        if (ahead <= 0 || ahead > 16 || side > 3.2) continue;
        const otherSeesMe = -(rx * o.hx + rz * o.hz) > 0 && Math.abs(rx * o.hz - rz * o.hx) <= 3.2;
        // Kalau sama-sama saling tunggu, yang nomornya kecil jalan dulu (anti macet total)
        if (otherSeesMe && i < j && c.stoppedTime > 2) continue;
        const gap = Math.max(0.05, ahead - c.length * 0.5 - 2);
        if (gap < bestGap) {
          bestGap = gap;
          leaderSpeed = 0;
        }
      }

      // 2) Full-body player bus detection (checks ALL bus corners + trailer!)
      let busGap = 9999;
      let busBlocking = false;
      let busIntruding = false;
      let busBeside = false;
      let busInnerSide = false;
      if (this.mode === 'playing') {
        // Compute tightest longitudinal gap across ALL sampled bus points
        let minAhead = 9999;
        let latOverlap = false;
        const carMinLat = c.laneOff - carHalfW - 0.85;
        const carMaxLat = c.laneOff + carHalfW + 0.85;
        const baseMinLat = c.baseLane - carHalfW - 1.1;
        const baseMaxLat = c.baseLane + carHalfW + 1.1;

        for (const bp of busPts) {
          const bDist = arcAhead(c.u, bp.u, c.dir) - (c.length * 0.5 + 2.0);
          const bSigned = bDist > L * 0.5 ? bDist - L : bDist;
          const bpMin = bp.lat - busHalfW;
          const bpMax = bp.lat + busHalfW;

          if (bSigned > -10 && bSigned < 12 && bpMax >= baseMinLat - 1.2 && bpMin <= baseMaxLat + 1.2) {
            busBeside = true;
            if (bp.lat * c.dir < c.baseLane * c.dir) busInnerSide = true;
          }
          if (bDist > -3.5 && bDist < 90) {
            minAhead = Math.min(minAhead, bDist);
            if (bpMax >= carMinLat && bpMin <= carMaxLat) {
              latOverlap = true;
            }
            if (bpMax >= baseMinLat && bpMin <= baseMaxLat && bDist < 55) {
              busIntruding = true;
              if (bp.lat * c.dir < c.baseLane * c.dir) busInnerSide = true;
            }
          }
        }

        if (minAhead < 90 && (latOverlap || (busIntruding && minAhead < 45))) {
          busGap = Math.max(0.05, minAhead);
          busBlocking = true;
          const busRelSpeed =
            busAlignedDir === c.dir ? this.speed : -Math.abs(this.speed);
          if (busGap < bestGap) {
            bestGap = busGap;
            leaderSpeed = busRelSpeed;
          }
        }
      }

      // 3) Nearest red/amber traffic light ahead (smooth progressive braking from 40m away!)
      for (const l of this.world.lights) {
        if (!l.isRed && !l.isAmber) continue;
        const m = arcAhead(c.u, l.u, c.dir);
        const stopLineGap = m - (c.length * 0.5 + 4.8);
        if (stopLineGap > -1.0 && stopLineGap < 40) {
          if (l.isAmber && stopLineGap < 8.5 && c.speed > 5.0) continue;
          const clampedGap = Math.max(0.05, stopLineGap);
          if (clampedGap < bestGap) {
            bestGap = clampedGap;
            leaderSpeed = 0;
          }
        }
      }

      // 4) Strict lane discipline — NEVER cross centerline into oncoming traffic!
      //    If player bus comes close on the inner/center side, courteously shift slightly toward OUTER asphalt shoulder
      //    and hold position while alongside so cars never drift back into the side of the bus!
      if (busInnerSide && ((busIntruding && busGap < 48) || busBeside)) {
        // Stay safely inside asphalt edge (±7.8m -> car center at ±5.15m leaves ~1.5m to curb!)
        c.targetLane = c.dir * 5.15;
      } else {
        c.targetLane = c.baseLane;
      }

      // Smooth capped lateral velocity (calm, courteous yield — zero erratic swerving!)
      const prevLane = c.laneOff;
      const laneErr = c.targetLane - c.laneOff;
      const maxLatStep = 1.6 * dt;
      c.laneOff += THREE.MathUtils.clamp(laneErr * 2.6 * dt, -maxLatStep, maxLatStep);
      c.latVel = (c.laneOff - prevLane) / Math.max(0.001, dt);

      // NPC Colleague Buses briefly pull right to serve passengers at halts (zero infinite deadlock!)
      let npcStoppedAtHalt = false;
      if (c.isNpcBus) {
        c.npcStopCooldown = Math.max(0, (c.npcStopCooldown ?? 0) - dt);
        if ((c.npcStopTimer ?? 0) > 0) {
          c.npcStopTimer = Math.max(0, (c.npcStopTimer ?? 0) - dt);
          c.npcWaitAtStop = (c.npcWaitAtStop ?? 0) + dt;
          c.targetLane = c.dir * 5.1;
          npcStoppedAtHalt = true;
          bestGap = Math.min(bestGap, 0.05);
          leaderSpeed = 0;
          if (c.npcStopTimer <= 0 || c.npcWaitAtStop >= 3.2) {
            c.npcStopTimer = 0;
            c.npcWaitAtStop = 0;
            c.npcStopCooldown = 40;
            npcStoppedAtHalt = false;
          }
        } else if (c.npcStopCooldown <= 0 && c.dir === 1) {
          let nearAnyStop = false;
          for (const poi of this.world.pois) {
            if (poi.kind !== 'stop') continue;
            const dStop = arcAhead(c.u, poi.u, c.dir);
            if (dStop > 0.5 && dStop < 22) {
              nearAnyStop = true;
              c.targetLane = c.dir * 5.1;
              // Start short dwell timer as soon as bus glides into stop zone (never blocked behind IDM s0!)
              if (dStop < 11.5 && c.speed < 3.4) {
                c.npcStopTimer = 2.4;
                c.npcWaitAtStop = 0;
                c.npcStopCooldown = 40;
                npcStoppedAtHalt = true;
                bestGap = Math.min(bestGap, 0.05);
                leaderSpeed = 0;
              } else {
                // Aim slightly past trigger so IDM decelerates gently into trigger instead of stopping short forever
                bestGap = Math.min(bestGap, dStop + 2.8);
                leaderSpeed = 0;
              }
              break;
            }
          }
          // Stuck failsafe: never linger silently at a halt longer than 3.5s
          if (nearAnyStop && c.speed < 0.6) {
            c.npcWaitAtStop = (c.npcWaitAtStop ?? 0) + dt;
            if (c.npcWaitAtStop >= 3.5) {
              c.npcWaitAtStop = 0;
              c.npcStopCooldown = 40;
            }
          } else {
            c.npcWaitAtStop = 0;
          }
        } else {
          c.npcWaitAtStop = 0;
        }
      }

      // 5) Intelligent Driver Model (IDM) + courteous emergency brake around player bus!
      let accel: number;
      if (c.damageTimer > 0 || npcStoppedAtHalt) {
        accel = -c.speed * 4.5;
      } else {
        const s0 = busBlocking ? 7.2 : 5.2; // generous respectful buffer behind/in front of player bus!
        const T = busBlocking ? 1.65 : 1.35;
        const aMax = 2.0;
        const bComf = busBlocking ? 3.8 : 2.6;
        const freeTerm = 1 - Math.pow(Math.max(0, c.speed) / Math.max(0.5, vMax), 4);
        let intTerm = 0;
        if (bestGap < 120) {
          const dV = c.speed - leaderSpeed;
          const sStar = Math.max(s0, s0 + c.speed * T + (c.speed * dV) / (2 * Math.sqrt(aMax * bComf)));
          intTerm = Math.pow(sStar / Math.max(0.35, bestGap), 2);
        }
        accel = THREE.MathUtils.clamp(aMax * (freeTerm - intTerm), busBlocking ? -10.5 : -5.5, aMax);
      }

      c.speed = THREE.MathUtils.clamp(c.speed + accel * dt, 0, vMax);

      // Hard defensive shield: NEVER actively drive forward into the player bus!
      if (busBlocking && busGap < 7.5 && leaderSpeed <= 0.6) {
        c.speed = 0;
      } else if (bestGap < 5.6 && leaderSpeed < 0.25 && c.speed < 0.45) {
        c.speed = 0;
      }

      // Smooth forward clamp prevents creeping into any leader bumper or bus!
      const safeBuffer = busBlocking ? 4.2 : 1.6;
      const maxMove = bestGap < 25 ? Math.max(0, bestGap - safeBuffer) : 999;
      const moveDist = Math.min(c.speed * dt, maxMove);
      if (busBlocking && busGap <= safeBuffer + 0.5 && c.speed > 0.1) {
        c.speed = Math.min(c.speed, Math.max(0, leaderSpeed));
      } else if (moveDist < c.speed * dt * 0.5 && c.speed > 0.2) {
        c.speed = Math.max(0, moveDist / Math.max(0.001, dt));
      }
      c.u = (((c.u + (c.dir * moveDist) / L) % 1) + 1) % 1;
      carBrakingFlags[i] = c.damageTimer > 0 || accel < -0.9 || (c.speed < 0.35 && bestGap < 18);
    }

    // PHASE 2: Zero-lag transforms, smooth velocity-aligned yaw, flush road pitch, wheels & collision!
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i];
      if (!c.active) continue;
      const s = this.world.sampleAt(c.u);
      const du = (c.length * 0.33) / L;
      const sF = this.world.sampleAt(c.u + du * c.dir);
      const sR = this.world.sampleAt(c.u - du * c.dir);
      const baseYaw = s.yaw + (c.dir < 0 ? Math.PI : 0);
      // Exact physically aligned steering angle from lateral velocity vector!
      const laneSteerYaw = THREE.MathUtils.clamp(-c.dir * Math.atan2(c.latVel, Math.max(3.5, c.speed)), -0.22, 0.22);
      const desiredYaw = baseYaw + laneSteerYaw;
      c.smoothYaw = lerpAngleShort(c.smoothYaw, desiredYaw, Math.min(1, dt * 11.5));

      const carX = s.point.x + s.right.x * c.laneOff;
      const carZ = s.point.z + s.right.z * c.laneOff;
      const cx = Math.sin(c.smoothYaw);
      const cz = Math.cos(c.smoothYaw);

      const targetPitch = -Math.atan2(sF.point.y - sR.point.y, c.length * 0.66);
      c.smoothPitch = Math.abs(targetPitch - c.smoothPitch) > 0.14
        ? targetPitch
        : THREE.MathUtils.damp(c.smoothPitch, targetPitch, 14.0, dt);
      const roadTopY = Math.max(s.point.y, (sF.point.y + sR.point.y) * 0.5) + ROAD_DECK_Y + 0.015;
      c.group.position.set(carX, roadTopY, carZ);
      const dmgTilt = c.damageTimer > 0 ? Math.sin(c.damageTimer * 4.2) * 0.025 + 0.055 : 0;
      c.group.rotation.order = 'YXZ';
      c.group.rotation.set(c.smoothPitch, c.smoothYaw, dmgTilt);

      // Smoke plume when damaged
      if (c.damageTimer > 0 && Math.random() < dt * 7.5) {
        this.spawnPuff(
          carX + cx * (c.length * 0.34),
          roadTopY + 1.15,
          carZ + cz * (c.length * 0.34),
          (Math.random() - 0.5) * 0.55,
          1.15 + Math.random() * 0.55,
          (Math.random() - 0.5) * 0.55,
          c.damageTimer > 3.2 ? '#334155' : '#94a3b8',
          0.95,
          0.55,
          2.2,
          0.42,
        );
      }

      // GTA-style radius culling: hide distant traffic car meshes cleanly while simulation keeps running
      const cDx = carX - this.pos.x;
      const cDz = carZ - this.pos.z;
      const cDistSq = cDx * cDx + cDz * cDz;
      const showCar = cDistSq <= 275 * 275;
      if (c.group.visible !== showCar) c.group.visible = showCar;
      if (cDistSq < 42 * 42) {
        const cDist = Math.sqrt(cDistSq);
        const relSpd = Math.abs(c.speed - this.speed * (c.dir === 1 ? 1 : -1));
        if (c.vehicleKind === 'moto') {
          if (cDist < this.nearestMotoDist) {
            this.nearestMotoDist = cDist;
            this.nearestMotoSpeed = relSpd;
          }
        } else if (c.vehicleKind === 'truck' || c.vehicleKind === 'bus') {
          if (cDist < this.nearestTruckDist) {
            this.nearestTruckDist = cDist;
            this.nearestTruckSpeed = relSpd;
          }
        } else if (cDist < this.nearestCarDist) {
          this.nearestCarDist = cDist;
          this.nearestCarSpeed = relSpd;
        }
      }

      for (const w of c.wheels) w.rotation.x += (c.speed * dt) / c.wheelRadius;

      const brakingNow = carBrakingFlags[i];
      c.headlights.forEach((h) => (h.material as THREE.MeshBasicMaterial).color.set(this.headlightsActive ? '#fef9c3' : '#94a3b8'));
      c.brakes.forEach((b) => (b.material as THREE.MeshBasicMaterial).color.set(brakingNow ? '#ff2222' : '#450a0a'));
      const blinkOn = Math.floor(this.worldTime * 3.8) % 2 === 0;
      const hazardCar = c.damageTimer > 0;
      const relLat = c.latVel * c.dir;
      (c.blinkerL.material as THREE.MeshBasicMaterial).color.set((hazardCar || relLat < -0.15) && blinkOn ? '#f59e0b' : '#451a03');
      (c.blinkerR.material as THREE.MeshBasicMaterial).color.set((hazardCar || relLat > 0.15) && blinkOn ? '#f59e0b' : '#451a03');

      // HARD solid positional separation between bus & car — skip if separated vertically (Flyover vs lower road!)
      if (this.mode === 'playing' && Math.abs(this.pos.y - roadTopY) < 2.8) {
        const busR = this.bus.spec.width * 0.5;
        const carR = c.length < 2.8 ? 0.56 : c.length > 5.5 ? 1.15 : 0.98;
        const minSep = busR + carR;
        const carOffsets = [-c.length * 0.28, c.length * 0.28];
        const busOffsets = [-this.bus.spec.length * 0.22, this.bus.midOffsetZ, this.bus.frontOffsetZ - 0.9];
        let maxPen = 0;
        let sepNx = 0;
        let sepNz = 0;
        let hitX = carX;
        let hitZ = carZ;

        for (const bo of busOffsets) {
          const bx = this.pos.x + fx * bo;
          const bz = this.pos.z + fz * bo;
          for (const co of carOffsets) {
            const ox = carX + cx * co;
            const oz = carZ + cz * co;
            const dx = bx - ox;
            const dz = bz - oz;
            const d = Math.hypot(dx, dz);
            if (d < minSep) {
              const pen = minSep - d;
              if (pen > maxPen) {
                maxPen = pen;
                if (d > 0.001) {
                  sepNx = dx / d;
                  sepNz = dz / d;
                } else {
                  sepNx = -fx;
                  sepNz = -fz;
                }
                hitX = (bx + ox) * 0.5;
                hitZ = (bz + oz) * 0.5;
              }
            }
          }
        }

        if (maxPen > 0) {
          this.pos.x += sepNx * (maxPen + 0.04);
          this.pos.z += sepNz * (maxPen + 0.04);
          const impactSpeed = Math.abs(this.speed) + c.speed * 0.6;
          const headOnDot = this.speed * (fx * sepNx + fz * sepNz);
          if (headOnDot < 0) {
            this.speed = -Math.sign(this.speed || 1) * Math.min(3.5, Math.abs(this.speed) * 0.35 + 0.6);
          } else {
            this.speed *= 0.65;
          }
          c.speed = 0;
          c.damageTimer = Math.max(c.damageTimer, 5.5);

          if (this.hitCooldown <= 0 && impactSpeed > 0.7) {
            this.hitCooldown = 1.1;
            this.shake = Math.min(0.85, 0.35 + impactSpeed * 0.04);
            this.spawnImpactSparks(hitX, roadTopY + 1.0, hitZ, 12);
            const dmgScale = THREE.MathUtils.clamp(impactSpeed / 12, 0.6, 2.0);
            busHealth.body = Math.max(10, busHealth.body - Math.round(11 * dmgScale));
            busHealth.engine = Math.max(12, busHealth.engine - Math.round(7 * dmgScale));
            busHealth.brakes = Math.max(18, busHealth.brakes - Math.round(5 * dmgScale));
            this.chargeMoney(120000);
            this.save.totalFines += 120000;
            this.sessionFines += 120000;
            this.safetyScore = Math.max(0, this.safetyScore - 14);
            this.audio.playCrash();
            this.audio.playNpcReaction('warn');
            this.speakRandomNpc(NPC_CRASH_LINES, 0.9, 1.25);
            persistSaveData(this.save);
            this.onSaveChange({ ...this.save });
            this.toast(`Tabrakan! Bodi & mesin rusak · Denda ${formatRp(120000)}`, 'danger');
          }
        }
      }
    }

    const walkerCap =
      (this.trafficMode === 'sepi' ? 12 : this.trafficMode === 'padat' ? 32 : 22) *
      (this.weather === 'storm' ? 0.3 : this.weather === 'rain' ? 0.55 : 1);
    const activeWalkCount = Math.min(this.walkers.length, Math.ceil(walkerCap));
    this.walkers.forEach((w, idx) => {
      if (idx >= activeWalkCount) {
        w.group.visible = false;
        return;
      }
      let walkStep = 1.25 * dt;
      // Anti-overlap pedestrian spacing along sidewalk so NPCs never clip through each other
      for (let j = 0; j < activeWalkCount; j++) {
        if (j === idx) continue;
        const o = this.walkers[j];
        if (Math.sign(o.offset) !== Math.sign(w.offset)) continue;
        const fwd = ((((o.u - w.u) * w.dir) % 1) + 1) % 1 * L;
        const latDiff = Math.abs(o.offset - w.offset);
        if (fwd > 0 && fwd < 2.2 && latDiff < 0.78) {
          walkStep = 0.0;
          const sideSign = Math.sign(w.offset);
          const shifted = Math.abs(w.offset) + (idx % 2 === 0 ? 0.45 : -0.45) * dt;
          w.offset = sideSign * THREE.MathUtils.clamp(shifted, 8.75, 10.65);
          break;
        }
      }
      w.u = (((w.u + (w.dir * walkStep) / L) % 1) + 1) % 1;
      const s = this.world.sampleAt(w.u);
      const wx = s.point.x + s.right.x * w.offset;
      const wz = s.point.z + s.right.z * w.offset;
      const wDx = wx - this.pos.x;
      const wDz = wz - this.pos.z;
      const wDistSq = wDx * wDx + wDz * wDz;
      if (wDistSq < 36 * 36) {
        const wd = Math.sqrt(wDistSq);
        if (wd < this.nearestWalkerDist) this.nearestWalkerDist = wd;
      }
      // GTA-style NPC radius culling (155 m)
      const inRange = wDistSq <= 155 * 155;
      if (w.group.visible !== inRange) w.group.visible = inRange;
      if (!inRange) return;

      const stride = this.worldTime * (walkStep > 0.001 ? 6.4 : 0.8) + w.phase;
      const bob = Math.abs(Math.sin(stride)) * 0.048;
      // Sidewalk surface is at y + SIDEWALK_Y
      w.group.position.set(wx, s.point.y + SIDEWALK_Y + bob, wz);
      w.group.rotation.y = s.yaw + (w.dir < 0 ? Math.PI : 0);
      const swing = Math.sin(stride) * (walkStep > 0.001 ? 0.48 : 0.06);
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
    this.npcHonkCooldown = Math.max(0, this.npcHonkCooldown - dt);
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
    this.airBrakeHintCooldown = Math.max(0, this.airBrakeHintCooldown - dt);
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
      const inReverse = this.manualGear ? this.gearIndex === -1 : this.autoDriveMode === 'R';
      const inNeutral = this.manualGear ? this.gearIndex === 0 : this.autoDriveMode === 'N';
      if (rawGas > 0.1 && !this.engineOn && !this.engineStarting && this.starterHintCooldown <= 0) {
        this.starterHintCooldown = 2.6;
        this.toast('Nyalakan mesin dulu lewat tombol Starter!', 'warning');
      } else if (rawGas > 0.1 && this.doorsOpen && this.airBrakeHintCooldown <= 0) {
        this.airBrakeHintCooldown = 2.4;
        this.toast('Tutup pintu bus dulu sebelum jalan!', 'warning');
      } else if (rawGas > 0.1 && this.airBrake && this.airBrakeHintCooldown <= 0) {
        this.airBrakeHintCooldown = 2.4;
        this.toast('Lepas Rem Angin terlebih dahulu untuk jalan!', 'warning');
      } else if (rawGas > 0.1 && inNeutral && this.airBrakeHintCooldown <= 0) {
        this.airBrakeHintCooldown = 2.4;
        this.toast('Pindahkan gigi dari N ke D (Maju) atau R (Mundur)!', 'warning');
      } else if (rawGas > 0.1 && curFuel <= 0.2 && this.airBrakeHintCooldown <= 0) {
        this.airBrakeHintCooldown = 2.8;
        this.toast('BBM habis! Isi ulang di SPBU atau buka Garasi.', 'danger');
      }
      const gas = this.engineOn && !this.doorsOpen && curFuel > 0.2 ? rawGas : 0;
      const driveGas = this.airBrake || inNeutral ? 0 : gas;
      const brk = Math.max(kBrk, gp.brake);
      this.gasPedal = THREE.MathUtils.damp(this.gasPedal, rawGas, 18, dt);
      this.brakePedal = THREE.MathUtils.damp(this.brakePedal, brk, 20, dt);
      const steerInput =
        Math.abs(gp.steer) > 0.05
          ? gp.steer
          : Math.abs(this.wheelSteerInput) > 0.008
          ? this.wheelSteerInput
          : kTurn;

      const oldSpeed = this.speed;
      this.isRegen = false;

      const closest = this.world.findClosest(this.pos.x, this.pos.z, this.pos.y);
      const fx = Math.sin(this.heading);
      const fz = Math.cos(this.heading);
      const alignDir = fx * closest.sample.tangent.x + fz * closest.sample.tangent.z >= 0 ? 1 : -1;
      // Exact 4-corner road/terrain sampling with smooth curb ramp (zero teleport cliffs!)
      const sampleSurfaceY = (x: number, z: number, hit: ReturnType<BuiltWorld['findClosest']>) => {
        const latAbs = Math.abs(hit.lateral);
        const onFly = this.world.isOnFlyover(hit.sample.u);
        const onBr = this.world.isOnBridge(hit.sample.u);
        // On elevated flyovers & bridges, stay solidly anchored to the viaduct deck (never drop onto terrain below!)
        if (onFly) {
          return latAbs <= 7.78 ? hit.sample.point.y + ROAD_DECK_Y : hit.sample.point.y + ROAD_DECK_Y + 0.06;
        }
        if (latAbs <= 7.72) return hit.sample.point.y + ROAD_DECK_Y;
        if (onBr) return hit.sample.point.y + SIDEWALK_Y;
        if (latAbs <= 8.18) {
          const t = (latAbs - 7.72) / (8.18 - 7.72);
          const sm = t * t * (3 - 2 * t);
          return hit.sample.point.y + ROAD_DECK_Y + (SIDEWALK_Y - ROAD_DECK_Y) * sm;
        }
        if (latAbs <= 11.45) return hit.sample.point.y + SIDEWALK_Y;
        if (latAbs <= 17.6) {
          const t = (latAbs - 11.45) / (17.6 - 11.45);
          const sm = t * t * (3 - 2 * t);
          const roadEdge = hit.sample.point.y + SIDEWALK_Y;
          const groundY = this.world.getTerrainY(x, z) + 0.02;
          return roadEdge * (1 - sm) + groundY * sm;
        }
        return this.world.getTerrainY(x, z) + 0.02;
      };
      const wb = Math.max(2.5, spec.wheelbase);
      const halfTrack = Math.max(0.85, spec.width * 0.42);
      const rx = -fz; // right vector (local -X when heading along +Z)
      const rz = fx;
      const midX = this.pos.x + fx * (wb * 0.5);
      const midZ = this.pos.z + fz * (wb * 0.5);
      const frontX = this.pos.x + fx * wb;
      const frontZ = this.pos.z + fz * wb;
      const busMidG = this.world.findClosest(midX, midZ, this.pos.y);
      const busFrontG = this.world.findClosest(frontX, frontZ, this.pos.y);
      const rearY = sampleSurfaceY(this.pos.x, this.pos.z, closest);
      const midY = sampleSurfaceY(midX, midZ, busMidG);
      const frontY = sampleSurfaceY(frontX, frontZ, busFrontG);
      const crestLift = Math.max(0, midY - (rearY + frontY) * 0.5);
      const targetRoadY = rearY + crestLift;
      const targetPitch = -Math.atan2(frontY - rearY, wb);
      this.currentSlope = closest.sample.slope * alignDir;
      this.pos.y = Math.abs(targetRoadY - this.pos.y) > 1.2
        ? targetRoadY
        : THREE.MathUtils.damp(this.pos.y, targetRoadY, 24, dt);
      const prevRoadPitch = this.lastRoadPitch;
      this.roadPitch = Math.abs(targetPitch - this.roadPitch) > 0.14
        ? targetPitch
        : THREE.MathUtils.damp(this.roadPitch, targetPitch, 18, dt);
      this.lastRoadPitch = this.roadPitch;

      // Sample 4 wheel ground heights for genuine terrain-only suspension response
      const rlX = this.pos.x - rx * halfTrack;
      const rlZ = this.pos.z - rz * halfTrack;
      const rrX = this.pos.x + rx * halfTrack;
      const rrZ = this.pos.z + rz * halfTrack;
      const flX = frontX - rx * halfTrack;
      const flZ = frontZ - rz * halfTrack;
      const frX = frontX + rx * halfTrack;
      const frZ = frontZ + rz * halfTrack;
      const hRL = this.world.findClosest(rlX, rlZ, this.pos.y);
      const hRR = this.world.findClosest(rrX, rrZ, this.pos.y);
      const hFL = this.world.findClosest(flX, flZ, this.pos.y);
      const hFR = this.world.findClosest(frX, frZ, this.pos.y);
      const yRL = sampleSurfaceY(rlX, rlZ, hRL);
      const yRR = sampleSurfaceY(rrX, rrZ, hRR);
      const yFL = sampleSurfaceY(flX, flZ, hFL);
      const yFR = sampleSurfaceY(frX, frZ, hFR);
      const cornerHits = [hFL, hFR, hRL, hRR];
      const cornerYs = [yFL, yFR, yRL, yRR];
      const cornerCoords = [
        [flX, flZ],
        [frX, frZ],
        [rlX, rlZ],
        [rrX, rrZ],
      ];

      const enginePowerFactor = (1 + mods.engineLevel * 0.14) * (health.engine < 45 ? 0.68 : 1.0);
      const brakeFactor = health.brakes < 40 ? 0.62 : 1.0;

      const kmhAbs = Math.abs(this.speed) * 3.6;
      const topKmh = Math.max(40, spec.topSpeed * (1 + mods.engineLevel * 0.08) * 3.6);
      const GEAR_FRAC = [0.22, 0.37, 0.53, 0.69, 0.85, 1.04];

      this.shiftTimer = Math.max(0, this.shiftTimer - dt);
      this.shiftCooldown = Math.max(0, this.shiftCooldown - dt);

      let gearMult = 1;
      if (!inReverse && !inNeutral) {
        const gIdx = Math.max(1, Math.min(6, this.gearIndex));
        if (this.manualGear) {
          const gearTop = topKmh * GEAR_FRAC[gIdx - 1];
          const prevTop = gIdx === 1 ? 0 : topKmh * GEAR_FRAC[gIdx - 2];
          if (kmhAbs > gearTop * 1.04) gearMult = 0.06; // gentle rev limiter
          else if (gIdx >= 3 && kmhAbs < prevTop * 0.52) gearMult = 0.55; // bogging in high gear
        } else if (this.shiftCooldown <= 0 && this.speed >= -0.15) {
          if (this.gearIndex < 1) this.gearIndex = 1;
          const curTop = topKmh * GEAR_FRAC[this.gearIndex - 1];
          const prevTop = this.gearIndex === 1 ? 0 : topKmh * GEAR_FRAC[this.gearIndex - 2];
          const upshiftRatio = driveGas > 0.75 ? 0.88 : 0.74;
          const downshiftRatio = driveGas > 0.82 ? 0.78 : 0.56;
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
      }

      // Smooth clutch torque cut during gear transitions (no harsh slam or jerk!)
      const shiftTorque =
        this.shiftTimer > 0 && spec.fuelType !== 'electric'
          ? 0.28 + 0.72 * (1 - Math.sin((this.shiftTimer / 0.32) * Math.PI * 0.5))
          : 1.0;

      // Realistic gear-specific torque curve (low gears pull hard on launches & hills!)
      const GEAR_TORQUE = [1.32, 1.12, 0.98, 0.88, 0.78, 0.7];
      const activeGIdx = inReverse ? 0 : Math.max(0, Math.min(5, this.gearIndex - 1));
      const gearTorque = spec.fuelType === 'electric' ? 1.05 : GEAR_TORQUE[activeGIdx];

      if (driveGas > 0.01) {
        if (inReverse) {
          const revTop = 8.4; // ~30 km/j smooth reverse gear
          const revRatio = Math.max(0, -this.speed) / revTop;
          this.speed = Math.max(-revTop, this.speed - spec.accel * 0.82 * enginePowerFactor * driveGas * (1 - revRatio * 0.72) * dt);
        } else {
          const topRatio = Math.max(0, this.speed) / (spec.topSpeed * (1 + mods.engineLevel * 0.08));
          // Smooth heavy coach launch & gear torque curve
          const launchEase = THREE.MathUtils.clamp(0.7 + (kmhAbs / 14) * 0.3, 0.7, 1.0);
          this.speed += spec.accel * enginePowerFactor * driveGas * gearMult * gearTorque * shiftTorque * launchEase * (1 - topRatio * 0.65) * dt;
        }
        const load = 1 + Math.max(0, this.currentSlope) * 6.5;
        curFuel = Math.max(0, curFuel - spec.fuelBurnRate * driveGas * load * dt * 0.45);
        health.tempC = THREE.MathUtils.damp(health.tempC, 92 + this.currentSlope * 90 + (this.rpmRatio > 0.88 ? 18 : 0), 0.25, dt);
        health.engine = Math.max(10, health.engine - (health.tempC > 105 ? 0.22 : 0.028) * driveGas * dt);
      } else {
        health.tempC = THREE.MathUtils.damp(health.tempC, 82, 0.3, dt);
      }

      // Driver stamina drops gradually (faster at night!) & Burnout/Stress meter (inspired by KRL War)
      const isNight = this.clockHour >= 21 || this.clockHour < 5;
      if (Math.abs(this.speed) > 1.0) {
        this.save.driverEnergy = Math.max(5, this.save.driverEnergy - (isNight ? 0.42 : 0.22) * dt);
      }
      let stressRate = 0;
      if (this.trafficMode === 'padat') stressRate += 0.55;
      if (this.weather === 'storm') stressRate += 0.55;
      else if (this.weather === 'rain') stressRate += 0.25;
      if (this.stopTimeLeft <= 0) stressRate += 0.65;
      if (this.save.driverEnergy < 28) stressRate += 0.45;
      if (health.engine < 45 || health.body < 45) stressRate += 0.35;
      if (Math.abs(this.speed) < 0.8 && this.engineOn && !this.doorsOpen && this.trafficMode === 'padat') stressRate += 0.3;
      // Comfort relief from AC, TV, calm open-road cruising
      const comfortRelief = mods.acLevel * 0.16 + mods.tvLevel * 0.1 + (this.trafficMode === 'sepi' && Math.abs(this.speed) > 4 ? 0.22 : 0);
      stressRate -= comfortRelief;
      this.save.driverStress = THREE.MathUtils.clamp(this.save.driverStress + stressRate * dt, 0, 100);

      // Service Air Brake Pedal (continuous pneumatic pressure modulation + release hiss!)
      this.brakeApplied = brk > 0.08 || this.airBrake;
      if (brk > 0.08) {
        if (!this.braking) {
          this.braking = true;
          this.brakePeakPress = brk;
        } else {
          this.brakePeakPress = Math.max(this.brakePeakPress, brk);
        }
        // Gradual continuous air consumption while holding brake pedal
        this.airPressure = Math.max(0, this.airPressure - (2.4 + 2.6 * brk) * dt);
        if (Math.abs(this.speed) > 0.22) {
          const airFactor = this.airPressure > 18 ? 1.0 : 0.48;
          const wetGrip = this.weather === 'storm' ? 0.74 : this.weather === 'rain' ? 0.88 : 1.0;
          const softDecel = spec.brakePower * 0.88 * brakeFactor * wetGrip * brk * airFactor * dt;
          if (Math.abs(this.speed) <= softDecel) this.speed = 0;
          else this.speed -= Math.sign(this.speed) * softDecel;
          health.brakes = Math.max(12, health.brakes - 0.055 * brk * dt);
          if (spec.fuelType === 'electric' && this.speed > 0.3) {
            this.isRegen = true;
            curFuel = Math.min(spec.fuelCapacity, curFuel + 0.9 * brk * dt);
          }
        } else {
          this.speed = 0;
        }
      } else {
        if (this.braking) {
          // Authentic pneumatic brake release "TSSSHH!" scaled to pedal pressure
          this.audio.playAirHiss(0.06 + this.brakePeakPress * 0.09, 0.26, 2300);
          this.brakePeakPress = 0;
        }
        this.braking = false;
      }

      // Dedicated Tuas Rem Angin / Parking Brake: progressive controlled stop + solid parking hold!
      if (this.airBrake) {
        const airDecel = 5.2 * dt;
        if (Math.abs(this.speed) <= airDecel) {
          this.speed = 0;
        } else {
          this.speed -= Math.sign(this.speed) * airDecel;
          this.airPressure = Math.max(12, this.airPressure - 2.0 * dt);
        }
      } else if (this.engineOn) {
        this.airPressure = Math.min(100, this.airPressure + 7.2 * dt);
      } else {
        this.airPressure = Math.min(100, this.airPressure + 1.4 * dt);
      }

      // ON/OFF Rem Angin / Exhaust Brake (smooth progressive deceleration, never slams to a halt!)
      const retarderDecel = [0, 1.35, 2.35, 3.15][this.retarderLevel];
      const drag =
        (0.16 +
          this.speed * this.speed * 0.0024 +
          (this.retarderLevel > 0 && driveGas < 0.05 && Math.abs(this.speed) > 0.6 ? retarderDecel : 0)) *
        dt;
      if (!this.airBrake) {
        this.speed += -this.currentSlope * 5.6 * dt;
      }
      if (Math.abs(this.speed) < drag && driveGas < 0.05) this.speed = 0;
      else if (!this.airBrake) this.speed -= Math.sign(this.speed) * drag;

      if (closest.distSq > 84 && Math.abs(this.speed) > 6) {
        this.speed -= Math.sign(this.speed) * 7.5 * dt;
      }
      this.speed = THREE.MathUtils.clamp(this.speed, -8.5, spec.topSpeed * (1 + mods.engineLevel * 0.08));

      // Balanced speed-sensitive steering curve (responsive on bends, steady on highway!)
      const maxSteer = 0.62 / (1 + Math.abs(this.speed) * 0.058);
      // Tombol/keyboard (nilai penuh -1/1) diputar bertahap; setir & stik analog tetap responsif
      const steerRate = Math.abs(steerInput) === 1 && steerInput === kTurn ? 3.0 : 7.0;
      this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * maxSteer, steerRate, dt);
      const yawRate = (this.speed * Math.tan(this.steerAngle)) / spec.wheelbase;
      const yawDelta = yawRate * dt;
      this.heading += yawDelta;
      const nfx = Math.sin(this.heading);
      const nfz = Math.cos(this.heading);
      this.pos.x += nfx * this.speed * dt;
      this.pos.z += nfz * this.speed * dt;
      this.resolveWorldCollisions(nfx, nfz, health, closest);
      this.save.totalKm += (Math.abs(this.speed) * dt) / 1000;

      // Auto-canceling left & right turn signals after completing a turn
      if (this.blinker === 'left' || this.blinker === 'right') {
        const dirSign = this.blinker === 'left' ? 1 : -1; // Left = +steerAngle / +yawDelta
        if (Math.abs(this.speed) > 1.0 && this.steerAngle * dirSign > 0.13) {
          this.blinkerArmed = true;
        }
        if (this.blinkerArmed) {
          this.blinkerTurnedAccum += Math.max(0, yawDelta * dirSign);
          const straightened = Math.abs(this.steerAngle) < 0.065 && this.blinkerTurnedAccum > 0.2;
          const turnedWideAndEasing = this.blinkerTurnedAccum > 0.38 && Math.abs(this.steerAngle) < 0.12;
          const counterSteered = this.blinkerTurnedAccum > 0.14 && this.steerAngle * dirSign < -0.16;
          if (straightened || turnedWideAndEasing || counterSteered) {
            this.blinker = 'off';
            this.blinkerArmed = false;
            this.blinkerTurnedAccum = 0;
            this.blinkerPhase = false;
            this.audio.playBlinkerClick(false);
          }
        }
      }

      const rawAccel = (this.speed - oldSpeed) / Math.max(0.008, dt);
      const rawLatAccel = this.speed * yawRate;
      // Low-pass filter accelerations so frame-time jitter never rocks the bus on flat asphalt!
      this.smoothAccel = THREE.MathUtils.damp(this.smoothAccel, THREE.MathUtils.clamp(rawAccel, -12, 10), 10, dt);
      this.smoothLatAccel = THREE.MathUtils.damp(this.smoothLatAccel, THREE.MathUtils.clamp(rawLatAccel, -10, 10), 9.5, dt);
      const accel = rawAccel;
      const latAccel = rawLatAccel;

      // Terrain-driven air-ride suspension: rock-steady on smooth flat asphalt,
      // only compresses/rolls/pitches for real curbs, bridge joints, off-road terrain, slopes, braking & turns!
      const speedNorm = THREE.MathUtils.clamp(Math.abs(this.speed) / 9, 0, 1);
      const onBridgeNow = this.world.isOnBridge(closest.sample.u);
      if (this.cornerReady && onBridgeNow !== this.lastOnBridge && Math.abs(this.speed) > 1.2) {
        // Single crisp bridge expansion-joint thump
        this.suspVelY -= 0.14 * speedNorm;
        this.bodyPitchVel -= 0.035 * speedNorm * Math.sign(this.speed);
      }
      this.lastOnBridge = onBridgeNow;

      // Hill crest / dip vertical load transfer from real road slope curvature
      const roadPitchRate = THREE.MathUtils.clamp((this.roadPitch - prevRoadPitch) / Math.max(0.01, dt), -0.8, 0.8);
      if (Math.abs(this.speed) > 1.5 && Math.abs(roadPitchRate) > 0.018) {
        this.suspVelY += roadPitchRate * Math.min(1.0, Math.abs(this.speed) * 0.06) * 0.22 * dt * 12;
      }

      // Per-wheel terrain impulse & cross-axle tilt (strictly zero on flat smooth asphalt!)
      let terrainRollTarget = 0;
      let terrainPitchTarget = 0;
      if (this.cornerReady) {
        let sumDelta = 0;
        let frontDelta = 0;
        let rearDelta = 0;
        let leftDelta = 0;
        let rightDelta = 0;
        for (let ci = 0; ci < 4; ci++) {
          const latAbsC = Math.abs(cornerHits[ci].lateral);
          const dY = cornerYs[ci] - this.lastCornerY[ci];
          // Only inject bump impulses for actual surface changes (curb step or unpaved ground), never smooth asphalt slope
          let bump = 0;
          if (latAbsC > 7.68 && Math.abs(dY) > 0.008 && Math.abs(dY) < 0.35 && Math.abs(this.speed) > 0.35) {
            bump = dY * 0.75;
          }
          if (latAbsC > 11.45 && Math.abs(this.speed) > 0.4) {
            const [cx, cz] = cornerCoords[ci];
            const dirtRipple =
              (Math.sin(cx * 0.62 + cz * 0.47) * 0.55 + Math.cos(cx * 1.15 - cz * 0.89) * 0.45) * 0.022 * speedNorm;
            bump += dirtRipple;
          }
          sumDelta += bump;
          if (ci < 2) frontDelta += bump;
          else rearDelta += bump;
          if (ci === 0 || ci === 2) leftDelta += bump;
          else rightDelta += bump;
          this.lastCornerY[ci] = cornerYs[ci];
        }
        // Curb / off-road lateral tilt difference between left & right tires
        const sideDiff = ((yFL + yRL) - (yFR + yRR)) * 0.5;
        const onUnevenSurface = cornerHits.some((h) => Math.abs(h.lateral) > 7.68);
        if (onUnevenSurface) {
          terrainRollTarget = THREE.MathUtils.clamp(Math.atan2(sideDiff, halfTrack * 2) * 0.55, -0.045, 0.045);
          terrainPitchTarget = THREE.MathUtils.clamp((rearDelta - frontDelta) * 0.18, -0.025, 0.025);
        }
        this.suspVelY -= THREE.MathUtils.clamp(sumDelta * 1.45, -0.35, 0.35);
        this.bodyPitchVel += THREE.MathUtils.clamp((rearDelta - frontDelta) * 0.32, -0.14, 0.14);
        this.bodyRollVel += THREE.MathUtils.clamp((leftDelta - rightDelta) * 0.42, -0.16, 0.16);
      } else {
        for (let ci = 0; ci < 4; ci++) this.lastCornerY[ci] = cornerYs[ci];
        this.cornerReady = true;
      }

      // Firm heavy-coach air-ride target angles (dead-zone on straight cruising prevents boat sway!)
      const effLat = Math.abs(this.smoothLatAccel) < 0.45 ? 0 : this.smoothLatAccel - Math.sign(this.smoothLatAccel) * 0.45;
      const effAcc = Math.abs(this.smoothAccel) < 0.35 ? 0 : this.smoothAccel - Math.sign(this.smoothAccel) * 0.35;
      const rollTarget =
        THREE.MathUtils.clamp(-effLat * 0.0052 * Math.min(1.25, spec.maxRollFactor), -0.042, 0.042) +
        terrainRollTarget +
        (this.doorsOpen ? -0.018 : 0);
      const pitchTarget =
        THREE.MathUtils.clamp(-effAcc * 0.0036, -0.026, 0.026) +
        terrainPitchTarget;

      // Near-critically damped 2nd-order spring-dampers (crisp, planted, zero endless wobbling!)
      const dtClamped = Math.min(dt, 0.033);
      this.suspVelY += (-this.suspY * 46 - this.suspVelY * 13.5) * dtClamped;
      this.suspY = THREE.MathUtils.clamp(this.suspY + this.suspVelY * dtClamped, -0.11, 0.09);

      this.bodyRollVel += ((rollTarget - this.bodyRoll) * 44 - this.bodyRollVel * 12.8) * dtClamped;
      this.bodyRoll = THREE.MathUtils.clamp(this.bodyRoll + this.bodyRollVel * dtClamped, -0.065, 0.065);

      this.bodyPitchVel += ((pitchTarget - this.bodyPitch) * 42 - this.bodyPitchVel * 12.6) * dtClamped;
      this.bodyPitch = THREE.MathUtils.clamp(this.bodyPitch + this.bodyPitchVel * dtClamped, -0.042, 0.042);

      // Snap micro-residuals cleanly to exact zero so flat asphalt is 100% motionless
      if (Math.abs(rollTarget) < 0.0005 && Math.abs(this.bodyRoll) < 0.0004 && Math.abs(this.bodyRollVel) < 0.002) {
        this.bodyRoll = 0;
        this.bodyRollVel = 0;
      }
      if (Math.abs(pitchTarget) < 0.0005 && Math.abs(this.bodyPitch) < 0.0004 && Math.abs(this.bodyPitchVel) < 0.002) {
        this.bodyPitch = 0;
        this.bodyPitchVel = 0;
      }
      if (Math.abs(this.suspY) < 0.0005 && Math.abs(this.suspVelY) < 0.002) {
        this.suspY = 0;
        this.suspVelY = 0;
      }

      this.kneelY = THREE.MathUtils.damp(this.kneelY, this.doorsOpen ? -0.1 : 0, 4.5, dt);

      // Realistic comfort thresholds (never punish smooth turns, normal braking, or Rem Angin!)
      if (kmhAbs > 18 && !this.airBrake && (Math.abs(latAccel) > 6.8 || accel < -8.6) && this.passengers > 0 && this.harshCooldown <= 0) {
        this.chargeMoney(15000);
        this.save.totalFines += 15000;
        this.sessionFines += 15000;
        this.safetyScore = Math.max(0, this.safetyScore - 2);
        this.harshCooldown = 7.5;
        this.audio.playFineAlert();
        this.audio.playNpcReaction('warn');
        this.speakRandomNpc(NPC_BRAKE_LINES, 0.9, 1.24);
        this.toast(`Mengemudi terlalu kasar! −${formatRp(15000)}`, 'warning');
      }

      // Physically-linked damped RPM curve matched to active gear ratio (including N & R!)
      const safeG = Math.max(1, Math.min(6, this.gearIndex));
      const gTopKmh = topKmh * GEAR_FRAC[safeG - 1];
      const gBaseKmh = safeG === 1 ? 0 : topKmh * GEAR_FRAC[safeG - 2] * 0.45;
      const gRatio = THREE.MathUtils.clamp((kmhAbs - gBaseKmh) / Math.max(12, gTopKmh - gBaseKmh), 0, 1.08);
      const targetRpm = this.engineOn
        ? inNeutral
          ? THREE.MathUtils.clamp(0.15 + gas * 0.62, 0.14, 0.85)
          : inReverse || this.speed < -0.15
          ? THREE.MathUtils.clamp(0.18 + (kmhAbs / 24) * 0.56 + (gas > 0.05 ? 0.1 : 0), 0.16, 0.86)
          : THREE.MathUtils.clamp(
              0.16 + gRatio * 0.72 + (driveGas > 0.05 ? 0.08 : -0.03) - (this.shiftTimer > 0 ? 0.1 : 0),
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
          if (down > 0) {
            this.audio.playNpcReaction('alight');
            this.speakRandomNpc(NPC_ALIGHT_LINES, 0.9, 1.22);
          } else if (up > 0) {
            this.audio.playNpcReaction('board');
            this.speakRandomNpc(NPC_BOARD_LINES, 0.9, 1.22);
          }
        }
        this.stopServiceTimer += dt;
        if (this.stopServiceTimer >= 1.9) {
          this.stopServed = true;
          const up = poi.kind === 'stop' ? this.boardingCount : 0;
          const down = poi.kind === 'stop' ? this.alightingCount : 0;
          this.passengers = Math.max(0, Math.min(spec.capacity, this.passengers + up - down));
          // Base Rupiah fare scales with AKAP + TV/AC + Warung-style PO Star Rating multiplier!
          const ratingMult = getRatingFareMultiplier(this.save.poRating);
          const perPax = Math.round(
            ((this.missionMode === 'akap' ? 65000 : 12000) + mods.tvLevel * 4500 + mods.acLevel * 5500) *
              ratingMult,
          );
          const calmBonus = this.save.driverStress < 28 ? (this.missionMode === 'akap' ? 25000 : 12000) : 0;
          const totalGain = up * perPax + (this.stopTimeLeft > 0 ? (this.missionMode === 'akap' ? 95000 : 35000) : 0) + calmBonus;
          this.save.money += totalGain;
          this.save.xp += 35 + up * 8;
          this.save.totalPassengers += up;
          if (this.save.lastMissionDay !== this.save.shiftDay) {
            this.save.dailyStopsServed = 0;
            this.save.dailyPaxServed = 0;
            this.save.dailyEarnings = 0;
            this.save.claimedDailyIds = [];
            this.save.lastMissionDay = this.save.shiftDay;
          }
          if (poi.kind === 'stop') {
            this.save.dailyStopsServed += 1;
            this.save.dailyPaxServed += up;
            const ratingBoost =
              (this.safetyScore >= 85 ? 0.06 : 0.03) + (mods.acLevel > 0 ? 0.02 : 0) + (mods.tvLevel > 0 ? 0.015 : 0);
            this.save.poRating = Math.min(5, Math.round((this.save.poRating + ratingBoost) * 100) / 100);
          }
          this.save.dailyEarnings += totalGain;
          this.sessionEarnings += totalGain;
          this.sessionStops += 1;
          this.recalcLevel();
          this.audio.playFareChime();
          if (poi.kind === 'stop' && up > 0) {
            this.audio.playNpcReaction('board');
          }
          this.unlockAchievement('first_stop');
          if (this.missionMode === 'akap') this.unlockAchievement('akap_driver');
          if (this.clockHour >= 20 || this.clockHour < 5) this.unlockAchievement('night_owl');
          if (this.save.totalPassengers >= 50) this.unlockAchievement('pax_50');

          const servedName = poi.name;
          const servedKind = poi.kind;
          if (this.shiftStage === 'duty' && servedKind === 'stop') {
            this.piketStopsDone += 1;
            if (this.piketStopsDone >= this.dailyPiket.stopsGoal) {
              this.shiftStage = 'done';
              this.toast('Target piket tercapai! Ceklok Out di Pool untuk ambil gaji.', 'success');
              this.navVoice.speak('Target piket hari ini selesai. Silakan ceklok keluar untuk menerima gaji.');
            }
          }
          this.advanceToNextPoi();
          persistSaveData(this.save);
          this.onSaveChange({ ...this.save });
          if (this.shiftStage !== 'done') {
            this.toast(
              servedKind === 'stop'
                ? `${up} naik, ${down} turun (+${formatRp(totalGain)})${calmBonus > 0 ? ' · Bonus Tenang!' : ''}`
                : `Check-in ${servedName}! Lanjut ke halte berikutnya`,
              'success',
            );
          }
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
    this.bus.root.rotation.order = 'YXZ';
    // Pitch root around rear axle (z=0) so BOTH front & rear wheels sit flush on every slope!
    this.bus.root.rotation.set(this.roadPitch, this.heading, 0);
    // Body moves strictly from terrain-driven air suspension & kneeling (zero fake idle/damage wobble on flat roads!)
    this.bus.body.rotation.order = 'YXZ';
    this.bus.body.rotation.set(this.bodyPitch, 0, this.bodyRoll);
    this.bus.body.position.y = this.kneelY + this.suspY;

    // Compute rear exhaust/engine world position accurately (supports slopes & articulated trailer rear)
    const rearRef = this.bus.trailerRoot && spec.trailerLength ? this.bus.trailerRoot : this.bus.root;
    const rearYaw = this.bus.trailerRoot && spec.trailerLength ? this.trailerHeading : this.heading;
    const rfx = Math.sin(rearYaw);
    const rfz = Math.cos(rearYaw);

    // Visible rear engine-bay smoke when engine is damaged (real buses are rear-engine!)
    if (health.engine < 60 && (this.engineOn || this.mode === 'playing')) {
      this.damageSmokeAccum += dt;
      const dInterval = health.engine < 35 ? 0.085 : 0.16;
      if (this.damageSmokeAccum >= dInterval) {
        this.damageSmokeAccum = 0;
        _v1.set(
          (Math.random() - 0.5) * (spec.width * 0.58),
          1.12,
          this.bus.exhaustLocalPos.z + 0.1,
        ).applyEuler(rearRef.rotation).add(rearRef.position);
        const driftBack = Math.max(0.55, Math.abs(this.speed) * 0.18);
        this.spawnPuff(
          _v1.x,
          _v1.y,
          _v1.z,
          -rfx * driftBack + (Math.random() - 0.5) * 0.6,
          1.25 + Math.random() * 0.6,
          -rfz * driftBack + (Math.random() - 0.5) * 0.6,
          health.engine < 35 ? '#1e293b' : '#cbd5e1',
          1.15,
          0.62,
          2.6,
          health.engine < 35 ? 0.52 : 0.34,
        );
      }
    }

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
        _v1.copy(this.bus.exhaustLocalPos).applyEuler(rearRef.rotation).add(rearRef.position);
        const kick = Math.max(0.8, Math.abs(this.speed) * 0.22);
        this.spawnPuff(
          _v1.x,
          _v1.y + 0.04,
          _v1.z,
          -rfx * kick + (Math.random() - 0.5) * 0.45,
          0.55 + Math.random() * 0.35,
          -rfz * kick + (Math.random() - 0.5) * 0.45,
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
    this.bus.steeringWheel.rotation.z = -this.steerAngle * 10;

    // Animated 3D interior levers & all 3 floor pedals (Kopling, Rem, Gas)
    this.bus.airBrakeLever.rotation.x = THREE.MathUtils.damp(
      this.bus.airBrakeLever.rotation.x,
      this.airBrake ? -0.6 : 0.16,
      14,
      dt,
    );
    this.bus.retarderLever.rotation.x = THREE.MathUtils.damp(
      this.bus.retarderLever.rotation.x,
      this.retarderLevel > 0 ? 0.18 + this.retarderLevel * 0.14 : -0.18,
      14,
      dt,
    );
    const inRevNow = this.manualGear ? this.gearIndex === -1 : this.autoDriveMode === 'R';
    const inNeuNow = this.manualGear ? this.gearIndex === 0 : this.autoDriveMode === 'N';
    const leverTargetX = inRevNow ? -0.32 : inNeuNow ? 0 : this.gearIndex % 2 === 1 ? 0.28 : -0.26;
    const leverTargetZ = inRevNow ? -0.2 : inNeuNow ? 0 : this.gearIndex <= 2 ? 0.14 : this.gearIndex >= 5 ? -0.14 : 0;
    this.bus.gearLever.rotation.x = THREE.MathUtils.damp(this.bus.gearLever.rotation.x, leverTargetX, 12, dt);
    this.bus.gearLever.rotation.z = THREE.MathUtils.damp(this.bus.gearLever.rotation.z, leverTargetZ, 12, dt);

    const clutchTarget = this.shiftTimer > 0 || (this.manualGear && inNeuNow && Math.abs(this.speed) < 0.8) ? 1 : 0;
    this.clutchPress = THREE.MathUtils.damp(this.clutchPress, clutchTarget, 14, dt);
    this.bus.clutchPedalMesh.rotation.x = 0.46 + this.clutchPress * 0.34;
    this.bus.gasPedalMesh.rotation.x = 0.52 + this.gasPedal * 0.34;
    this.bus.brakePedalMesh.rotation.x = 0.48 + this.brakePedal * 0.36;

    // Animated Strobe LED Mod!
    if (mods.strobeLed) {
      const idxWave = Math.floor(this.worldTime * 10) % 6;
      this.bus.strobeMeshes.forEach((sm, i) => {
        (sm.material as THREE.MeshBasicMaterial).color.set(
          i === idxWave || i === (idxWave + 3) % 6 ? '#ffffff' : i % 2 === 0 ? '#0284c7' : '#ef4444',
        );
      });
    }

    // Multi-stage Wiper stalk (OFF / INT / LOW / HIGH)
    if (this.wiperMode !== 'off') {
      if (this.wiperMode === 'int' && this.wiperPauseTimer > 0) {
        this.wiperPauseTimer = Math.max(0, this.wiperPauseTimer - dt);
        this.bus.wiperL.rotation.z = THREE.MathUtils.damp(this.bus.wiperL.rotation.z, -0.82, 8, dt);
        this.bus.wiperR.rotation.z = THREE.MathUtils.damp(this.bus.wiperR.rotation.z, -0.82, 8, dt);
      } else {
        const wSpeed = this.wiperMode === 'high' ? 7.2 : this.wiperMode === 'low' ? 4.8 : 3.6;
        const prevPhase = this.wiperPhase;
        this.wiperPhase += dt * wSpeed;
        const sweep = Math.sin(this.wiperPhase - Math.PI * 0.5) * 0.85;
        this.bus.wiperL.rotation.z = sweep;
        this.bus.wiperR.rotation.z = sweep;
        if (Math.sign(sweep) !== this.wiperLastSide && Math.sign(sweep) !== 0 && this.mode === 'playing') {
          this.wiperLastSide = Math.sign(sweep);
          this.audio.playWiperSwish();
        }
        if (this.wiperMode === 'int' && Math.floor(prevPhase / (Math.PI * 2)) !== Math.floor(this.wiperPhase / (Math.PI * 2))) {
          this.wiperPauseTimer = 1.65;
        }
      }
    } else {
      this.bus.wiperL.rotation.z = THREE.MathUtils.damp(this.bus.wiperL.rotation.z, -0.82, 5, dt);
      this.bus.wiperR.rotation.z = THREE.MathUtils.damp(this.bus.wiperR.rotation.z, -0.82, 5, dt);
    }

    // Multi-stage Lights (OFF / PARKING / LOW / HIGH + High-Beam Flash + Cabin Dome Light)
    const bodyFlicker = health.body < 55 && Math.sin(this.worldTime * 37) > 0.72;
    const isHigh = this.lightMode === 'high' || this.highBeamFlash;
    const isParking = this.lightMode !== 'off' || this.highBeamFlash;
    this.bus.headlightMeshes.forEach((m, idx) => {
      const deadSide = bodyFlicker && idx === 0;
      const mat = m.material as THREE.MeshBasicMaterial;
      if (isHigh && !deadSide) mat.color.setRGB(3.1, 3.05, 2.7);
      else if (this.headlightsActive && !deadSide) mat.color.setRGB(2.4, 2.1, 1.35);
      else mat.color.set('#475569');
    });
    this.bus.parkingLightMeshes.forEach((m, idx) => {
      const mat = m.material as THREE.MeshBasicMaterial;
      if (isParking) {
        if (idx % 2 === 0) mat.color.setRGB(1.85, 1.9, 2.0);
        else mat.color.setRGB(2.1, 1.7, 0.55);
      } else {
        mat.color.set('#475569');
      }
    });
    const spotPower = isHigh ? 118 : this.lightMode === 'low' ? 58 : 0;
    const spotDist = isHigh ? 135 : 78;
    const spotAngle = isHigh ? 0.72 : 0.6;
    this.bus.spotLeft.intensity = !bodyFlicker ? spotPower : 0;
    this.bus.spotRight.intensity = spotPower;
    this.bus.spotLeft.distance = spotDist;
    this.bus.spotRight.distance = spotDist;
    this.bus.spotLeft.angle = spotAngle;
    this.bus.spotRight.angle = spotAngle;
    // Soft-edge volumetric headlight cones (brighter at night, fog & rain!)
    const beamVis = this.headlightsActive && (this.lastAtmosphereFactor > 0.1 || isHigh);
    this.bus.beamLeft.visible = beamVis && !bodyFlicker;
    this.bus.beamRight.visible = beamVis;
    const beamScaleZ = isHigh ? 1.48 : 1.0;
    const beamScaleXY = isHigh ? 1.28 : 1.0;
    this.bus.beamLeft.scale.set(beamScaleXY, beamScaleXY, beamScaleZ);
    this.bus.beamRight.scale.set(beamScaleXY, beamScaleXY, beamScaleZ);
    this.bus.beamMaterial.uniforms.uTime.value = this.worldTime;
    const targetBeamIntensity = beamVis
      ? (isHigh ? 0.24 : 0.15) * (0.42 + this.lastAtmosphereFactor * 0.78)
      : 0;
    this.bus.beamMaterial.uniforms.uIntensity.value = THREE.MathUtils.damp(
      this.bus.beamMaterial.uniforms.uIntensity.value,
      targetBeamIntensity,
      8.0,
      dt,
    );
    this.bus.beamMaterial.uniforms.uColor.value.set(isHigh ? '#fff9e6' : '#ffefc0');
    this.bus.cabinLight.intensity = this.cabinLight ? 6.5 : 0;

    this.bus.brakeMeshes.forEach((m) => {
      const mat = m.material as THREE.MeshBasicMaterial;
      if (this.brakeApplied || this.doorsOpen) mat.color.setRGB(3.0, 0.28, 0.22);
      else if (isParking) mat.color.setRGB(1.45, 0.14, 0.12);
      else mat.color.set('#551111');
    });
    const leftOn = (this.blinker === 'left' || this.blinker === 'hazard') && this.blinkerPhase;
    const rightOn = (this.blinker === 'right' || this.blinker === 'hazard') && this.blinkerPhase;
    this.bus.leftBlinkers.forEach((m) => {
      const mat = m.material as THREE.MeshBasicMaterial;
      if (leftOn) mat.color.setRGB(2.6, 1.4, 0.18);
      else mat.color.set('#451a03');
    });
    this.bus.rightBlinkers.forEach((m) => {
      const mat = m.material as THREE.MeshBasicMaterial;
      if (rightOn) mat.color.setRGB(2.6, 1.4, 0.18);
      else mat.color.set('#451a03');
    });

    this.syncTrailerTransform(dt);
    const closestNav = this.world.findClosest(this.pos.x, this.pos.z, this.pos.y);
    this.updateNavChevrons(closestNav.sample.u, dt);
    this.streamAccum += dt;
    if (this.streamAccum >= 0.18) {
      this.streamAccum = 0;
      this.world.updateStreaming(this.pos.x, this.pos.z);
    }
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
    const isInReverseGear = this.mode === 'playing' && (this.manualGear ? this.gearIndex === -1 : this.autoDriveMode === 'R');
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
      isInReverseGear,
      this.retarderLevel > 0,
    );

    // Lively Riau traffic soundscape, city ambience, and NPC crowd/passenger voices
    let crowdNear = this.passengers > 0 ? Math.min(0.45, this.passengers / 38) : 0;
    const activePoi = this.world.pois[this.nextPoiIdx];
    if (activePoi) {
      const pd = Math.hypot(this.pos.x - activePoi.stopPos.x, this.pos.z - activePoi.stopPos.z);
      if (pd < 28) {
        crowdNear = Math.max(crowdNear, (1 - pd / 28) * 0.95);
      }
    }
    if (this.nearestWalkerDist < 24) {
      crowdNear = Math.max(crowdNear, (1 - this.nearestWalkerDist / 24) * 0.55);
    }
    if (this.mode === 'playing' && this.passengers >= 3 && Math.abs(this.speed) > 3.5) {
      this.npcCruiseTimer -= dt;
      if (this.npcCruiseTimer <= 0) {
        this.npcCruiseTimer = 26 + Math.random() * 20;
        this.speakRandomNpc(NPC_CRUISE_LINES, 0.9, 1.24);
      }
    }
    this.audio.updateWorldAmbience(
      {
        isPlaying: this.mode === 'playing',
        trafficDensity: this.trafficMode === 'sepi' ? 0.35 : this.trafficMode === 'padat' ? 1.9 : 1.0,
        isNight: this.clockHour >= 20 || this.clockHour < 5,
        carDist: this.nearestCarDist,
        carSpeed: this.nearestCarSpeed,
        motoDist: this.nearestMotoDist,
        motoSpeed: this.nearestMotoSpeed,
        truckDist: this.nearestTruckDist,
        truckSpeed: this.nearestTruckSpeed,
        crowdNear,
      },
      dt,
    );

    const isCockpit = this.mode === 'playing' && (this.cameraView === 1 || this.cameraView === 4);
    this.bus.extGroup.visible = !isCockpit;
    this.bus.cabGroup.visible = isCockpit;
    this.bus.root.updateMatrixWorld(true);

    // Refresh live Digital Instrument Cluster, Angled Multimedia Tablet & Cabin TV (~10 Hz)
    if (isCockpit) {
      this.cockpitDisplayAccum += dt;
      if (this.cockpitDisplayAccum >= 0.1) {
        this.cockpitDisplayAccum = 0;
        const hh = Math.floor(((this.clockHour % 24) + 24) % 24);
        const mm = Math.floor((this.clockHour - Math.floor(this.clockHour)) * 60);
        const activePoiObj = this.world.pois[this.nextPoiIdx];
        const poiDistM = activePoiObj
          ? Math.hypot(this.pos.x - activePoiObj.stopPos.x, this.pos.z - activePoiObj.stopPos.z)
          : 0;
        const curFuelPct = (Math.max(0, this.save.busFuel[spec.id] ?? spec.fuelCapacity) / spec.fuelCapacity) * 100;
        const trackMeta = MUSIC_TRACKS.find((t) => t.id === (this.save.preferences.audio?.musicTrack ?? 'melayu'));
        const curStreet = getStreetNameAtU(
          this.world.route,
          this.world.findClosest(this.pos.x, this.pos.z, this.pos.y).sample.u,
        );
        this.bus.updateCockpitDisplays({
          speedKmh: Math.abs(this.speed) * 3.6,
          rpmRatio: this.engineOn ? this.rpmRatio : 0.05,
          gearLabel: this.manualGear
            ? this.gearIndex === -1
              ? 'R'
              : this.gearIndex === 0
              ? 'N'
              : String(this.gearIndex)
            : this.autoDriveMode,
          fuelPct: curFuelPct,
          airBar: 4.5 + (this.airPressure / 100) * 5.2,
          blinker: this.blinker,
          headlights: this.headlightsActive,
          airBrake: this.airBrake,
          retarderOn: this.retarderLevel > 0,
          doorsOpen: this.doorsOpen,
          clockStr: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
          poiName: activePoiObj?.name ?? 'Terminal',
          poiDistM,
          streetName: curStreet,
          musicOn: this.save.preferences.audio?.musicOn ?? false,
          musicLabel: trackMeta?.label ?? 'Zapin Melayu',
          tvOn: this.tvOn,
          acLevel: mods.acLevel,
          timeSec: this.worldTime,
        });
      }
    }

    const midX = this.pos.x + fx * this.bus.midOffsetZ;
    const midZ = this.pos.z + fz * this.bus.midOffsetZ;
    const shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.45 : 0;
    const shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 0.35 : 0;

    const camIdleMs = performance.now() - this.camLastDragAt;
    const isDraggingCam = this.camPointers.size > 0;

    if (this.mode === 'title') {
      if (!isDraggingCam && camIdleMs > 2800) this.titleOrbit += dt * 0.16;
      const dist = (spec.type === 'articulated' ? 21 : 16.5) * this.camZoom;
      const h = 5.2 + Math.sin(this.camPitchOffset) * dist * 0.52;
      _camGoal.set(midX + Math.sin(this.titleOrbit) * dist, this.pos.y + Math.max(1.8, h), midZ + Math.cos(this.titleOrbit) * dist);
      _lookGoal.set(midX, this.pos.y + 1.8, midZ);
      this.camera.position.lerp(_camGoal, 1 - Math.exp(-5.5 * dt));
      _lookCur.lerp(_lookGoal, 1 - Math.exp(-7 * dt));
      this.camera.lookAt(_lookCur);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 3.5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.mode === 'garage') {
      if (!isDraggingCam && camIdleMs > 3200) this.garageOrbit += dt * 0.34;
      const dist = (spec.type === 'articulated' ? 20.5 : spec.type === 'doubledecker' ? 16 : 14.5) * this.camZoom;
      const h = 3.8 + Math.sin(this.camPitchOffset) * dist * 0.55;
      _camGoal.set(midX + Math.sin(this.garageOrbit) * dist, this.pos.y + Math.max(1.6, h), midZ + Math.cos(this.garageOrbit) * dist);
      _lookGoal.set(midX, this.pos.y + 1.75, midZ);
      this.camera.position.lerp(_camGoal, 1 - Math.exp(-6.5 * dt));
      _lookCur.lerp(_lookGoal, 1 - Math.exp(-8 * dt));
      this.camera.lookAt(_lookCur);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 50, 3.5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraView === 0) {
      // Gently re-center behind bus only after idling >4.5s while cruising forward
      if (!isDraggingCam && camIdleMs > 4500 && this.speed > 5.0) {
        this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 1.5, dt);
        this.camPitchOffset = THREE.MathUtils.damp(this.camPitchOffset, 0, 1.4, dt);
      }
      const followDist = (spec.type === 'articulated' ? 20 : spec.length + 7.5) * this.camZoom;
      const baseH = spec.type === 'doubledecker' ? 8.2 : 6.4;
      const followH = Math.max(1.9, baseH + Math.sin(this.camPitchOffset) * followDist * 0.65);
      const totalYaw = this.heading + this.camYawOffset;
      const cFx = Math.sin(totalYaw);
      const cFz = Math.cos(totalYaw);
      _camGoal.set(midX - cFx * followDist + shakeX, this.pos.y + followH + shakeY, midZ - cFz * followDist);
      _lookGoal.set(midX + fx * 3.5 + cFx * 4.5, this.pos.y + 2.1, midZ + fz * 3.5 + cFz * 4.5);
      this.camera.position.lerp(_camGoal, 1 - Math.exp(-(isDraggingCam ? 16 : 7.5) * dt));
      _lookCur.lerp(_lookGoal, 1 - Math.exp(-(isDraggingCam ? 18 : 9.5) * dt));
      this.camera.lookAt(_lookCur);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 62 + Math.min(10, Math.abs(this.speed) * 0.45), 4.5, dt);
      this.camera.updateProjectionMatrix();
    } else if (this.cameraView === 1 || this.cameraView === 4) {
      const isFullCabin = this.cameraView === 4;
      // Full Cabin Interior view pulls back slightly with wide FOV to showcase tablet, wheel, levers, pedals & aisle!
      const baseEyeX = isFullCabin ? 0.22 : 0.62;
      const baseEyeY = isFullCabin
        ? spec.type === 'doubledecker' ? 2.52 : 2.42
        : spec.type === 'doubledecker' ? 2.58 : 2.48;
      const baseEyeZ = isFullCabin ? this.bus.frontOffsetZ - 2.68 : this.bus.frontOffsetZ - 1.72;
      _v1.set(baseEyeX, baseEyeY + this.kneelY + this.suspY * 0.45, baseEyeZ);
      this.bus.root.localToWorld(_v1);
      const lookDist = isFullCabin ? 9 : 14;
      const defaultPitch = isFullCabin ? -0.22 : -0.02;
      const effPitch = this.camPitchOffset + defaultPitch;
      const lx = Math.sin(this.camYawOffset) * Math.cos(effPitch) * lookDist;
      const ly = Math.sin(effPitch) * lookDist;
      const lz = Math.cos(this.camYawOffset) * Math.cos(effPitch) * lookDist;
      _v2.set(
        (isFullCabin ? 0.44 : 0.58) - lx,
        baseEyeY - 0.14 + this.kneelY + this.suspY * 0.35 + ly - this.bodyPitch * 4.5,
        baseEyeZ + lz,
      );
      this.bus.root.localToWorld(_v2);
      this.camera.position.lerp(_v1, 1 - Math.exp(-12 * dt));
      this.camera.position.x += shakeX * 0.25;
      this.camera.position.y += shakeY * 0.25;
      this.camera.lookAt(_v2);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, isFullCabin ? 82 : 74, 8, dt);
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
      const dist = 7.6 * this.camZoom;
      const dYaw = this.camYawOffset;
      const dH = Math.max(1.5, 3.6 + Math.sin(this.camPitchOffset) * dist * 0.6);
      _v1.set(-5.8 * Math.cos(dYaw) * this.camZoom, dH, this.bus.frontOffsetZ + 4.8 * Math.cos(dYaw) * this.camZoom - Math.sin(dYaw) * dist);
      this.bus.body.localToWorld(_v1);
      _v2.set(-1.1, 1.4, this.bus.frontOffsetZ - 1.8);
      this.bus.body.localToWorld(_v2);
      this.camera.position.lerp(_v1, 1 - Math.exp(-(isDraggingCam ? 16 : 7) * dt));
      this.camera.lookAt(_v2);
    } else {
      if (!isDraggingCam && camIdleMs > 3800) this.orbitAngle += dt * 0.3;
      const dist = (spec.type === 'articulated' ? 21 : 16) * this.camZoom;
      const h = Math.max(1.8, 5.6 + Math.sin(this.camPitchOffset) * dist * 0.62);
      _camGoal.set(midX + Math.sin(this.orbitAngle) * dist, this.pos.y + h, midZ + Math.cos(this.orbitAngle) * dist);
      this.camera.position.lerp(_camGoal, 1 - Math.exp(-(isDraggingCam ? 16 : 7) * dt));
      this.camera.lookAt(midX, this.pos.y + 2.0, midZ);
    }

    if (this.postFx) this.postFx.render();
    else this.renderer.render(this.scene, this.camera);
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

    // Branching side streets (jalan kecil) & narrow gang alleys
    for (const br of this.world.roadBranches) {
      ctx.strokeStyle = br.kind === 'gang' ? 'rgba(148,163,184,0.45)' : 'rgba(203,213,225,0.68)';
      ctx.lineWidth = br.kind === 'gang' ? 1.15 : 2.1;
      ctx.beginPath();
      ctx.moveTo(tx(br.x1), tz(br.z1));
      ctx.lineTo(tx(br.x2), tz(br.z2));
      ctx.stroke();
    }

    // Main road polyline
    ctx.strokeStyle = this.missionMode === 'akap' ? '#f59e0b' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= this.world.sampleCount; i += 4) {
      const p = this.world.samples[i % this.world.sampleCount].point;
      if (i === 0) ctx.moveTo(tx(p.x), tz(p.z));
      else ctx.lineTo(tx(p.x), tz(p.z));
    }
    ctx.stroke();

    // Highlight elevated Flyover stretches cleanly on mini-map
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    let inFly = false;
    for (let i = 0; i <= this.world.sampleCount; i += 3) {
      const idx = i % this.world.sampleCount;
      const fly = this.world.isOnFlyover(idx / this.world.sampleCount);
      const p = this.world.samples[idx].point;
      if (fly) {
        if (!inFly) ctx.moveTo(tx(p.x), tz(p.z));
        else ctx.lineTo(tx(p.x), tz(p.z));
        inFly = true;
      } else {
        inFly = false;
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Gerbang Tol plazas (emerald 'T' badges)
    for (const gate of this.world.tollGates) {
      const gx = tx(gate.worldPos.x);
      const gz = tz(gate.worldPos.z);
      ctx.fillStyle = '#059669';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.2;
      ctx.fillRect(gx - 5, gz - 5, 10, 10);
      ctx.strokeRect(gx - 5, gz - 5, 10, 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 7.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('T', gx, gz + 0.5);
    }

    // Iconic Riau monuments & government offices (gold/emerald diamonds)
    for (const lm of this.world.landmarks) {
      const lx = tx(lm.x);
      const lz = tz(lm.z);
      ctx.fillStyle = lm.color;
      ctx.beginPath();
      ctx.moveTo(lx, lz - 3.6);
      ctx.lineTo(lx + 3.2, lz);
      ctx.lineTo(lx, lz + 3.6);
      ctx.lineTo(lx - 3.2, lz);
      ctx.closePath();
      ctx.fill();
    }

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

    // Live NPC Colleague PO Riau Buses on Mini-Map radar!
    let closestNpcDist = 42;
    let closestNpcLabel = '';
    this.cars.forEach((c) => {
      if (!c.active || !c.isNpcBus) return;
      const nx = c.group.position.x;
      const nz = c.group.position.z;
      const d = Math.hypot(nx - this.pos.x, nz - this.pos.z);
      if (d < closestNpcDist) {
        closestNpcDist = d;
        closestNpcLabel = `${c.npcName ?? 'Rekan'} · ${c.npcPo ?? 'PO Riau'}`;
      }
      ctx.fillStyle = c.npcAccent ?? '#2dd4bf';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(tx(nx), tz(nz), 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    this.nearbyNpcName = closestNpcLabel;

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

    const closest = this.world.findClosest(this.pos.x, this.pos.z, this.pos.y);
    const poi = this.world.pois[this.nextPoiIdx];
    const poiDist = Math.hypot(mx - poi.stopPos.x, mz - poi.stopPos.z);
    let bearing = Math.atan2(poi.stopPos.x - mx, poi.stopPos.z - mz) - this.heading;
    bearing = Math.atan2(Math.sin(bearing), Math.cos(bearing));
    this.updateNavigationGuidance(closest.sample.u, closest.distSq > 84, poi, poiDist);

    const spbuInfo = this.getNearestSpbu();
    const atSpbu = spbuInfo.dist < 14;
    const atPool = this.world.pois.some((p) => p.kind === 'pool' && Math.hypot(mx - p.stopPos.x, mz - p.stopPos.z) < 14);
    const atRm = this.world.pois.some((p) => p.kind === 'rm' && Math.hypot(mx - p.stopPos.x, mz - p.stopPos.z) < 14);

    const curFuel = this.save.busFuel[spec.id] ?? spec.fuelCapacity;
    const kmh = Math.round(Math.abs(this.speed) * 3.6);
    const gearLabel =
      !this.engineOn && kmh < 1
        ? 'OFF'
        : this.manualGear
        ? this.gearIndex === -1
          ? 'R'
          : this.gearIndex === 0
          ? 'N'
          : `M${this.gearIndex}`
        : this.autoDriveMode === 'R'
        ? 'R'
        : this.autoDriveMode === 'N'
        ? 'N'
        : kmh < 1
        ? 'D'
        : `D${Math.max(1, this.gearIndex)}`;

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
      gearIndex: this.gearIndex,
      autoDriveMode: this.autoDriveMode,
      manualGear: this.manualGear,
      transmissionType: this.manualGear ? 'manual' : 'automatic',
      airBrake: this.airBrake,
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
      driverStress: Math.round(this.save.driverStress),
      shiftDay: this.dailyPiket.day,
      shiftStage: this.shiftStage,
      piketStopsDone: this.piketStopsDone,
      piketStopsGoal: this.dailyPiket.stopsGoal,
      piketRouteId: this.dailyPiket.routeId,
      piketRouteTitle: this.dailyPiket.routeTitle,
      piketRouteRegion: this.dailyPiket.routeRegion,
      piketRouteMode: this.dailyPiket.mode,
      ceklokTime: this.ceklokTime,
      npcBusCount: this.npcBusCount,
      nearbyNpcName: this.nearbyNpcName,
      poRating: Math.round(this.save.poRating * 10) / 10,
      ...(() => {
        const ms = evaluateMissions(this.save, {
          safetyScore: this.safetyScore,
          bodyHealth: health.body,
          routeTitle: this.world.route.title,
        });
        const claimable = ms.filter((x) => x.claimable).length;
        const active = ms.find((x) => !x.claimed) ?? ms[0];
        const prog = active
          ? active.metric === 'dailyEarnings'
            ? `${formatRp(active.current)}/${formatRp(active.target)}`
            : `${active.current}/${active.target}`
          : '';
        return {
          claimableMissions: claimable,
          activeMissionTitle: active ? active.title : '',
          activeMissionProgress: prog,
        };
      })(),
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
      routeId: this.world.route.id,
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
      retarderLevel: this.retarderLevel,
      blinker: this.blinker,
      blinkerOn: this.blinkerPhase,
      headlights: this.headlightsActive,
      lightMode: this.lightMode,
      highBeamFlash: this.highBeamFlash,
      cabinLight: this.cabinLight,
      wipers: this.wipersOn,
      wiperMode: this.wiperMode,
      strobeLed: mods.strobeLed,
      hornActive: this.hornActive,
      gasPedal: this.gasPedal,
      brakePedal: this.brakePedal,
      reverseAlert: this.manualGear ? this.gearIndex === -1 : this.autoDriveMode === 'R',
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
      navAction: this.navAction,
      navInstruction: this.navInstruction,
      navDistanceM: this.navDistanceM,
      navTargetStreet: this.navTargetStreet,
      navVoiceEnabled: this.navVoice.isEnabled(),
      tvOn: this.tvOn,
      musicOn: this.save.preferences.audio?.musicOn ?? false,
      airServiceBrakeOn: this.retarderLevel > 0,
      shiftCloseDue: this.shiftCloseDue,
      overtimeActive: this.overtimeActive,
      cheatUnlimitedMoney: this.isUnlimitedMoney,
      audioMixer: this.save.preferences.audio ?? { ...DEFAULT_AUDIO_MIXER },
    });
  }

  public toggleNavVoice(): void {
    this.audio.unlock();
    this.navVoice.unlock();
    const enabled = this.navVoice.toggle();
    if (enabled) {
      this.audio.playNavChime();
      this.navVoice.speak('Asisten suara navigasi aktif.', true);
      this.toast('Asisten suara navigasi: AKTIF', 'success');
    } else {
      this.toast('Asisten suara navigasi: NONAKTIF', 'info');
    }
    this.emitHud();
  }

  private buildNavChevrons(): void {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 128, 128);
      ctx.shadowColor = '#10b981';
      ctx.shadowBlur = 18;
      // Sleek double chevron pointing toward +Y in UV (mapped to forward along road tangent)
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(64, 18);
      ctx.lineTo(110, 62);
      ctx.lineTo(92, 62);
      ctx.lineTo(64, 34);
      ctx.lineTo(36, 62);
      ctx.lineTo(18, 62);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(167, 243, 208, 0.72)';
      ctx.beginPath();
      ctx.moveTo(64, 58);
      ctx.lineTo(100, 92);
      ctx.lineTo(84, 92);
      ctx.lineTo(64, 72);
      ctx.lineTo(44, 92);
      ctx.lineTo(28, 92);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(3.4, 3.6);
    geo.rotateX(-Math.PI / 2);
    // Point texture tip toward local +Z (so rotation.y = sample.yaw aligns arrow forward)
    geo.rotateY(Math.PI);

    this.navChevrons = [];
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 3;
      mesh.visible = false;
      this.scene.add(mesh);
      this.navChevrons.push(mesh);
    }
  }

  private updateNavChevrons(playerU: number, dt: number): void {
    if (this.navChevrons.length === 0) return;
    if (this.mode !== 'playing') {
      for (const m of this.navChevrons) m.visible = false;
      return;
    }
    this.navAnimPhase += dt * 2.4;
    const roadLen = Math.max(200, this.world.roadLength);
    const activePoi = this.world.pois[this.nextPoiIdx];
    const distToPoiU = ((activePoi.u - playerU) + 1) % 1;
    const distToPoiM = distToPoiU * roadLen;

    for (let i = 0; i < this.navChevrons.length; i++) {
      const m = this.navChevrons[i];
      const offsetM = 11 + i * 10.5;
      if (offsetM > Math.max(18, distToPoiM - 3)) {
        m.visible = false;
        continue;
      }
      const u = (playerU + offsetM / roadLen) % 1;
      const s = this.world.sampleAt(u);
      // Place chevrons centered along player's forward lane (+right * 2.1m matching right-side drive)
      m.position.set(
        s.point.x + s.right.x * 2.0,
        s.point.y + ROAD_DECK_Y + 0.09,
        s.point.z + s.right.z * 2.0,
      );
      m.rotation.order = 'YXZ';
      m.rotation.set(-Math.atan(s.slope), s.yaw, 0);
      const wave = Math.sin(this.navAnimPhase - i * 0.75) * 0.5 + 0.5;
      const fade = 1 - i / (this.navChevrons.length + 0.8);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0.14, (0.28 + wave * 0.56) * fade);
      m.visible = true;
    }
  }

  private updateNavigationGuidance(
    playerU: number,
    offRoad: boolean,
    poi: PoiNode,
    poiDist: number,
  ): void {
    const roadLen = Math.max(200, this.world.roadLength);
    const now = performance.now();

    if (offRoad && this.mode === 'playing' && now - this.lastNavOffRoadAt > 14000) {
      this.lastNavOffRoadAt = now;
      if (this.navVoice.isEnabled() && now - this.lastNavChimeAt > 3500) {
        this.audio.playNavChime();
        this.lastNavChimeAt = now;
      }
      this.navVoice.speak('Anda keluar jalur. Ikuti panah hijau untuk kembali ke jalan utama.');
    }

    // 1. Check approaching target stop / terminal / SPBU / RM
    const alongDistU = ((poi.u - playerU) + 1) % 1;
    const alongDistM = alongDistU * roadLen;
    if (poiDist < 78 || alongDistM < 65) {
      this.navAction = 'arrive';
      this.navDistanceM = Math.max(5, Math.round(poiDist / 5) * 5);
      this.navInstruction = `Di depan: ${poi.name}`;
      this.navTargetStreet = poi.kind === 'stop' ? 'Siap berhenti & buka pintu' : poi.region;

      const arriveKey = `arrive-${poi.index}`;
      if (this.mode === 'playing' && poiDist < 72 && this.lastNavVoiceKey !== arriveKey) {
        this.lastNavVoiceKey = arriveKey;
        if (this.navVoice.isEnabled()) {
          this.audio.playNavChime();
          this.lastNavChimeAt = now;
        }
        const verb =
          poi.kind === 'stop'
            ? `Di depan, berhenti di ${poi.name} dan buka pintu.`
            : poi.kind === 'spbu'
            ? `Di depan, ${poi.name} untuk isi bahan bakar atau perbaikan.`
            : `Di depan, ${poi.name}.`;
        this.navVoice.speak(verb);
      }
      return;
    }

    // 2. Scan road spline ahead (20m..155m) to find the strongest upcoming bend/turn
    const curSample = this.world.sampleAt(playerU);
    let bestAngle = 0;
    let bestDistM = 0;
    let bestStreet = getStreetNameAtU(this.world.route, playerU);

    for (let d = 24; d <= 155; d += 12) {
      const lookU = (playerU + d / roadLen) % 1;
      const ahead = this.world.sampleAt(lookU);
      const diff = Math.atan2(Math.sin(ahead.yaw - curSample.yaw), Math.cos(ahead.yaw - curSample.yaw));
      if (Math.abs(diff) > Math.abs(bestAngle)) {
        bestAngle = diff;
        bestDistM = d;
        bestStreet = getStreetNameAtU(this.world.route, lookU);
      }
      // Also detect cumulative turn compared to mid-look
      if (Math.abs(bestAngle) > 0.62 && d >= bestDistM + 12) break;
    }

    const absRad = Math.abs(bestAngle);
    let action: NavAction = 'straight';
    let label = 'Lurus terus';
    let spokenVerb = 'lurus terus';
    if (absRad >= 0.92) {
      action = bestAngle > 0 ? 'sharp-left' : 'sharp-right';
      label = bestAngle > 0 ? 'Tikungan tajam kiri' : 'Tikungan tajam kanan';
      spokenVerb = bestAngle > 0 ? 'tikungan tajam ke kiri' : 'tikungan tajam ke kanan';
    } else if (absRad >= 0.42) {
      action = bestAngle > 0 ? 'left' : 'right';
      label = bestAngle > 0 ? 'Belok kiri' : 'Belok kanan';
      spokenVerb = bestAngle > 0 ? 'belok kiri' : 'belok kanan';
    } else if (absRad >= 0.22) {
      action = bestAngle > 0 ? 'slight-left' : 'slight-right';
      label = bestAngle > 0 ? 'Agak ke kiri' : 'Agak ke kanan';
      spokenVerb = bestAngle > 0 ? 'ambil sedikit ke kiri' : 'ambil sedikit ke kanan';
    }

    const curStreet = getStreetNameAtU(this.world.route, playerU);
    const displayDist =
      action === 'straight'
        ? Math.max(10, Math.round(poiDist / 10) * 10)
        : Math.max(10, Math.round(bestDistM / 10) * 10);

    this.navAction = action;
    this.navInstruction = label;
    this.navDistanceM = displayDist;
    this.navTargetStreet = action === 'straight' ? curStreet : bestStreet;

    // 3. Speak concise Indonesian voice prompts at smart distance gates
    if (this.mode === 'playing' && this.speed > 2.2 && action !== 'straight') {
      const stage = displayDist <= 42 ? 'near' : displayDist <= 125 ? 'far' : '';
      if (stage) {
        const turnKey = `${action}-${stage}-${bestStreet}-${this.nextPoiIdx}`;
        if (this.lastNavVoiceKey !== turnKey && now - this.lastNavChimeAt > 5200) {
          this.lastNavVoiceKey = turnKey;
          this.lastNavChimeAt = now;
          if (this.navVoice.isEnabled()) {
            this.audio.playNavChime();
          }
          const streetPart =
            bestStreet && bestStreet !== curStreet ? ` menuju ${bestStreet}` : '';
          const msg =
            stage === 'near'
              ? `Sekarang, ${spokenVerb}${streetPart}.`
              : `${displayDist} meter lagi, ${spokenVerb}${streetPart}.`;
          this.navVoice.speak(msg);
        }
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.navVoice.stop();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('gamepadconnected', this.handleGamepadConnect);
    window.removeEventListener('gamepaddisconnected', this.handleGamepadDisconnect);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCamPointerDown);
    window.removeEventListener('pointermove', this.handleCamPointerMove);
    window.removeEventListener('pointerup', this.handleCamPointerUp);
    window.removeEventListener('pointercancel', this.handleCamPointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleCamWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleCanvasContextMenu);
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
    this.postFx?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
