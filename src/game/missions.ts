import type { MissionDef, MissionProgressView, SaveData } from './types';

/** Authentic Warung Simulator-inspired story quests (WhatsApp family, Mandor Pool, Citizen requests) */
export const STORY_MISSIONS: MissionDef[] = [
  {
    id: 'story-listrik-rumah',
    kind: 'story',
    sender: 'Bu Sari',
    senderRole: 'Keluarga · Rumah',
    title: 'Bayar Listrik & Sekolah',
    message:
      'Bang, minggu ini ada tagihan listrik sama uang buku adek. Tolong kejar ongkos narik Rp 180.000 hari ini ya, hati-hati di jalan!',
    metric: 'dailyEarnings',
    target: 180000,
    unitLabel: 'Rp',
    rewardRp: 150000,
    rewardXp: 120,
    rewardRating: 0.15,
    accentColor: '#f59e0b',
  },
  {
    id: 'story-warga-unri',
    kind: 'story',
    sender: 'Dina (Mhs UNRI)',
    senderRole: 'Warga Pekanbaru',
    title: 'Langganan Warga Riau',
    message:
      'Pak Sopir, bus Bapak nyaman banget! Bantu angkut total 20 penumpang biar makin dikenal warga Pekanbaru.',
    metric: 'totalPassengers',
    target: 20,
    unitLabel: 'orang',
    rewardRp: 240000,
    rewardXp: 160,
    rewardRating: 0.2,
    accentColor: '#38bdf8',
  },
  {
    id: 'story-ceklok-disiplin',
    kind: 'story',
    sender: 'Pak Haris',
    senderRole: 'Mandor Pool PO',
    title: 'Disiplin Absen Ceklok',
    message:
      'Bagus! Selesaikan minimal 2 shift piket penuh dan ceklok keluar tepat waktu. Kantor siap kasih insentif kerajinan.',
    metric: 'totalShiftsDone',
    target: 2,
    unitLabel: 'shift',
    rewardRp: 320000,
    rewardXp: 200,
    rewardRating: 0.2,
    accentColor: '#34d399',
  },
  {
    id: 'story-mes-nyaman',
    kind: 'story',
    sender: 'Bang Hendra',
    senderRole: 'Rekan Piket PO',
    title: 'Rapikan Kamar Mes PO',
    message:
      'Biar badan nggak gampang stres habis narik jauh, beli minimal 2 barang di Kamar Sopir (kopi, AC, atau springbed).',
    metric: 'roomItems',
    target: 2,
    unitLabel: 'barang',
    rewardRp: 280000,
    rewardXp: 180,
    rewardRating: 0.15,
    accentColor: '#c084fc',
  },
  {
    id: 'story-rating-bintang',
    kind: 'story',
    sender: 'Manajemen PO Riau',
    senderRole: 'Kantor Pusat',
    title: 'Bus Favorit Bintang 4.2',
    message:
      'Penumpang mulai kasih ulasan! Jaga keselamatan & fasilitas AC/TV sampai Rating PO kita menyentuh 4.2 bintang.',
    metric: 'poRating',
    target: 4.2,
    unitLabel: '★',
    rewardRp: 500000,
    rewardXp: 300,
    rewardRating: 0.25,
    accentColor: '#fbbf24',
  },
];

