import type { MissionMode, RouteData, RoutePoi, StreetSegment } from './types';

interface Waypoint {
  lat: number;
  lon: number;
  elev: number;
}

// Verified OpenStreetMap main arterial waypoints in Riau Province (zero gang detours on main bus routes!)
const KOTA_WAYPOINTS: Waypoint[] = [
  { lat: 0.51750, lon: 101.44695, elev: 2.0 }, // Pool Depo Kantor Gubernur / Jl. Jenderal Sudirman
  { lat: 0.53200, lon: 101.44745, elev: 2.6 }, // Mal Pekanbaru (Jl. Jenderal Sudirman)
  { lat: 0.53820, lon: 101.44080, elev: 3.4 }, // Jl. Ahmad Yani / Senapelan -> Jembatan Siak III
  { lat: 0.54380, lon: 101.43420, elev: 5.8 }, // Tepian Sungai Siak / Jembatan Siak III
  { lat: 0.53640, lon: 101.43420, elev: 2.4 }, // Jl. Riau (RM Melayu Lancang)
  { lat: 0.49980, lon: 101.41940, elev: 3.1 }, // Mall SKA (Jl. Soekarno Hatta)
  { lat: 0.47830, lon: 101.45470, elev: 2.3 }, // MTQ Pekanbaru / SPBU Sudirman Selatan
  { lat: 0.49940, lon: 101.45490, elev: 2.9 }, // Simpang Harapan Raya / Flyover Sudirman
];

const AKAP_WAYPOINTS: Waypoint[] = [
  { lat: 0.51750, lon: 101.44695, elev: 2.2 }, // Pool Depo Kantor Gubernur / Sudirman
  { lat: 0.50202, lon: 101.38905, elev: 3.4 }, // Terminal BRPS (Jl. Tuanku Tambusai)
  { lat: 0.46421, lon: 101.34321, elev: 5.2 }, // Rimbo Panjang / Panam
  { lat: 0.38577, lon: 101.24792, elev: 8.6 }, // Tambang / Jl. Lintas Pekanbaru - Bangkinang
  { lat: 0.35462, lon: 101.10165, elev: 10.4 }, // Pasar Air Tiris (Kampar)
  { lat: 0.34547, lon: 101.02461, elev: 7.4 }, // Terminal Antar Kota Bangkinang
  { lat: 0.43500, lon: 101.31000, elev: 5.6 }, // Lintas Kembali Kampar Timur
];

// Real POI definitions snapped dynamically to the closest OSRM road vertex
const KOTA_POIS: RoutePoi[] = [
  { index: 0, name: 'Pool Depo Sudirman', region: 'Pekanbaru Kota', kind: 'pool', u: 0.0, lat: 0.51750, lon: 101.44695, lineCode: 'P1', subtitle: 'Kantor Gubernur · Keberangkatan awal' },
  { index: 1, name: 'Halte Mal Pekanbaru', region: 'Jl. Sudirman', kind: 'stop', u: 0.06, lat: 0.53200, lon: 101.44745, lineCode: 'K1', subtitle: 'Pusat bisnis & belanja Pekanbaru' },
  { index: 2, name: 'Tepian Jembatan Siak III', region: 'Senapelan', kind: 'stop', u: 0.17, lat: 0.54380, lon: 101.43420, lineCode: 'K1', subtitle: 'Penyeberangan Sungai Siak' },
  { index: 3, name: 'RM Melayu Lancang', region: 'Jl. Riau', kind: 'rm', u: 0.31, lat: 0.53640, lon: 101.43420, lineCode: 'RM', subtitle: 'Istirahat makan & pulihkan energi' },
  { index: 4, name: 'Halte Mall SKA', region: 'Soekarno Hatta', kind: 'stop', u: 0.49, lat: 0.49980, lon: 101.41940, lineCode: 'K2', subtitle: 'Simpang Tuanku Tambusai ramai' },
  { index: 5, name: 'SPBU & Bengkel MTQ', region: 'Sudirman Selatan', kind: 'spbu', u: 0.73, lat: 0.47830, lon: 101.45470, lineCode: 'SPBU', subtitle: 'BBM, tidur istirahat & perbaikan' },
  { index: 6, name: 'Halte Harapan Raya', region: 'Bukit Raya', kind: 'stop', u: 0.85, lat: 0.49940, lon: 101.45490, lineCode: 'K2', subtitle: 'Koridor Flyover Sudirman' },
];

