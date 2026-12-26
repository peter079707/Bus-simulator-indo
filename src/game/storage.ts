import {
  BUS_SPECS,
  DEFAULT_HEALTH,
  createDefaultMod,
  type BusHealthState,
  type BusModState,
  type SaveData,
} from './types';

const STORAGE_KEY = 'trayek_riau_save_v3';

export function createDefaultSave(): SaveData {
  const fuelMap: Record<string, number> = {};
  const modsMap: Record<string, BusModState> = {};
  const healthMap: Record<string, BusHealthState> = {};
  for (const spec of BUS_SPECS) {
    fuelMap[spec.id] = spec.fuelCapacity;
    modsMap[spec.id] = createDefaultMod(spec);
    healthMap[spec.id] = { ...DEFAULT_HEALTH };
  }
  return {
    money: 950000, // Starting Rupiah capital for Riau fleet operator!
    ownedBusIds: ['euroline-c12', 'alpenmini-m8'],
    activeBusId: 'euroline-c12',
    busMods: modsMap,
    busFuel: fuelMap,
    busHealth: healthMap,
    driverEnergy: 100,
    totalKm: 0,
    totalPassengers: 0,
    totalTrips: 0,
    totalFines: 0,
    bestSafetyScore: 100,
    xp: 0,
    level: 1,
    achievements: [],
    preferences: {
      muted: false,
      timePreset: 'morning',
      weather: 'clear',
      missionMode: 'kota',
      routeId: 'pku-sudirman',
      steerMode: 'arrow',
      manualGearOverride: {},
      autoHeadlights: true,
      trafficDensity: 1.0,
      trafficMode: 'normal',
    },
  };
}

export function loadSaveData(): SaveData {
  const fallback = createDefaultSave();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const owned = Array.isArray(parsed.ownedBusIds)
      ? Array.from(new Set(['euroline-c12', 'alpenmini-m8', ...parsed.ownedBusIds]))
      : fallback.ownedBusIds;
    const active = owned.includes(parsed.activeBusId ?? '') ? parsed.activeBusId! : fallback.activeBusId;

    const mergedMods: Record<string, BusModState> = { ...fallback.busMods };
    if (parsed.busMods) {
      for (const spec of BUS_SPECS) {
        if (parsed.busMods[spec.id]) {
          mergedMods[spec.id] = { ...fallback.busMods[spec.id], ...parsed.busMods[spec.id] };
        }
      }
    }

    const mergedHealth: Record<string, BusHealthState> = { ...fallback.busHealth };
    if (parsed.busHealth) {
      for (const spec of BUS_SPECS) {
        if (parsed.busHealth[spec.id]) {
          mergedHealth[spec.id] = { ...DEFAULT_HEALTH, ...parsed.busHealth[spec.id] };
        }
      }
    }

    return {
      money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? parsed.money : fallback.money,
      ownedBusIds: owned,
      activeBusId: active,
      busMods: mergedMods,
      busFuel: { ...fallback.busFuel, ...(parsed.busFuel ?? {}) },
      busHealth: mergedHealth,
      driverEnergy: typeof parsed.driverEnergy === 'number' ? Math.max(0, Math.min(100, parsed.driverEnergy)) : 100,
      totalKm: typeof parsed.totalKm === 'number' ? parsed.totalKm : 0,
      totalPassengers: typeof parsed.totalPassengers === 'number' ? parsed.totalPassengers : 0,
      totalTrips: typeof parsed.totalTrips === 'number' ? parsed.totalTrips : 0,
      totalFines: typeof parsed.totalFines === 'number' ? parsed.totalFines : 0,
      bestSafetyScore: typeof parsed.bestSafetyScore === 'number' ? parsed.bestSafetyScore : 100,
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
      level: typeof parsed.level === 'number' ? Math.max(1, parsed.level) : 1,
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      preferences: {
        ...fallback.preferences,
        ...(parsed.preferences ?? {}),
        routeId:
          typeof parsed.preferences?.routeId === 'string' && parsed.preferences.routeId.length > 0
            ? parsed.preferences.routeId
            : parsed.preferences?.missionMode === 'akap'
            ? 'akap-kampar'
            : 'pku-sudirman',
        trafficMode:
          parsed.preferences?.trafficMode === 'sepi' ||
          parsed.preferences?.trafficMode === 'normal' ||
          parsed.preferences?.trafficMode === 'padat'
            ? parsed.preferences.trafficMode
            : 'normal',
        manualGearOverride: {
          ...fallback.preferences.manualGearOverride,
          ...(parsed.preferences?.manualGearOverride ?? {}),
        },
      },
    };
  } catch {
    return fallback;
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSaveData(): SaveData {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return createDefaultSave();
}
