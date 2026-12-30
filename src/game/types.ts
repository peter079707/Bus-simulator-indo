export type BusType = 'city' | 'mini' | 'articulated' | 'doubledecker' | 'electric' | 'shd';
export type FuelType = 'diesel' | 'electric';
export type TransmissionType = 'automatic' | 'manual';
export type MissionMode = 'kota' | 'akap';
export type SteerControlMode = 'arrow' | 'wheel';
export type HornMode = 'standard' | 'air' | 'telolet';
export type LocationKind = 'pool' | 'stop' | 'rm' | 'spbu';
export type TimePreset = 'auto' | 'morning' | 'noon' | 'sunset' | 'night';
export type WeatherType = 'clear' | 'overcast' | 'fog' | 'rain' | 'storm';
export type TrafficDensityMode = 'sepi' | 'normal' | 'padat';
export type GameMode = 'title' | 'playing' | 'garage' | 'paused';
export type CameraView = 0 | 1 | 2 | 3 | 4; // 0 chase, 1 cockpit, 2 door, 3 orbit, 4 full cabin interior
export type BlinkerState = 'off' | 'left' | 'right' | 'hazard';
export type LightMode = 'off' | 'parking' | 'low' | 'high';
export type WiperMode = 'off' | 'int' | 'low' | 'high';
export type RetarderLevel = 0 | 1 | 2 | 3;
export type BusVisualTheme = 'luxury' | 'overland' | 'vintage' | 'electric_min' | 'itasha' | 'jetbus' | 'cyberpunk';

export interface BusSpec {
  id: string;
  name: string;
  categoryLabel: string;
  missionTag: 'Kota' | 'AKAP' | 'Serbaguna';
  defaultTransmission: TransmissionType;
  description: string;
  type: BusType;
  fuelType: FuelType;
  price: number; // Rupiah
  length: number;
  trailerLength?: number;
  width: number;
  height: number;
  wheelbase: number;
  capacity: number;
  accel: number;
  topSpeed: number; // m/s
  brakePower: number;
  fuelCapacity: number; // L or kWh
  fuelBurnRate: number;
  maxRollFactor: number;
  defaultColor: string;
  accentColor: string;
  visualTheme?: BusVisualTheme;
  stats: {
    kapasitas: number;
    akselerasi: number;
    kelincahan: number;
    efisiensi: number;
  };
}

export interface BusModState {
  liveryHex: string;
  interiorHex: string;
  rimHex: string;
  tvLevel: 0 | 1 | 2; // 0 none, 1 single front TV, 2 dual cabin TV + audio
  acLevel: 0 | 1 | 2; // 0 fan/standard, 1 AC split, 2 Thermo King AC
  engineLevel: 0 | 1 | 2; // 0 stock, 1 tuned, 2 turbo heavy-duty
  roofWing: boolean;
  strobeLed: boolean;
  hornMode: HornMode;
}

export interface BusHealthState {
  engine: number; // 0..100
  brakes: number; // 0..100
  body: number; // 0..100
  tempC: number; // 75..125 C
}

export interface LiveryOption {
  id: string;
  name: string;
  hex: string;
  accent: string;
}

export interface RoutePoi {
  index: number;
  name: string;
  region: string;
  kind: LocationKind;
  u: number;
  lat: number;
  lon: number;
  lineCode: string;
  subtitle: string;
}

export interface StreetSegment {
  u: number;
  name: string;
}

export interface RouteOptionMeta {
  id: string;
  mode: MissionMode;
  title: string;
  region: string;
  kecamatan: string;
  badge: string;
  realKm: number;
  subtitle: string;
}

