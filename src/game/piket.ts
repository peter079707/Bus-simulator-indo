import { RIAU_ROUTE_LIST } from './osrm';
import type { DailyPiketInfo, NpcColleague } from './types';

const COLLEAGUE_POOL: { driverName: string; poName: string; liveryHex: number; accentHex: string }[] = [
  { driverName: 'Pak Hendra', poName: 'Trans Metro Riau', liveryHex: 0x0f766e, accentHex: '#2dd4bf' },
  { driverName: 'Bang Rizki', poName: 'Lancang Kuning', liveryHex: 0xd97706, accentHex: '#fbbf24' },
  { driverName: 'Pak Suryadi', poName: 'Siak Jaya Express', liveryHex: 0x1d4ed8, accentHex: '#60a5fa' },
  { driverName: 'Bang Arif', poName: 'Rokan Indah', liveryHex: 0xb91c1c, accentHex: '#f87171' },
  { driverName: 'Pak Zulkifli', poName: 'Kampar Utama', liveryHex: 0x15803d, accentHex: '#4ade80' },
  { driverName: 'Bang Dani', poName: 'Melayu Perkasa', liveryHex: 0x6d28d9, accentHex: '#c084fc' },
];

const SHIFT_PRESETS = [
  { label: 'Shift Pagi', startHour: 6.5 },
  { label: 'Shift Siang', startHour: 11.5 },
  { label: 'Shift Sore', startHour: 15.5 },
];

/** Deterministic daily piket generator: assigns one real Riau route & active NPC colleague roster per workday */
export function buildDailyPiket(day: number, level: number, lastRouteId = ''): DailyPiketInfo {
  const safeDay = Math.max(1, Math.floor(day));
  const kotaRoutes = RIAU_ROUTE_LIST.filter((r) => r.mode === 'kota');
  const akapRoutes = RIAU_ROUTE_LIST.filter((r) => r.mode === 'akap');

  // Early days prioritize Bus Kota Pekanbaru; every 3rd day (or higher level) rotates in AKAP Lintas Riau!
  const assignAkap = akapRoutes.length > 0 && (safeDay % 3 === 0 || (level >= 3 && safeDay % 2 === 0));
  const pool = assignAkap ? akapRoutes : kotaRoutes.length > 0 ? kotaRoutes : RIAU_ROUTE_LIST;

  let idx = ((safeDay - 1) * 5 + 2) % pool.length;
  let picked = pool[idx];
  if (picked.id === lastRouteId && pool.length > 1) {
    idx = (idx + 1) % pool.length;
    picked = pool[idx];
  }

  const shift = SHIFT_PRESETS[(safeDay - 1) % SHIFT_PRESETS.length];
  const stopsGoal = picked.mode === 'akap' ? 4 : 3;
  const baseSalaryRp = picked.mode === 'akap' ? 185000 + safeDay * 8000 : 115000 + safeDay * 6000;

  // Pick 4 active NPC colleague buses sharing the Riau road network today
  const colleagues: NpcColleague[] = [];
  for (let i = 0; i < 4; i++) {
    const c = COLLEAGUE_POOL[(safeDay + i) % COLLEAGUE_POOL.length];
    const r = RIAU_ROUTE_LIST[(safeDay * 3 + i * 4) % RIAU_ROUTE_LIST.length];
    colleagues.push({
      id: `npc-${i}`,
      driverName: c.driverName,
      poName: c.poName,
      lineCode: r.id.toUpperCase().slice(0, 4),
      routeTitle: r.title,
      liveryHex: c.liveryHex,
      accentHex: c.accentHex,
    });
  }

  return {
    day: safeDay,
    routeId: picked.id,
    routeTitle: picked.title,
    routeRegion: picked.region,
    routeSubtitle: picked.subtitle,
    mode: picked.mode,
    realKm: picked.realKm,
    stopsGoal,
    baseSalaryRp,
    shiftStartHour: shift.startHour,
    shiftLabel: shift.label,
    colleagues,
  };
}