const AKAP_POIS: RoutePoi[] = [
  { index: 0, name: 'Pool Depo Pekanbaru', region: 'Jl. Sudirman', kind: 'pool', u: 0.0, lat: 0.51750, lon: 101.44695, lineCode: 'AK1', subtitle: 'Depo keberangkatan AKAP' },
  { index: 1, name: 'Terminal BRPS', region: 'Payung Sekaki', kind: 'stop', u: 0.07, lat: 0.50202, lon: 101.38905, lineCode: 'AK1', subtitle: 'Terminal penumpang antarkota' },
  { index: 2, name: 'SPBU & Bengkel Panam', region: 'HR. Soebrantas', kind: 'spbu', u: 0.15, lat: 0.46625, lon: 101.36754, lineCode: 'SPBU', subtitle: 'BBM, tidur & perbaikan armada' },
  { index: 3, name: 'RM Kampar Rasa Melayu', region: 'Tambang', kind: 'rm', u: 0.28, lat: 0.38577, lon: 101.24792, lineCode: 'RM', subtitle: 'Servis makan lintas Kampar' },
  { index: 4, name: 'Pasar Air Tiris', region: 'Kampar', kind: 'stop', u: 0.44, lat: 0.35462, lon: 101.10165, lineCode: 'AK2', subtitle: 'Perhentian pusat Air Tiris' },
  { index: 5, name: 'Terminal Bangkinang', region: 'Bangkinang Kota', kind: 'stop', u: 0.56, lat: 0.34547, lon: 101.02461, lineCode: 'AK2', subtitle: 'Terminal Antar Kota Bangkinang' },
  { index: 6, name: 'SPBU & Rest Area Tambang', region: 'Kampar Timur', kind: 'spbu', u: 0.84, lat: 0.43500, lon: 101.31000, lineCode: 'SPBU', subtitle: 'Istirahat tidur & servis balik' },
];

// Compact real OSRM GeoJSON fallback samples ([lon, lat]) so offline maps still match real Riau roads!
const KOTA_OFFLINE_GEO: [number, number][] = [
  [101.4472, 0.5176], [101.4474, 0.5197], [101.4474, 0.5221], [101.4474, 0.5276],
  [101.4475, 0.5351], [101.4431, 0.5360], [101.4407, 0.5381], [101.4396, 0.5383],
  [101.4390, 0.5383], [101.4367, 0.5383], [101.4372, 0.5435], [101.4340, 0.5438],
  [101.4340, 0.5432], [101.4361, 0.5439], [101.4379, 0.5460], [101.4388, 0.5440],
  [101.4392, 0.5390], [101.4371, 0.5376], [101.4363, 0.5361], [101.4340, 0.5354],
  [101.4317, 0.5352], [101.4292, 0.5352], [101.4265, 0.5351], [101.4225, 0.5351],
  [101.4202, 0.5326], [101.4201, 0.5266], [101.4200, 0.5205], [101.4197, 0.5129],
  [101.4195, 0.5071], [101.4195, 0.5016], [101.4194, 0.4985], [101.4193, 0.4963],
  [101.4192, 0.4939], [101.4189, 0.4878], [101.4187, 0.4821], [101.4186, 0.4771],
  [101.4212, 0.4744], [101.4254, 0.4752], [101.4313, 0.4780], [101.4360, 0.4811],
  [101.4405, 0.4807], [101.4477, 0.4793], [101.4546, 0.4781], [101.4541, 0.4813],
  [101.4544, 0.4878], [101.4547, 0.4934], [101.4555, 0.4970], [101.4548, 0.4997],
  [101.4533, 0.5000], [101.4536, 0.5020], [101.4533, 0.5038], [101.4506, 0.5072],
  [101.4483, 0.5124], [101.4474, 0.5143],
];