/** Rotated daily quests — fresh every workday like Warung Simulator's daily orders */
export function buildDailyMissions(day: number, routeTitle: string): MissionDef[] {
  const safeDay = Math.max(1, Math.floor(day));
  const stopGoal = 2 + (safeDay % 2); // 2 or 3
  const paxGoal = 6 + (safeDay % 3) * 3; // 6, 9, or 12
  const earnGoal = 120000 + (safeDay % 4) * 45000;

  return [
    {
      id: `daily-d${safeDay}-stops`,
      kind: 'daily',
      sender: 'Pak Haris',
      senderRole: 'Mandor Pool',
      title: `Target Halte Hari ${safeDay}`,
      message: `Layani minimal ${stopGoal} halte penumpang hari ini di jalur ${routeTitle}. Buka pintu di zona halte sampai selesai.`,
      metric: 'dailyStopsServed',
      target: stopGoal,
      unitLabel: 'halte',
      rewardRp: 95000 + safeDay * 5000,
      rewardXp: 70,
      rewardRating: 0.1,
      accentColor: '#f59e0b',
    },
    {
      id: `daily-d${safeDay}-pax`,
      kind: 'daily',
      sender: 'Penumpang Setia',
      senderRole: 'Ulasan Warga',
      title: `Jemput ${paxGoal} Penumpang`,
      message: `Warga lagi ramai menunggu! Jemput total ${paxGoal} penumpang hari ini biar antrean halte lancar.`,
      metric: 'dailyPaxServed',
      target: paxGoal,
      unitLabel: 'orang',
      rewardRp: 115000 + safeDay * 6000,
      rewardXp: 85,
      rewardRating: 0.12,
      accentColor: '#38bdf8',
    },
    {
      id: `daily-d${safeDay}-safe`,
      kind: 'daily',
      sender: 'Mekanik Bengkel',
      senderRole: 'Pool Depo',
      title: 'Setir Halus Tanpa Nabrak',
      message:
        safeDay % 2 === 0
          ? `Kejar setoran ongkos harian minimal Rp ${Math.round(earnGoal / 1000)}.000 hari ini!`
          : 'Pertahankan Skor Keselamatan di atas 88% selama bertugas biar suspensi & bodi bus tetap mulus.',
      metric: safeDay % 2 === 0 ? 'dailyEarnings' : 'safetyScore',
      target: safeDay % 2 === 0 ? earnGoal : 88,
      unitLabel: safeDay % 2 === 0 ? 'Rp' : '%',
      rewardRp: 110000 + safeDay * 5000,
      rewardXp: 80,
      rewardRating: 0.1,
      accentColor: '#34d399',
    },
  ];
}

export interface LiveMissionStats {
  safetyScore: number;
  bodyHealth: number;
  routeTitle: string;
}

export function getRatingFareMultiplier(poRating: number): number {
  const clamped = Math.max(1, Math.min(5, poRating));
  return 0.9 + (clamped - 1) * 0.1125; // 1.0★ = 0.90×, 3.0★ = 1.125×, 5.0★ = 1.35×
}

export function evaluateMissions(save: SaveData, live: LiveMissionStats): MissionProgressView[] {
  const allDefs = [...buildDailyMissions(save.shiftDay, live.routeTitle), ...STORY_MISSIONS];
  const dailyDone = new Set(save.lastMissionDay === save.shiftDay ? save.claimedDailyIds : []);
  const storyDone = new Set(save.claimedStoryIds);

  return allDefs.map((def) => {
    let current = 0;
    switch (def.metric) {
      case 'dailyEarnings':
        current = save.dailyEarnings;
        break;
      case 'dailyStopsServed':
        current = save.dailyStopsServed;
        break;
      case 'dailyPaxServed':
        current = save.dailyPaxServed;
        break;
      case 'totalShiftsDone':
        current = save.totalShiftsDone;
        break;
      case 'totalPassengers':
        current = save.totalPassengers;
        break;
      case 'ownedBuses':
        current = save.ownedBusIds.length;
        break;
      case 'roomItems':
        current = save.roomItems.length;
        break;
      case 'poRating':
        current = Math.round(save.poRating * 10) / 10;
        break;
      case 'safetyScore':
        current = Math.round(live.safetyScore);
        break;
      case 'bodyHealth':
        current = Math.round(live.bodyHealth);
        break;
    }

    const claimed = def.kind === 'daily' ? dailyDone.has(def.id) : storyDone.has(def.id);
    const completed = current >= def.target;
    const pct = Math.max(0, Math.min(100, Math.round((current / Math.max(1, def.target)) * 100)));
    return {
      ...def,
      current,
      pct: claimed ? 100 : pct,
      completed,
      claimed,
      claimable: completed && !claimed,
    };
  });
}