export interface RouteData {
  id: string;
  mode: MissionMode;
  title: string;
  subtitle: string;
  source: 'osrm-live' | 'osrm-offline';
  worldPoints: { x: number; y: number; z: number }[];
  geoCoords: [number, number][]; // [lon, lat] exact OSRM road vertices
  streetSegments: StreetSegment[];
  realKm: number;
  pois: RoutePoi[];
  bridgeURange: [number, number];
  bridgeName: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export type MusicTrackId = 'melayu' | 'pop_lintas' | 'dangdut' | 'lofi_malam';

export const MUSIC_TRACKS: { id: MusicTrackId; label: string; desc: string }[] = [
  { id: 'melayu', label: 'Zapin Melayu', desc: 'Nuansa Riau & gambus' },
  { id: 'pop_lintas', label: 'Pop Lintas', desc: 'Santai perjalanan' },
  { id: 'dangdut', label: 'Dangdut Santai', desc: 'Kendang ceria' },
  { id: 'lofi_malam', label: 'Lo-Fi Malam', desc: 'Tenang & adem' },
];

export interface AudioMixerSettings {
  master: number; // 0..1
  bus: number; // 0..1 (engine, horn, air brake, tires, doors)
  music: number; // 0..1 (cabin radio/backsound soundtrack)
  voice: number; // 0..1 (navigation voice assistant)
  tv: number; // 0..1 (cabin TV audio when TV ON)
  ambience: number; // 0..1 (traffic vehicles & street ambience)
  npc: number; // 0..1 (NPC passenger voices & halte crowd)
  musicOn: boolean;
  musicTrack: MusicTrackId;
}

export const DEFAULT_AUDIO_MIXER: AudioMixerSettings = {
  master: 0.94,
  bus: 0.95,
  music: 0.42,
  voice: 1.0,
  tv: 0.45,
  ambience: 0.85,
  npc: 0.92,
  musicOn: true,
  musicTrack: 'melayu',
};

export interface SaveData {
  money: number; // Rupiah
  cheatUnlimitedMoney?: boolean;
  ownedBusIds: string[];
  activeBusId: string;
  busMods: Record<string, BusModState>;
  busFuel: Record<string, number>;
  busHealth: Record<string, BusHealthState>;
  driverEnergy: number; // 0..100
  driverStress: number; // 0..100 (Burnout meter)
  roomItems: string[]; // owned Driver Room upgrades & decor
  shiftDay: number; // Hari Kerja ke-N
  totalShiftsDone: number;
  lastPiketRouteId: string;
  driverName: string;
  poRating: number; // 1.0..5.0 Warung-style customer satisfaction rating
  dailyStopsServed: number;
  dailyPaxServed: number;
  dailyEarnings: number;
  claimedStoryIds: string[];
  claimedDailyIds: string[];
  lastMissionDay: number;
  totalKm: number;
  totalPassengers: number;
  totalTrips: number;
  totalFines: number;
  bestSafetyScore: number;
  xp: number;
  level: number;
  achievements: string[];
  preferences: {
    muted: boolean;
    timePreset: TimePreset;
    weather: WeatherType;
    missionMode: MissionMode;
    routeId: string;
    steerMode: SteerControlMode;
    manualGearOverride: Record<string, boolean>;
    autoHeadlights: boolean;
    trafficDensity: number;
    trafficMode: TrafficDensityMode;
    audio: AudioMixerSettings;
  };
}

export interface HudSnapshot {
  speedKmh: number;
  speedMs: number;
  rpmRatio: number;
  gearLabel: string;
  gearIndex: number; // -1 = R, 0 = N, 1..6 = forward gears
  autoDriveMode: 'R' | 'N' | 'D';
  manualGear: boolean;
  transmissionType: TransmissionType;
  airBrake: boolean;
  airPressure: number; // 0..100%
  airBar: number; // 0..10.0 bar
  fuelPct: number;
  fuelType: FuelType;
  engineHealth: number;
  brakeHealth: number;
  bodyHealth: number;
  engineTempC: number;
  damageAlert: boolean;
  damageSummary: string;
  nearestRepairDist: number;
  nearestRepairBearingRad: number;
  nearestRepairName: string;
  driverEnergy: number;
  driverStress: number;
  shiftDay: number;
  shiftStage: ShiftStage;
  piketStopsDone: number;
  piketStopsGoal: number;
  piketRouteId: string;
  piketRouteTitle: string;
  piketRouteRegion: string;
  piketRouteMode: MissionMode;
  ceklokTime: string;
  npcBusCount: number;
  nearbyNpcName: string;
  poRating: number;
  claimableMissions: number;
  activeMissionTitle: string;
  activeMissionProgress: string;
  passengers: number;
  capacity: number;
  money: number;
  xp: number;
  level: number;
  safetyScore: number;
  busId: string;
  busName: string;
  busType: BusType;
  busHeight: number;
  tvLevel: number;
  acLevel: number;
  hornMode: HornMode;
  missionMode: MissionMode;
  routeId: string;
  routeTitle: string;
  routeSource: 'osrm-live' | 'osrm-offline';
  regionName: string;
  poiName: string;
  poiKind: LocationKind;
  poiDistance: number;
  poiBearingRad: number;
  timeRemaining: number;
  atStop: boolean;
  atPool: boolean;
  atRm: boolean;
  atSpbu: boolean;
  spbuName: string;
  spbuDist: number;
  refueling: boolean;
  doorsOpen: boolean;
  boardingCount: number;
  alightingCount: number;
  boardingProgress: number;
  retarder: boolean;
  retarderLevel: RetarderLevel;
  blinker: BlinkerState;
  blinkerOn: boolean;
  headlights: boolean;
  lightMode: LightMode;
  highBeamFlash: boolean;
  cabinLight: boolean;
  wipers: boolean;
  wiperMode: WiperMode;
  strobeLed: boolean;
  hornActive: boolean;
  gasPedal: number; // 0..1 live pedal depression
  brakePedal: number; // 0..1 live air-brake pedal depression
  reverseAlert: boolean;
  cameraView: CameraView;
  cameraLabel: string;
  clockHour: number;
  weather: WeatherType;
  trafficMode: TrafficDensityMode;
  activeTrafficCount: number;
  timePreset: TimePreset;
  elevationM: number;
  slopePct: number;
  offRoad: boolean;
  redLightAhead: boolean;
  toastText: string;
  toastType: 'info' | 'warning' | 'danger' | 'success';
  toastAlpha: number;
  gamepadConnected: boolean;
  gamepadName: string;
  sessionEarnings: number;
  sessionFines: number;
  sessionStops: number;
  totalKm: number;
  totalPassengers: number;
  totalTrips: number;
  isRegen: boolean;
  steerAngle: number;
  steerMode: SteerControlMode;
  engineOn: boolean;
  engineStarting: boolean;
  activePoiIndex: number;
  currentStreet: string;
  navAction: NavAction;
  navInstruction: string;
  navDistanceM: number;
  navTargetStreet: string;
  navVoiceEnabled: boolean;
  tvOn: boolean;
  musicOn: boolean;
  airServiceBrakeOn: boolean;
  shiftCloseDue: boolean;
  overtimeActive: boolean;
  cheatUnlimitedMoney: boolean;
  audioMixer: AudioMixerSettings;
}

export type NavAction =
  | 'straight'
  | 'slight-left'
  | 'slight-right'
  | 'left'
  | 'right'
  | 'sharp-left'
  | 'sharp-right'
  | 'arrive';

export interface GpsMapPoi {
  index: number;
  name: string;
  region: string;
  kind: LocationKind;
  subtitle: string;
  x: number;
  z: number;
  lat: number;
  lon: number;
  u: number;
  streetName: string;
  dist: number;
}

export interface GpsMapData {
  routeId: string;
  routeTitle: string;
  routeSource: 'osrm-live' | 'osrm-offline';
  realKm: number;
  missionMode: MissionMode;
  bridgeName: string;
  points: { x: number; z: number }[];
  geoCoords: [number, number][]; // [lon, lat]
  streetSegments: StreetSegment[];
  pois: GpsMapPoi[];
  activePoiIndex: number;
  playerX: number;
  playerZ: number;
  playerLat: number;
  playerLon: number;
  playerU: number;
  currentStreet: string;
  heading: number;
}

export const DEFAULT_HEALTH: BusHealthState = {
  engine: 100,
  brakes: 100,
  body: 100,
  tempC: 84,
};

export function createDefaultMod(spec: BusSpec): BusModState {
  return {
    liveryHex: spec.defaultColor,
    interiorHex: '#1e3a5f',
    rimHex: '#d4dce6',
    tvLevel: spec.type === 'shd' || spec.type === 'doubledecker' ? 1 : 0,
    acLevel: spec.type === 'electric' || spec.type === 'shd' ? 1 : 0,
    engineLevel: 0,
    roofWing: spec.type === 'shd',
    strobeLed: false,
    hornMode: spec.type === 'shd' ? 'telolet' : 'air',
  };
}

export const BUS_SPECS: BusSpec[] = [
  {
    id: 'euroline-c12',
    name: 'TransPekan C12',
    categoryLabel: 'Bus Kota',
    missionTag: 'Kota',
    defaultTransmission: 'automatic',
    description: 'Bus lantai rendah Trans Metro Pekanbaru. Transmisi matik halus dan cocok untuk jalur dalam kota.',
    type: 'city',
    fuelType: 'diesel',
    price: 0,
    length: 11.8,
    width: 2.55,
    height: 3.15,
    wheelbase: 5.9,
    capacity: 45,
    accel: 2.8,
    topSpeed: 23.0,
    brakePower: 8.4,
    fuelCapacity: 240,
    fuelBurnRate: 1.45,
    maxRollFactor: 1.0,
    defaultColor: '#c9382d',
    accentColor: '#f5b700',
    stats: { kapasitas: 62, akselerasi: 68, kelincahan: 74, efisiensi: 70 },
  },
  {
    id: 'alpenmini-m8',
    name: 'SiakMini M8',
    categoryLabel: 'Midibus',
    missionTag: 'Serbaguna',
    defaultTransmission: 'automatic',
    description: 'Midibus lincah bermesin responsif untuk ruas padat Jl. Riau hingga jalan berbukit Kampar.',
    type: 'mini',
    fuelType: 'diesel',
    price: 0,
    length: 8.2,
    width: 2.38,
    height: 2.95,
    wheelbase: 4.1,
    capacity: 24,
    accel: 3.7,
    topSpeed: 22.0,
    brakePower: 9.2,
    fuelCapacity: 150,
    fuelBurnRate: 1.05,
    maxRollFactor: 0.9,
    defaultColor: '#1d7564',
    accentColor: '#f4e8c1',
    stats: { kapasitas: 38, akselerasi: 88, kelincahan: 95, efisiensi: 82 },
  },
  {
    id: 'jetliner-shd',
    name: 'RiauLiner SHD',
    categoryLabel: 'Bus AKAP',
    missionTag: 'AKAP',
    defaultTransmission: 'manual',
    description: 'Bus Super High Deck antarkota lintas Riau–Sumbar. Transmisi manual 6-percepatan bertenaga dengan bagasi luas.',
    type: 'shd',
    fuelType: 'diesel',
    price: 1800000,
    length: 12.6,
    width: 2.6,
    height: 3.85,
    wheelbase: 6.2,
    capacity: 54,
    accel: 3.25,
    topSpeed: 26.5,
    brakePower: 8.8,
    fuelCapacity: 320,
    fuelBurnRate: 1.6,
    maxRollFactor: 1.22,
    defaultColor: '#cbd5e1',
    accentColor: '#0ea5e9',
    visualTheme: 'jetbus',
    stats: { kapasitas: 78, akselerasi: 82, kelincahan: 68, efisiensi: 74 },
  },
  {
    id: 'voltline-e12',
    name: 'VoltLine E12',
    categoryLabel: 'Bus Listrik',
    missionTag: 'Kota',
    defaultTransmission: 'automatic',
    description: 'Bus listrik senyap bebas emisi dengan pengereman regeneratif yang mengisi baterai di turunan.',
    type: 'electric',
    fuelType: 'electric',
    price: 2600000,
    length: 12.0,
    width: 2.55,
    height: 3.3,
    wheelbase: 6.0,
    capacity: 48,
    accel: 3.55,
    topSpeed: 23.5,
    brakePower: 9.4,
    fuelCapacity: 320,
    fuelBurnRate: 1.3,
    maxRollFactor: 0.95,
    defaultColor: '#f8fafc',
    accentColor: '#111827',
    visualTheme: 'electric_min',
    stats: { kapasitas: 66, akselerasi: 86, kelincahan: 76, efisiensi: 98 },
  },
  {
    id: 'panorama-d14',
    name: 'Panorama D14',
    categoryLabel: 'Bus Tingkat',
    missionTag: 'AKAP',
    defaultTransmission: 'manual',
    description: 'Bus tingkat eksekutif dengan dek atas panoramik. Kapasitas besar dan nyaman untuk perjalanan jauh.',
    type: 'doubledecker',
    fuelType: 'diesel',
    price: 3600000,
    length: 12.4,
    width: 2.6,
    height: 4.35,
    wheelbase: 6.1,
    capacity: 78,
    accel: 2.5,
    topSpeed: 22.0,
    brakePower: 7.6,
    fuelCapacity: 300,
    fuelBurnRate: 1.85,
    maxRollFactor: 1.48,
    defaultColor: '#b91c1c',
    accentColor: '#f5b700',
    visualTheme: 'vintage',
    stats: { kapasitas: 94, akselerasi: 56, kelincahan: 54, efisiensi: 60 },
  },
  {
    id: 'metroflex-g18',
    name: 'MetroFlex G18',
    categoryLabel: 'Bus Gandeng',
    missionTag: 'Kota',
    defaultTransmission: 'manual',
    description: 'Bus gandeng artikulasi 18 meter dengan sambungan akordeon fleksibel untuk koridor padat.',
    type: 'articulated',
    fuelType: 'diesel',
    price: 4900000,
    length: 10.2,
    trailerLength: 7.4,
    width: 2.55,
    height: 3.2,
    wheelbase: 5.5,
    capacity: 92,
    accel: 2.4,
    topSpeed: 21.5,
    brakePower: 7.4,
    fuelCapacity: 340,
    fuelBurnRate: 2.1,
    maxRollFactor: 1.05,
    defaultColor: '#d97706',
    accentColor: '#1e293b',
    stats: { kapasitas: 100, akselerasi: 50, kelincahan: 46, efisiensi: 56 },
  },
  {
    id: 'luxury-black',
    name: 'Lancang Luxury Coach',
    categoryLabel: 'Coach Eksekutif',
    missionTag: 'AKAP',
    defaultTransmission: 'automatic',
    description: 'Coach pariwisata hitam mengilap berkonfigurasi double-axle belakang dengan kaca panorama luas.',
    type: 'shd',
    fuelType: 'diesel',
    price: 3900000,
    length: 13.0,
    width: 2.6,
    height: 3.95,
    wheelbase: 6.4,
    capacity: 52,
    accel: 3.3,
    topSpeed: 27.5,
    brakePower: 9.0,
    fuelCapacity: 340,
    fuelBurnRate: 1.55,
    maxRollFactor: 1.05,
    defaultColor: '#0f172a',
    accentColor: '#e2e8f0',
    visualTheme: 'luxury',
    stats: { kapasitas: 76, akselerasi: 84, kelincahan: 66, efisiensi: 78 },
  },
  {
    id: 'overland-4x4',
    name: 'Rimba Overland 4×4',
    categoryLabel: 'Ekspedisi Off-Road',
    missionTag: 'AKAP',
    defaultTransmission: 'manual',
    description: 'Bus ekspedisi medan berat hitam matte dengan bullbar kokoh, rak atap, dan lampu sorot off-road.',
    type: 'shd',
    fuelType: 'diesel',
    price: 4400000,
    length: 11.4,
    width: 2.62,
    height: 3.7,
    wheelbase: 5.7,
    capacity: 36,
    accel: 3.6,
    topSpeed: 24.5,
    brakePower: 9.4,
    fuelCapacity: 360,
    fuelBurnRate: 1.75,
    maxRollFactor: 1.15,
    defaultColor: '#1c1917',
    accentColor: '#f59e0b',
    visualTheme: 'overland',
    stats: { kapasitas: 58, akselerasi: 90, kelincahan: 84, efisiensi: 72 },
  },
  {
    id: 'itasha-pop',
    name: 'Kawai Itasha Express',
    categoryLabel: 'Bus Pop / Itasha',
    missionTag: 'Serbaguna',
    defaultTransmission: 'automatic',
    description: 'Bus pariwisata full-wrap warna-warni bergaya budaya pop Itasha untuk tur penggemar dan event kota.',
    type: 'shd',
    fuelType: 'diesel',
    price: 3200000,
    length: 12.2,
    width: 2.58,
    height: 3.85,
    wheelbase: 6.0,
    capacity: 50,
    accel: 3.35,
    topSpeed: 26.0,
    brakePower: 8.8,
    fuelCapacity: 300,
    fuelBurnRate: 1.5,
    maxRollFactor: 1.1,
    defaultColor: '#ec4899',
    accentColor: '#38bdf8',
    visualTheme: 'itasha',
    stats: { kapasitas: 74, akselerasi: 82, kelincahan: 72, efisiensi: 76 },
  },
  {
    id: 'cyber-neon',
    name: 'Siak Cyber-Neon X',
    categoryLabel: 'Konsep Futuristik',
    missionTag: 'Kota',
    defaultTransmission: 'automatic',
    description: 'Bus listrik konsep cyberpunk dengan strip neon biru-ungu menyala, turbin samping, dan akselerasi instan.',
    type: 'electric',
    fuelType: 'electric',
    price: 5600000,
    length: 12.4,
    width: 2.6,
    height: 3.6,
    wheelbase: 6.2,
    capacity: 46,
    accel: 4.15,
    topSpeed: 28.5,
    brakePower: 9.8,
    fuelCapacity: 380,
    fuelBurnRate: 1.2,
    maxRollFactor: 0.85,
    defaultColor: '#1e1b4b',
    accentColor: '#22d3ee',
    visualTheme: 'cyberpunk',
    stats: { kapasitas: 68, akselerasi: 98, kelincahan: 86, efisiensi: 100 },
  },
];

export const LIVERY_OPTIONS: LiveryOption[] = [
  { id: 'crimson', name: 'Merah Melayu', hex: '#c9382d', accent: '#f5b700' },
  { id: 'cobalt', name: 'Biru Siak', hex: '#143866', accent: '#f5b700' },
  { id: 'emerald', name: 'Hijau Riau', hex: '#1d7564', accent: '#f4e8c1' },
  { id: 'burgundy', name: 'Marun Royal', hex: '#8d1f35', accent: '#f5b700' },
  { id: 'amber', name: 'Emas Lancang', hex: '#d97706', accent: '#1e293b' },
  { id: 'graphite', name: 'Grafit Eksekutif', hex: '#334155', accent: '#f59e0b' },
  { id: 'ivory', name: 'Putih Ekspres', hex: '#e2dfd7', accent: '#c9382d' },
];

export const INTERIOR_COLORS = [
  { id: 'navy', name: 'Biru Malam', hex: '#1e3a5f' },
  { id: 'maroon', name: 'Merah Marun', hex: '#7f1d1d' },
  { id: 'gold', name: 'Emas Sultan', hex: '#a16207' },
  { id: 'emerald', name: 'Hijau Zamrud', hex: '#14532d' },
  { id: 'obsidian', name: 'Hitam Sport', hex: '#1f2937' },
];

export const RIM_COLORS = [
  { id: 'chrome', name: 'Krom Perak', hex: '#d4dce6' },
  { id: 'gold', name: 'Emas Sport', hex: '#eab308' },
  { id: 'gunmetal', name: 'Gunmetal', hex: '#475569' },
  { id: 'red', name: 'Merah Racing', hex: '#dc2626' },
];

export const MOD_PRICES = {
  tv: [0, 280000, 560000],
  ac: [0, 320000, 650000],
  engine: [0, 420000, 880000],
  roofWing: 240000,
  strobeLed: 290000,
  interiorPaint: 140000,
  rimPaint: 120000,
  hornTelolet: 210000,
};

export const CAMERA_LABELS = ['Kamera Kejar', 'Kokpit', 'Kamera Pintu', 'Keliling', 'Kabin Penuh'];

export const ACHIEVEMENT_LIST: Omit<Achievement, 'unlocked'>[] = [
  { id: 'first_stop', title: 'Halte Pertama', description: 'Layani penumpang pertama kali di wilayah Riau.' },
  { id: 'akap_driver', title: 'Sopir Lintas Riau', description: 'Selesaikan perhentian pada rute AKAP.' },
  { id: 'rm_break', title: 'Istirahat Melayu', description: 'Mampir dan istirahat di Rumah Makan.' },
  { id: 'spbu_service', title: 'Mekanik Sigap', description: 'Lakukan perbaikan atau tidur di SPBU.' },
  { id: 'telolet_fan', title: 'Om Telolet!', description: 'Pasang dan bunyikan klakson Telolet Basuri.' },
  { id: 'night_owl', title: 'Sopir Malam', description: 'Angkut penumpang saat malam hari.' },
  { id: 'fleet_3', title: 'Juragan Bus Riau', description: 'Miliki minimal 3 armada bus di pool.' },
  { id: 'pax_50', title: 'Favorit Warga', description: 'Layani total 50 penumpang.' },
];

export type RoomItemId = 'springbed' | 'ac_room' | 'smart_tv' | 'coffee_bar' | 'miniature' | 'poster_riau';

export interface RoomItemDef {
  id: RoomItemId;
  name: string;
  desc: string;
  cost: number;
  effectLabel: string;
}

export const ROOM_ITEMS: RoomItemDef[] = [
  {
    id: 'coffee_bar',
    name: 'Termos & Kopi O Riau',
    desc: 'Seduh kopi panas kapan saja saat istirahat di mes.',
    cost: 120000,
    effectLabel: 'Ngopi Gratis · −35% Stres',
  },
  {
    id: 'springbed',
    name: 'Springbed Nyaman',
    desc: 'Ganti kasur busa lama agar tidur lebih nyenyak.',
    cost: 380000,
    effectLabel: 'Pulih Energi +100% Cepat',
  },
  {
    id: 'ac_room',
    name: 'AC Inverter Dingin',
    desc: 'Udara sejuk melawan gerah Pekanbaru.',
    cost: 540000,
    effectLabel: '−100% Stres Saat Tidur',
  },
  {
    id: 'smart_tv',
    name: 'TV Smart & Speaker',
    desc: 'Hiburan film & lagu Melayu saat lepas dinas.',
    cost: 460000,
    effectLabel: 'Buka Santai TV (−45% Stres)',
  },
  {
    id: 'poster_riau',
    name: 'Peta & Poster Lintas',
    desc: 'Pajangan rute Pekanbaru–Dumai–Kampar di dinding.',
    cost: 85000,
    effectLabel: 'Dekorasi Mes PO',
  },
  {
    id: 'miniature',
    name: 'Miniatur Bus AKAP',
    desc: 'Koleksi miniatur skala 1:43 di meja kayu sopir.',
    cost: 165000,
    effectLabel: 'Koleksi Meja Sopir',
  },
];

export type ShiftStage = 'home' | 'commute' | 'duty' | 'done';

export interface NpcColleague {
  id: string;
  driverName: string;
  poName: string;
  lineCode: string;
  routeTitle: string;
  liveryHex: number;
  accentHex: string;
}

export interface DailyPiketInfo {
  day: number;
  routeId: string;
  routeTitle: string;
  routeRegion: string;
  routeSubtitle: string;
  mode: MissionMode;
  realKm: number;
  stopsGoal: number;
  baseSalaryRp: number;
  shiftStartHour: number;
  shiftLabel: string;
  colleagues: NpcColleague[];
}

export type MissionKind = 'story' | 'daily';

export type MissionMetric =
  | 'dailyEarnings'
  | 'dailyStopsServed'
  | 'dailyPaxServed'
  | 'totalShiftsDone'
  | 'totalPassengers'
  | 'ownedBuses'
  | 'roomItems'
  | 'poRating'
  | 'safetyScore'
  | 'bodyHealth';

export interface MissionDef {
  id: string;
  kind: MissionKind;
  sender: string;
  senderRole: string;
  title: string;
  message: string;
  metric: MissionMetric;
  target: number;
  unitLabel: string;
  rewardRp: number;
  rewardXp: number;
  rewardRating: number;
  accentColor: string;
}

export interface MissionProgressView extends MissionDef {
  current: number;
  pct: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
}

export function formatRp(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rp ∞';
  const n = Math.round(amount);
  const abs = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n < 0 ? `−Rp ${abs}` : `Rp ${abs}`;
}

export function formatSaldo(amount: number, unlimited?: boolean): string {
  return unlimited ? 'Rp ∞' : formatRp(amount);
}