const AKAP_OFFLINE_GEO: [number, number][] = [
  [101.4472, 0.5176], [101.4480, 0.5131], [101.4304, 0.5040], [101.4122, 0.4997],
  [101.3848, 0.5026], [101.3888, 0.5006], [101.3735, 0.4931], [101.3684, 0.4844],
  [101.3666, 0.4772], [101.3662, 0.4713], [101.3663, 0.4638], [101.3531, 0.4565],
  [101.3348, 0.4468], [101.3245, 0.4413], [101.2712, 0.4116], [101.2519, 0.3947],
  [101.2512, 0.3931], [101.2423, 0.3725], [101.2350, 0.3597], [101.2136, 0.3533],
  [101.1921, 0.3520], [101.1769, 0.3538], [101.1547, 0.3422], [101.1367, 0.3455],
  [101.1224, 0.3458], [101.1114, 0.3506], [101.1036, 0.3532], [101.0967, 0.3531],
  [101.0845, 0.3543], [101.0716, 0.3570], [101.0641, 0.3537], [101.0549, 0.3553],
  [101.0464, 0.3579], [101.0359, 0.3494], [101.0245, 0.3454], [101.0372, 0.3500],
  [101.0482, 0.3579], [101.0555, 0.3551], [101.0651, 0.3540], [101.0731, 0.3573],
  [101.0861, 0.3541], [101.0973, 0.3530], [101.1053, 0.3526], [101.1120, 0.3469],
  [101.1255, 0.3464], [101.1411, 0.3458], [101.1622, 0.3443], [101.1801, 0.3536],
  [101.1956, 0.3517], [101.2152, 0.3542], [101.2401, 0.3679], [101.2516, 0.3942],
  [101.2660, 0.4074], [101.3105, 0.4341], [101.3327, 0.4458], [101.3514, 0.4557],
  [101.3600, 0.4603], [101.3691, 0.4644], [101.3911, 0.4642], [101.3944, 0.4966],
  [101.4124, 0.4999], [101.4423, 0.5080],
];

const KOTA_OFFLINE_STREETS: StreetSegment[] = [
  { u: 0.0, name: 'Jalan Jenderal Sudirman' },
  { u: 0.08, name: 'Jalan Ahmad Yani' },
  { u: 0.14, name: 'Jalan Senapelan' },
  { u: 0.22, name: 'Jembatan Siak III' },
  { u: 0.29, name: 'Jalan Riau' },
  { u: 0.41, name: 'Jalan Soekarno Hatta' },
  { u: 0.62, name: 'Jalan Arifin Ahmad' },
  { u: 0.72, name: 'Jalan Jenderal Sudirman' },
  { u: 0.84, name: 'Jalan Harapan Raya' },
  { u: 0.94, name: 'Flyover Jalan Jenderal Sudirman' },
];

const AKAP_OFFLINE_STREETS: StreetSegment[] = [
  { u: 0.0, name: 'Jalan Jenderal Sudirman' },
  { u: 0.04, name: 'Jalan Tuanku Tambusai' },
  { u: 0.10, name: 'Jalan HR. Soebrantas' },
  { u: 0.19, name: 'Jalan Garuda Sakti' },
  { u: 0.24, name: 'Jalan Lintas Pekanbaru - Bangkinang' },
  { u: 0.42, name: 'Jalan Naga Beralih' },
  { u: 0.52, name: 'Jalan Professor Mohammad Yamin' },
  { u: 0.60, name: 'Jalan Lintas Pekanbaru - Bangkinang' },
  { u: 0.88, name: 'Jalan SM Amin' },
  { u: 0.94, name: 'Jalan Tuanku Tambusai' },
];

function projectGeoToWorld(
  coords: [number, number][], // [lon, lat]
  targetRadius: number,
  waypoints: Waypoint[],
): { x: number; y: number; z: number }[] {
  if (coords.length === 0) return [];

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const [lon, lat] of coords) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  const cLat = (minLat + maxLat) / 2;
  const cLon = (minLon + maxLon) / 2;
  const cosLat = Math.cos((cLat * Math.PI) / 180);

  // Convert lat/lon into local meters relative to bounding center (preserving true aspect ratio!)
  const raw = coords.map(([lon, lat]) => ({
    x: (lon - cLon) * 111320 * cosLat,
    z: -(lat - cLat) * 110540,
  }));

  let maxExt = 1;
  for (const p of raw) {
    maxExt = Math.max(maxExt, Math.abs(p.x), Math.abs(p.z));
  }
  const scale = targetRadius / maxExt;

  const out = raw.map((p, i) => {
    const t = (i / Math.max(1, raw.length)) * waypoints.length;
    const wi = Math.floor(t) % waypoints.length;
    const wn = (wi + 1) % waypoints.length;
    const frac = t - Math.floor(t);
    const smoothF = frac * frac * (3 - 2 * frac);
    const elev = waypoints[wi].elev * (1 - smoothF) + waypoints[wn].elev * smoothF;
    return {
      x: p.x * scale,
      y: elev,
      z: p.z * scale,
    };
  });

  // Preserve sharper real OSRM bends (up to 112 vertices, 10m minimum spacing)
  const maxPts = 112;
  const minDistSq = 10 * 10;
  const step = Math.max(1, out.length / maxPts);
  const sampled: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < out.length; i += step) {
    const pt = out[Math.floor(i)];
    if (sampled.length === 0) {
      sampled.push(pt);
    } else {
      const prev = sampled[sampled.length - 1];
      if ((pt.x - prev.x) ** 2 + (pt.z - prev.z) ** 2 >= minDistSq) {
        sampled.push(pt);
      }
    }
  }
  if (sampled.length > 4) {
    const first = sampled[0];
    const last = sampled[sampled.length - 1];
    if ((last.x - first.x) ** 2 + (last.z - first.z) ** 2 < minDistSq) {
      sampled.pop();
    }
  }
  return sampled;
}

function findClosestCoordIndex(coords: [number, number][], lat: number, lon: number): number {
  let bestI = 0;
  let bestD = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const dx = coords[i][0] - lon;
    const dy = coords[i][1] - lat;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      bestI = i;
    }
  }
  return bestI;
}

function snapPoisToCoords(basePois: RoutePoi[], coords: [number, number][]): RoutePoi[] {
  if (coords.length < 4) return basePois;
  return basePois.map((p) => {
    const idx = findClosestCoordIndex(coords, p.lat, p.lon);
    const snapped = coords[idx];
    return {
      ...p,
      u: Math.min(0.985, Math.max(0.005, idx / coords.length)),
      lon: snapped[0],
      lat: snapped[1],
    };
  });
}

function buildStreetSegments(
  legs: { steps?: { name?: string; geometry?: { coordinates?: [number, number][] } }[] }[] | undefined,
  coords: [number, number][],
  fallbackSegments: StreetSegment[],
): StreetSegment[] {
  if (!legs || coords.length < 4) return fallbackSegments;
  const segments: StreetSegment[] = [];
  for (const leg of legs) {
    for (const step of leg.steps ?? []) {
      const name = step.name?.trim();
      const firstPt = step.geometry?.coordinates?.[0];
      if (!name || !firstPt) continue;
      const idx = findClosestCoordIndex(coords, firstPt[1], firstPt[0]);
      const u = idx / coords.length;
      const last = segments[segments.length - 1];
      if (!last || last.name !== name) {
        if (last && Math.abs(u - last.u) < 0.002) continue;
        segments.push({ u, name });
      }
    }
  }
  if (segments.length === 0) return fallbackSegments;
  segments.sort((a, b) => a.u - b.u);
  return segments;
}

function findBridgeRange(
  segments: StreetSegment[],
  fallbackRange: [number, number],
  fallbackName: string,
): { range: [number, number]; name: string } {
  const siak = segments.findIndex((s) => /jembatan siak/i.test(s.name));
  if (siak >= 0) {
    const u0 = segments[siak].u;
    const u1 = siak + 1 < segments.length ? Math.min(0.96, Math.max(u0 + 0.06, segments[siak + 1].u)) : u0 + 0.07;
    return { range: [u0, Math.min(0.98, u1)], name: segments[siak].name };
  }
  const anyBridge = segments.findIndex((s) => /jembatan/i.test(s.name));
  if (anyBridge >= 0) {
    const u0 = segments[anyBridge].u;
    const u1 = anyBridge + 1 < segments.length ? Math.min(0.96, Math.max(u0 + 0.06, segments[anyBridge + 1].u)) : u0 + 0.07;
    return { range: [u0, Math.min(0.98, u1)], name: segments[anyBridge].name };
  }
  return { range: fallbackRange, name: fallbackName };
}

export function getStreetNameAtU(route: RouteData, u: number): string {
  const nu = ((u % 1) + 1) % 1;
  const segs = route.streetSegments;
  if (!segs || segs.length === 0) return route.title;
  let cur = segs[0].name;
  for (let i = 0; i < segs.length; i++) {
    if (segs[i].u <= nu) cur = segs[i].name;
    else break;
  }
  return cur;
}

export function getGeoAtU(route: RouteData, u: number): { lat: number; lon: number } {
  const coords = route.geoCoords;
  if (!coords || coords.length === 0) return { lat: 0.5175, lon: 101.4470 };
  const nu = ((u % 1) + 1) % 1;
  const f = nu * coords.length;
  const i0 = Math.floor(f) % coords.length;
  const i1 = (i0 + 1) % coords.length;
  const t = f - Math.floor(f);
  return {
    lon: coords[i0][0] + (coords[i1][0] - coords[i0][0]) * t,
    lat: coords[i0][1] + (coords[i1][1] - coords[i0][1]) * t,
  };
}

export async function queryOsrmNearestRoad(
  lat: number,
  lon: number,
): Promise<{ name: string; lat: number; lon: number; distanceM: number }> {
  const url = `https://router.project-osrm.org/nearest/v1/driving/${lon.toFixed(6)},${lat.toFixed(6)}?number=1`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('bad status');
    const json = (await res.json()) as {
      code?: string;
      waypoints?: { name?: string; location?: [number, number]; distance?: number }[];
    };
    const wp = json?.waypoints?.[0];
    if (json?.code !== 'Ok' || !wp?.location) throw new Error('no wp');
    return {
      name: wp.name?.trim() || 'Jalan / Gang Tanpa Nama (OSM)',
      lon: wp.location[0],
      lat: wp.location[1],
      distanceM: Math.round(wp.distance ?? 0),
    };
  } catch {
    return {
      name: 'Titik Peta Riau',
      lat,
      lon,
      distanceM: 0,
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export function getFallbackRoute(mode: MissionMode): RouteData {
  const isKota = mode === 'kota';
  const waypoints = isKota ? KOTA_WAYPOINTS : AKAP_WAYPOINTS;
  const geoCoords = isKota ? KOTA_OFFLINE_GEO : AKAP_OFFLINE_GEO;
  const streetSegments = isKota ? KOTA_OFFLINE_STREETS : AKAP_OFFLINE_STREETS;
  const basePois = isKota ? KOTA_POIS : AKAP_POIS;
  const snappedPois = snapPoisToCoords(basePois, geoCoords);
  return {
    mode,
    title: isKota ? 'Kota Pekanbaru' : 'AKAP Lintas Riau',
    subtitle: isKota
      ? 'Sudirman · Jembatan Siak III · Jl. Riau · Mall SKA'
      : 'Pekanbaru · Terminal BRPS · Air Tiris · Bangkinang',
    source: 'osrm-offline',
    worldPoints: projectGeoToWorld(geoCoords, isKota ? 235 : 295, waypoints),
    geoCoords,
    streetSegments,
    realKm: isKota ? 27.7 : 135.5,
    pois: snappedPois,
    bridgeURange: isKota ? [0.21, 0.29] : [0.47, 0.55],
    bridgeName: isKota ? 'Jembatan Siak III' : 'Jembatan Sungai Kampar',
  };
}

export async function fetchOsrmRiauRoute(mode: MissionMode): Promise<RouteData> {
  const fallback = getFallbackRoute(mode);
  const waypoints = mode === 'kota' ? KOTA_WAYPOINTS : AKAP_WAYPOINTS;
  const coordStr = [...waypoints, waypoints[0]]
    .map((w) => `${w.lon.toFixed(5)},${w.lat.toFixed(5)}`)
    .join(';');

  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return fallback;

    const json = (await res.json()) as {
      code?: string;
      routes?: {
        distance?: number;
        geometry?: { coordinates?: [number, number][] };
        legs?: { steps?: { name?: string; geometry?: { coordinates?: [number, number][] } }[] }[];
      }[];
    };
    const route = json?.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (json?.code !== 'Ok' || !coords || coords.length < 16) {
      return fallback;
    }

    const trimmed = coords.length > 2 ? coords.slice(0, -1) : coords;
    const worldPoints = projectGeoToWorld(trimmed, mode === 'kota' ? 235 : 295, waypoints);
    if (worldPoints.length < 12) return fallback;

    const streetSegments = buildStreetSegments(route?.legs, trimmed, fallback.streetSegments);
    const snappedPois = snapPoisToCoords(fallback.pois, trimmed);
    const bridgeInfo = findBridgeRange(streetSegments, fallback.bridgeURange, fallback.bridgeName);
    const realKm = route?.distance ? Math.max(12, Math.round((route.distance / 1000) * 10) / 10) : fallback.realKm;

    return {
      ...fallback,
      source: 'osrm-live',
      worldPoints,
      geoCoords: trimmed,
      streetSegments,
      pois: snappedPois,
      bridgeURange: bridgeInfo.range,
      bridgeName: bridgeInfo.name,
      realKm,
    };
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timer);
  }
}
