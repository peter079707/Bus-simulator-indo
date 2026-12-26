import type { MissionMode, RouteData, RouteOptionMeta, RoutePoi, StreetSegment } from './types';

interface Waypoint {
  lat: number;
  lon: number;
  elev: number;
}

interface RiauRouteDef {
  id: string;
  mode: MissionMode;
  title: string;
  region: string;
  kecamatan: string;
  badge: string;
  subtitle: string;
  realKm: number;
  targetRadius: number;
  waypoints: Waypoint[];
  pois: RoutePoi[];
  streets: StreetSegment[];
  bridgeURange: [number, number];
  bridgeName: string;
  offlineGeo?: [number, number][];
}

// Verified OpenStreetMap GeoJSON offline samples for the two core flagship loops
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

// Complete Riau Province route catalog: 12 Kota/Kecamatan Pekanbaru + 14 AKAP Lintas Kabupaten/Kota
const RIAU_ROUTES: RiauRouteDef[] = [
  // ================= KOTA & KECAMATAN PEKANBARU =================
  {
    id: 'pku-sudirman',
    mode: 'kota',
    title: 'Sudirman – Siak III',
    region: 'Pekanbaru Kota',
    kecamatan: 'Pekanbaru Kota · Lima Puluh · Senapelan · Payung Sekaki · Bukit Raya',
    badge: 'PKU 1',
    subtitle: 'Sudirman · Jembatan Siak III · Jl. Riau · Mall SKA',
    realKm: 27.7,
    targetRadius: 235,
    bridgeURange: [0.21, 0.29],
    bridgeName: 'Jembatan Siak III',
    offlineGeo: KOTA_OFFLINE_GEO,
    waypoints: [
      { lat: 0.5175, lon: 101.44695, elev: 2.0 },
      { lat: 0.5320, lon: 101.44745, elev: 2.6 },
      { lat: 0.5382, lon: 101.44080, elev: 3.4 },
      { lat: 0.5438, lon: 101.43420, elev: 5.8 },
      { lat: 0.5364, lon: 101.43420, elev: 2.4 },
      { lat: 0.4998, lon: 101.41940, elev: 3.1 },
      { lat: 0.4783, lon: 101.45470, elev: 2.3 },
      { lat: 0.4994, lon: 101.45490, elev: 2.9 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Sudirman', region: 'Pekanbaru Kota', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.44695, lineCode: 'P1', subtitle: 'Kantor Gubernur · Keberangkatan awal' },
      { index: 1, name: 'Halte Mal Pekanbaru', region: 'Lima Puluh', kind: 'stop', u: 0.06, lat: 0.5320, lon: 101.44745, lineCode: 'K1', subtitle: 'Pusat bisnis & belanja Pekanbaru' },
      { index: 2, name: 'Tepian Jembatan Siak III', region: 'Senapelan', kind: 'stop', u: 0.17, lat: 0.5438, lon: 101.43420, lineCode: 'K1', subtitle: 'Penyeberangan Sungai Siak' },
      { index: 3, name: 'RM Melayu Lancang', region: 'Jl. Riau', kind: 'rm', u: 0.31, lat: 0.5364, lon: 101.43420, lineCode: 'RM', subtitle: 'Istirahat makan & pulihkan energi' },
      { index: 4, name: 'Halte Mall SKA', region: 'Payung Sekaki', kind: 'stop', u: 0.49, lat: 0.4998, lon: 101.41940, lineCode: 'K2', subtitle: 'Simpang Tuanku Tambusai ramai' },
      { index: 5, name: 'SPBU & Bengkel MTQ', region: 'Bukit Raya', kind: 'spbu', u: 0.73, lat: 0.4783, lon: 101.45470, lineCode: 'SPBU', subtitle: 'BBM, tidur istirahat & perbaikan' },
      { index: 6, name: 'Halte Harapan Raya', region: 'Bukit Raya', kind: 'stop', u: 0.85, lat: 0.4994, lon: 101.45490, lineCode: 'K2', subtitle: 'Koridor Flyover Sudirman' },
    ],
    streets: [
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
    ],
  },
  {
    id: 'pku-panam',
    mode: 'kota',
    title: 'Panam – Tampan – UNRI',
    region: 'Kec. Tuah Madani',
    kecamatan: 'Tuah Madani · Binawidya · Payung Sekaki · Marpoyan Damai',
    badge: 'PKU 2',
    subtitle: 'Terminal BRPS · UNRI · Garuda Sakti · Stadion Utama',
    realKm: 24.5,
    targetRadius: 235,
    bridgeURange: [0.44, 0.51],
    bridgeName: 'Flyover Pasar Pagi Arengka',
    waypoints: [
      { lat: 0.5020, lon: 101.3891, elev: 2.6 }, // Terminal BRPS
      { lat: 0.4998, lon: 101.4194, elev: 3.1 }, // Mall SKA
      { lat: 0.4646, lon: 101.3905, elev: 2.8 }, // Simpang Tabek Gadang
      { lat: 0.4660, lon: 101.3675, elev: 3.2 }, // UNRI Panam
      { lat: 0.4642, lon: 101.3432, elev: 4.0 }, // Simpang Garuda Sakti
      { lat: 0.4832, lon: 101.3772, elev: 3.4 }, // Stadion Utama Riau
    ],
    pois: [
      { index: 0, name: 'Pool Depo BRPS', region: 'Payung Sekaki', kind: 'pool', u: 0.0, lat: 0.5020, lon: 101.3891, lineCode: 'P2', subtitle: 'Terminal Bandar Raya Payung Sekaki' },
      { index: 1, name: 'Halte Mall SKA', region: 'Tuanku Tambusai', kind: 'stop', u: 0.16, lat: 0.4998, lon: 101.4194, lineCode: 'K3', subtitle: 'Persimpangan utama Arengka' },
      { index: 2, name: 'Halte Tabek Gadang', region: 'Binawidya', kind: 'stop', u: 0.34, lat: 0.4646, lon: 101.3905, lineCode: 'K3', subtitle: 'Koridor padat mahasiswa & warga' },
      { index: 3, name: 'SPBU & Bengkel Panam', region: 'Tuah Madani', kind: 'spbu', u: 0.50, lat: 0.4660, lon: 101.3675, lineCode: 'SPBU', subtitle: 'Isi BBM, servis & istirahat' },
      { index: 4, name: 'RM Ampera Panam', region: 'Garuda Sakti', kind: 'rm', u: 0.68, lat: 0.4642, lon: 101.3432, lineCode: 'RM', subtitle: 'Singgahan makan koridor barat' },
      { index: 5, name: 'Stadion Utama Riau', region: 'SM Amin', kind: 'stop', u: 0.85, lat: 0.4832, lon: 101.3772, lineCode: 'K3', subtitle: 'Kompleks olahraga PON Riau' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Tuanku Tambusai' },
      { u: 0.18, name: 'Jalan Soekarno Hatta' },
      { u: 0.36, name: 'Jalan HR. Soebrantas' },
      { u: 0.62, name: 'Jalan Garuda Sakti' },
      { u: 0.82, name: 'Jalan SM Amin' },
    ],
  },
  {
    id: 'pku-rumbai',
    mode: 'kota',
    title: 'Rumbai – Siak IV',
    region: 'Kec. Rumbai',
    kecamatan: 'Rumbai · Rumbai Barat · Senapelan · Lima Puluh',
    badge: 'PKU 3',
    subtitle: 'Jembatan Siak IV · Umban Sari · Danau Buatan · Yos Sudarso',
    realKm: 22.8,
    targetRadius: 235,
    bridgeURange: [0.16, 0.25],
    bridgeName: 'Jembatan Siak IV (Marhum Bukit)',
    waypoints: [
      { lat: 0.5175, lon: 101.4470, elev: 2.0 }, // Kantor Gubernur
      { lat: 0.5356, lon: 101.4549, elev: 6.2 }, // Jembatan Siak IV
      { lat: 0.5685, lon: 101.4451, elev: 3.4 }, // Umban Sari / PCR Rumbai
      { lat: 0.5835, lon: 101.4525, elev: 5.5 }, // Danau Buatan / Lembah Sari
      { lat: 0.5565, lon: 101.4305, elev: 3.0 }, // Jl. Yos Sudarso
      { lat: 0.5378, lon: 101.4410, elev: 2.4 }, // Senapelan
    ],
    pois: [
      { index: 0, name: 'Pool Depo Sudirman', region: 'Lima Puluh', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4470, lineCode: 'P3', subtitle: 'Pusat kota arah Rumbai' },
      { index: 1, name: 'Halte Jembatan Siak IV', region: 'Rumbai Pesisir', kind: 'stop', u: 0.18, lat: 0.5356, lon: 101.4549, lineCode: 'K4', subtitle: 'Ikon kabel-stay Sungai Siak' },
      { index: 2, name: 'Kampus PCR Umban Sari', region: 'Rumbai', kind: 'stop', u: 0.38, lat: 0.5685, lon: 101.4451, lineCode: 'K4', subtitle: 'Kawasan kampus & Chevron lama' },
      { index: 3, name: 'RM Tepian Danau Buatan', region: 'Lembah Sari', kind: 'rm', u: 0.54, lat: 0.5835, lon: 101.4525, lineCode: 'RM', subtitle: 'Wisata Danau Khayangan Rumbai' },
      { index: 4, name: 'SPBU & Bengkel Yos Sudarso', region: 'Rumbai Barat', kind: 'spbu', u: 0.74, lat: 0.5565, lon: 101.4305, lineCode: 'SPBU', subtitle: 'BBM, istirahat & perbaikan' },
      { index: 5, name: 'Halte Pasar Senapelan', region: 'Senapelan', kind: 'stop', u: 0.88, lat: 0.5378, lon: 101.4410, lineCode: 'K4', subtitle: 'Kawasan kota tua Pekanbaru' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Jenderal Sudirman' },
      { u: 0.15, name: 'Jembatan Siak IV' },
      { u: 0.32, name: 'Jalan Umban Sari' },
      { u: 0.50, name: 'Jalan Danau Buatan' },
      { u: 0.70, name: 'Jalan Yos Sudarso' },
      { u: 0.88, name: 'Jalan Senapelan' },
    ],
  },
  {
    id: 'pku-tenayan',
    mode: 'kota',
    title: 'Tenayan Raya – Kulim',
    region: 'Kec. Tenayan Raya',
    kecamatan: 'Tenayan Raya · Kulim · Sail · Bukit Raya',
    badge: 'PKU 4',
    subtitle: 'Harapan Raya · Hangtuah · Kompleks Perkantoran Tenayan · Kulim',
    realKm: 26.4,
    targetRadius: 235,
    bridgeURange: [0.58, 0.65],
    bridgeName: 'Jembatan Sail Tenayan',
    waypoints: [
      { lat: 0.4783, lon: 101.4547, elev: 2.3 }, // MTQ Sudirman
      { lat: 0.4966, lon: 101.4782, elev: 2.8 }, // Harapan Raya
      { lat: 0.5122, lon: 101.4745, elev: 3.1 }, // Hangtuah Sail
      { lat: 0.5334, lon: 101.5220, elev: 5.0 }, // Kompleks Tenayan Raya
      { lat: 0.4875, lon: 101.5190, elev: 4.4 }, // Kulim / Jl. Badak
      { lat: 0.4605, lon: 101.4535, elev: 2.9 }, // Pasir Putih / Marpoyan
    ],
    pois: [
      { index: 0, name: 'Pool Depo MTQ', region: 'Bukit Raya', kind: 'pool', u: 0.0, lat: 0.4783, lon: 101.4547, lineCode: 'P4', subtitle: 'Titik awal koridor timur' },
      { index: 1, name: 'Halte Harapan Raya', region: 'Bukit Raya', kind: 'stop', u: 0.17, lat: 0.4966, lon: 101.4782, lineCode: 'K5', subtitle: 'Jalan Imam Munandar ramai' },
      { index: 2, name: 'Halte Hangtuah', region: 'Sail', kind: 'stop', u: 0.34, lat: 0.5122, lon: 101.4745, lineCode: 'K5', subtitle: 'Arah kawasan pemerintahan baru' },
      { index: 3, name: 'Perkantoran Tenayan Raya', region: 'Tenayan Raya', kind: 'stop', u: 0.54, lat: 0.5334, lon: 101.5220, lineCode: 'K5', subtitle: 'Kompleks Pemko Pekanbaru' },
      { index: 4, name: 'SPBU & Bengkel Kulim', region: 'Kulim', kind: 'spbu', u: 0.72, lat: 0.4875, lon: 101.5190, lineCode: 'SPBU', subtitle: 'BBM, istirahat & bengkel timur' },
      { index: 5, name: 'RM Patin Pasir Putih', region: 'Marpoyan', kind: 'rm', u: 0.87, lat: 0.4605, lon: 101.4535, lineCode: 'RM', subtitle: 'Makan siang gulai patin Riau' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Jenderal Sudirman' },
      { u: 0.16, name: 'Jalan Imam Munandar (Harapan Raya)' },
      { u: 0.33, name: 'Jalan Hangtuah Ujung' },
      { u: 0.52, name: 'Jalan Badak Tenayan' },
      { u: 0.72, name: 'Jalan Lintas Timur Kulim' },
      { u: 0.88, name: 'Jalan Kaharuddin Nasution' },
    ],
  },
  {
    id: 'pku-marpoyan',
    mode: 'kota',
    title: 'Bandara SSK II – Sail',
    region: 'Kec. Marpoyan Damai',
    kecamatan: 'Marpoyan Damai · Bukit Raya · Sail · Pekanbaru Kota',
    badge: 'PKU 5',
    subtitle: 'Bandara Sultan Syarif Kasim II · Kaharuddin Nasution · Pasar Bawah',
    realKm: 19.6,
    targetRadius: 230,
    bridgeURange: [0.35, 0.42],
    bridgeName: 'Flyover Simpang Tiga',
    waypoints: [
      { lat: 0.4608, lon: 101.4446, elev: 2.5 }, // Bandara SSK II
      { lat: 0.4530, lon: 101.4555, elev: 2.9 }, // Simpang Tiga
      { lat: 0.4783, lon: 101.4547, elev: 2.4 }, // MTQ Sudirman
      { lat: 0.5150, lon: 101.4570, elev: 2.7 }, // Taman Kota / Diponegoro
      { lat: 0.5210, lon: 101.4605, elev: 2.1 }, // Sail / Pasar Bawah
      { lat: 0.4820, lon: 101.4250, elev: 3.1 }, // Jl. Arifin Ahmad
    ],
    pois: [
      { index: 0, name: 'Pool Bandara SSK II', region: 'Marpoyan Damai', kind: 'pool', u: 0.0, lat: 0.4608, lon: 101.4446, lineCode: 'B1', subtitle: 'Kedatangan Bandara Pekanbaru' },
      { index: 1, name: 'Halte Simpang Tiga', region: 'Bukit Raya', kind: 'stop', u: 0.16, lat: 0.4530, lon: 101.4555, lineCode: 'B1', subtitle: 'Koridor Kaharuddin Nasution' },
      { index: 2, name: 'Halte MTQ Sudirman', region: 'Bukit Raya', kind: 'stop', u: 0.34, lat: 0.4783, lon: 101.4547, lineCode: 'B1', subtitle: 'Pusat kebudayaan Riau' },
      { index: 3, name: 'RM Melayu Diponegoro', region: 'Sail', kind: 'rm', u: 0.52, lat: 0.5150, lon: 101.4570, lineCode: 'RM', subtitle: 'Istirahat dekat Taman Kota' },
      { index: 4, name: 'Halte Pasar Bawah', region: 'Sail', kind: 'stop', u: 0.67, lat: 0.5210, lon: 101.4605, lineCode: 'B1', subtitle: 'Pusat oleh-oleh khas Riau' },
      { index: 5, name: 'SPBU Arifin Ahmad', region: 'Marpoyan Damai', kind: 'spbu', u: 0.85, lat: 0.4820, lon: 101.4250, lineCode: 'SPBU', subtitle: 'BBM & perbaikan armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Bandara SSK II' },
      { u: 0.16, name: 'Jalan Kaharuddin Nasution' },
      { u: 0.34, name: 'Jalan Jenderal Sudirman' },
      { u: 0.52, name: 'Jalan Diponegoro' },
      { u: 0.68, name: 'Jalan Saleh Abbas' },
      { u: 0.84, name: 'Jalan Arifin Ahmad' },
    ],
  },
  {
    id: 'pku-sukajadi',
    mode: 'kota',
    title: 'Sukajadi – Kampung Tengah',
    region: 'Kec. Sukajadi',
    kecamatan: 'Sukajadi · Senapelan · Pekanbaru Kota',
    badge: 'PKU 6',
    subtitle: 'Jl. Melur · Nangka · Ahmad Yani · Cut Nyak Dien',
    realKm: 18.2,
    targetRadius: 225,
    bridgeURange: [0.42, 0.49],
    bridgeName: 'Flyover Tuanku Tambusai',
    waypoints: [
      { lat: 0.5175, lon: 101.4470, elev: 2.2 },
      { lat: 0.5180, lon: 101.4305, elev: 2.8 },
      { lat: 0.5105, lon: 101.4255, elev: 3.1 },
      { lat: 0.5285, lon: 101.4300, elev: 2.9 },
      { lat: 0.5345, lon: 101.4405, elev: 2.5 },
      { lat: 0.5240, lon: 101.4445, elev: 2.4 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Sukajadi', region: 'Sukajadi', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4470, lineCode: 'K6', subtitle: 'Keberangkatan pusat Sukajadi' },
      { index: 1, name: 'Halte Pasar Sukajadi', region: 'Sukajadi', kind: 'stop', u: 0.19, lat: 0.5180, lon: 101.4305, lineCode: 'K6', subtitle: 'Jl. Melur & Rajawali ramai' },
      { index: 2, name: 'Halte Nangka – Tambusai', region: 'Kampung Tengah', kind: 'stop', u: 0.36, lat: 0.5105, lon: 101.4255, lineCode: 'K6', subtitle: 'Koridor niaga Tuanku Tambusai' },
      { index: 3, name: 'RM Sate Kampung Tengah', region: 'Sukajadi', kind: 'rm', u: 0.54, lat: 0.5285, lon: 101.4300, lineCode: 'RM', subtitle: 'Kuliner & rehat siang' },
      { index: 4, name: 'Halte Pasar Kodim', region: 'Senapelan', kind: 'stop', u: 0.72, lat: 0.5345, lon: 101.4405, lineCode: 'K6', subtitle: 'Dekat Ahmad Yani Pekanbaru' },
      { index: 5, name: 'SPBU & Bengkel Cut Nyak Dien', region: 'Pekanbaru Kota', kind: 'spbu', u: 0.87, lat: 0.5240, lon: 101.4445, lineCode: 'SPBU', subtitle: 'BBM & perbaikan armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Cut Nyak Dien' },
      { u: 0.18, name: 'Jalan Rajawali Sukajadi' },
      { u: 0.36, name: 'Jalan Tuanku Tambusai' },
      { u: 0.56, name: 'Jalan Durian Sukajadi' },
      { u: 0.74, name: 'Jalan Ahmad Yani' },
    ],
  },
  {
    id: 'pku-palas-rumbai-barat',
    mode: 'kota',
    title: 'Palas – Rumbai Barat',
    region: 'Kec. Rumbai Barat',
    kecamatan: 'Rumbai Barat · Palas · Payung Sekaki · Rumbai',
    badge: 'PKU 7',
    subtitle: 'Stadion Kaharuddin · Agrowisata Palas · Siak II',
    realKm: 25.4,
    targetRadius: 240,
    bridgeURange: [0.62, 0.70],
    bridgeName: 'Jembatan Siak II',
    waypoints: [
      { lat: 0.5450, lon: 101.4040, elev: 3.1 },
      { lat: 0.5780, lon: 101.3910, elev: 5.4 },
      { lat: 0.5920, lon: 101.4150, elev: 6.1 },
      { lat: 0.5690, lon: 101.4305, elev: 3.6 },
      { lat: 0.5410, lon: 101.4155, elev: 4.5 },
      { lat: 0.5215, lon: 101.4060, elev: 3.0 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Palas', region: 'Rumbai Barat', kind: 'pool', u: 0.0, lat: 0.5450, lon: 101.4040, lineCode: 'K7', subtitle: 'Terminal barat Sungai Siak' },
      { index: 1, name: 'Agrowisata Palas', region: 'Palas', kind: 'stop', u: 0.19, lat: 0.5780, lon: 101.3910, lineCode: 'K7', subtitle: 'Kawasan wisata hijau Pekanbaru' },
      { index: 2, name: 'Stadion Kaharuddin Nasution', region: 'Rumbai', kind: 'stop', u: 0.38, lat: 0.5920, lon: 101.4150, lineCode: 'K7', subtitle: 'Stadion bersejarah Rumbai' },
      { index: 3, name: 'RM Tepian Palas', region: 'Rumbai Barat', kind: 'rm', u: 0.55, lat: 0.5690, lon: 101.4305, lineCode: 'RM', subtitle: 'Istirahat makan tepi jalan' },
      { index: 4, name: 'Halte Jembatan Siak II', region: 'Payung Sekaki', kind: 'stop', u: 0.72, lat: 0.5410, lon: 101.4155, lineCode: 'K7', subtitle: 'Jembatan barat Sungai Siak' },
      { index: 5, name: 'SPBU & Bengkel Siak II', region: 'Payung Sekaki', kind: 'spbu', u: 0.86, lat: 0.5215, lon: 101.4060, lineCode: 'SPBU', subtitle: 'Isi BBM & servis mesin' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Palas Raya' },
      { u: 0.20, name: 'Jalan Agrowisata' },
      { u: 0.40, name: 'Jalan Yos Sudarso Rumbai' },
      { u: 0.64, name: 'Jembatan Siak II' },
      { u: 0.84, name: 'Jalan Riau Ujung' },
    ],
  },
  {
    id: 'pku-limapuluh-pesisir',
    mode: 'kota',
    title: 'Lima Puluh – Tanjung Rhu',
    region: 'Kec. Lima Puluh',
    kecamatan: 'Lima Puluh · Pesisir · Tanjung Rhu · Sail',
    badge: 'PKU 8',
    subtitle: 'Tanjung Rhu · Pelabuhan Sungai Duku · Sutomo',
    realKm: 16.8,
    targetRadius: 220,
    bridgeURange: [0.30, 0.37],
    bridgeName: 'Jembatan Sungai Duku',
    waypoints: [
      { lat: 0.5290, lon: 101.4540, elev: 2.2 },
      { lat: 0.5380, lon: 101.4660, elev: 2.6 },
      { lat: 0.5355, lon: 101.4745, elev: 3.1 },
      { lat: 0.5220, lon: 101.4710, elev: 2.4 },
      { lat: 0.5170, lon: 101.4590, elev: 2.5 },
      { lat: 0.5245, lon: 101.4485, elev: 2.1 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Tanjung Rhu', region: 'Lima Puluh', kind: 'pool', u: 0.0, lat: 0.5290, lon: 101.4540, lineCode: 'K8', subtitle: 'Pusat tepian Sungai Siak timur' },
      { index: 1, name: 'Pelabuhan Sungai Duku', region: 'Tanjung Rhu', kind: 'stop', u: 0.22, lat: 0.5380, lon: 101.4660, lineCode: 'K8', subtitle: 'Dermaga kapal cepat ke Siak & Bengkalis' },
      { index: 2, name: 'Halte Waterfront Siak', region: 'Pesisir', kind: 'stop', u: 0.39, lat: 0.5355, lon: 101.4745, lineCode: 'K8', subtitle: 'Taman tepi sungai Pekanbaru' },
      { index: 3, name: 'RM Ikan Bakar Pesisir', region: 'Tanjung Rhu', kind: 'rm', u: 0.57, lat: 0.5220, lon: 101.4710, lineCode: 'RM', subtitle: 'Kuliner ikan sungai Siak' },
      { index: 4, name: 'Halte Jl. Sutomo', region: 'Lima Puluh', kind: 'stop', u: 0.74, lat: 0.5170, lon: 101.4590, lineCode: 'K8', subtitle: 'Akses menuju Diponegoro' },
      { index: 5, name: 'SPBU & Bengkel Hangtuah', region: 'Sail', kind: 'spbu', u: 0.87, lat: 0.5245, lon: 101.4485, lineCode: 'SPBU', subtitle: 'Isi BBM & istirahat' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Tanjung Datuk' },
      { u: 0.20, name: 'Jalan Sungai Duku' },
      { u: 0.40, name: 'Jalan Waterfront Siak' },
      { u: 0.62, name: 'Jalan Lokomotif' },
      { u: 0.80, name: 'Jalan Dr. Sutomo' },
    ],
  },
  {
    id: 'pku-bukitraya-tangkerang',
    mode: 'kota',
    title: 'Tangkerang – Labersa',
    region: 'Kec. Bukit Raya',
    kecamatan: 'Bukit Raya · Tangkerang Selatan · Parit Indah · Simpang Tiga',
    badge: 'PKU 9',
    subtitle: 'Jl. Parit Indah · Wonorejo · Labersa · Sudirman Selatan',
    realKm: 23.1,
    targetRadius: 235,
    bridgeURange: [0.50, 0.56],
    bridgeName: 'Jembatan Parit Indah',
    waypoints: [
      { lat: 0.4860, lon: 101.4550, elev: 2.6 },
      { lat: 0.4850, lon: 101.4720, elev: 3.0 },
      { lat: 0.4640, lon: 101.4830, elev: 4.1 },
      { lat: 0.4495, lon: 101.4695, elev: 3.4 },
      { lat: 0.4610, lon: 101.4510, elev: 2.8 },
      { lat: 0.4785, lon: 101.4405, elev: 2.9 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Parit Indah', region: 'Tangkerang', kind: 'pool', u: 0.0, lat: 0.4860, lon: 101.4550, lineCode: 'K9', subtitle: 'Pusat Tangkerang Selatan' },
      { index: 1, name: 'Halte Datuk Setia Maharaja', region: 'Bukit Raya', kind: 'stop', u: 0.18, lat: 0.4850, lon: 101.4720, lineCode: 'K9', subtitle: 'Akses menuju Labersa' },
      { index: 2, name: 'Labersa Theme Park', region: 'Simpang Tiga', kind: 'stop', u: 0.37, lat: 0.4640, lon: 101.4830, lineCode: 'K9', subtitle: 'Kawasan wisata keluarga Riau' },
      { index: 3, name: 'RM Simpang Labersa', region: 'Bukit Raya', kind: 'rm', u: 0.56, lat: 0.4495, lon: 101.4695, lineCode: 'RM', subtitle: 'Rehat & makan siang' },
      { index: 4, name: 'Halte Wonorejo', region: 'Marpoyan Damai', kind: 'stop', u: 0.74, lat: 0.4610, lon: 101.4510, lineCode: 'K9', subtitle: 'Dekat Bandara SSK II' },
      { index: 5, name: 'SPBU & Bengkel Paus', region: 'Tangkerang Tengah', kind: 'spbu', u: 0.88, lat: 0.4785, lon: 101.4405, lineCode: 'SPBU', subtitle: 'BBM & perbaikan bus' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Parit Indah' },
      { u: 0.22, name: 'Jalan Labersa' },
      { u: 0.48, name: 'Jalan Datuk Setia Maharaja' },
      { u: 0.72, name: 'Jalan Wonorejo' },
      { u: 0.86, name: 'Jalan Paus Tangkerang' },
    ],
  },
  {
    id: 'pku-binawidya-delima',
    mode: 'kota',
    title: 'Delima – Naga Sakti',
    region: 'Kec. Binawidya',
    kecamatan: 'Binawidya · Delima · Sidomulyo Barat · Tuah Karya',
    badge: 'PKU 10',
    subtitle: 'Jl. Delima · Soekarno Hatta · Naga Sakti · Soebrantas',
    realKm: 21.4,
    targetRadius: 230,
    bridgeURange: [0.36, 0.42],
    bridgeName: 'Flyover Simpang SKA',
    waypoints: [
      { lat: 0.4750, lon: 101.3990, elev: 2.8 },
      { lat: 0.4885, lon: 101.4040, elev: 3.1 },
      { lat: 0.4910, lon: 101.3845, elev: 3.5 },
      { lat: 0.4765, lon: 101.3680, elev: 3.3 },
      { lat: 0.4605, lon: 101.3805, elev: 2.9 },
      { lat: 0.4565, lon: 101.4050, elev: 2.7 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Delima', region: 'Binawidya', kind: 'pool', u: 0.0, lat: 0.4750, lon: 101.3990, lineCode: 'K10', subtitle: 'Pusat perumahan Delima Panam' },
      { index: 1, name: 'Halte Pasar Pagi Arengka', region: 'Sidomulyo', kind: 'stop', u: 0.19, lat: 0.4885, lon: 101.4040, lineCode: 'K10', subtitle: 'Pasar ramai pagi hari' },
      { index: 2, name: 'Halte Naga Sakti', region: 'Binawidya', kind: 'stop', u: 0.37, lat: 0.4910, lon: 101.3845, lineCode: 'K10', subtitle: 'Dekat Stadion Utama Riau' },
      { index: 3, name: 'RM Kampoeng Binawidya', region: 'Tuah Karya', kind: 'rm', u: 0.56, lat: 0.4765, lon: 101.3680, lineCode: 'RM', subtitle: 'Istirahat makan sopir' },
      { index: 4, name: 'Halte Tuah Karya', region: 'Tuah Madani', kind: 'stop', u: 0.74, lat: 0.4605, lon: 101.3805, lineCode: 'K10', subtitle: 'Koridor selatan Panam' },
      { index: 5, name: 'SPBU & Bengkel Soebrantas', region: 'Binawidya', kind: 'spbu', u: 0.87, lat: 0.4565, lon: 101.4050, lineCode: 'SPBU', subtitle: 'BBM & perbaikan armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Delima' },
      { u: 0.20, name: 'Jalan Soekarno Hatta' },
      { u: 0.38, name: 'Jalan Naga Sakti' },
      { u: 0.60, name: 'Jalan Tuah Karya' },
      { u: 0.82, name: 'Jalan HR. Soebrantas' },
    ],
  },
  {
    id: 'pku-okura-rumbai-timur',
    mode: 'kota',
    title: 'Okura – Rumbai Timur',
    region: 'Kec. Rumbai Timur',
    kecamatan: 'Rumbai Timur · Tebing Tinggi Okura · Lembah Sari · Sungai Ambang',
    badge: 'PKU 11',
    subtitle: 'Taman Bunga Okura · Tebing Tinggi · Danau Khayangan',
    realKm: 28.9,
    targetRadius: 245,
    bridgeURange: [0.52, 0.59],
    bridgeName: 'Jembatan Okura Siak',
    waypoints: [
      { lat: 0.5480, lon: 101.4640, elev: 2.9 },
      { lat: 0.5620, lon: 101.4950, elev: 4.5 },
      { lat: 0.5850, lon: 101.5220, elev: 5.8 },
      { lat: 0.5975, lon: 101.4980, elev: 6.2 },
      { lat: 0.5835, lon: 101.4610, elev: 4.8 },
      { lat: 0.5600, lon: 101.4525, elev: 3.1 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Lembah Sari', region: 'Rumbai Timur', kind: 'pool', u: 0.0, lat: 0.5480, lon: 101.4640, lineCode: 'K11', subtitle: 'Arah wisata Okura Pekanbaru' },
      { index: 1, name: 'Halte Sungai Ambang', region: 'Rumbai Timur', kind: 'stop', u: 0.20, lat: 0.5620, lon: 101.4950, lineCode: 'K11', subtitle: 'Jalur pedesaan asri timur' },
      { index: 2, name: 'Taman Bunga Okura', region: 'Tebing Tinggi Okura', kind: 'stop', u: 0.39, lat: 0.5850, lon: 101.5220, lineCode: 'K11', subtitle: 'Destinasi wisata bunga Pekanbaru' },
      { index: 3, name: 'RM Tepian Okura', region: 'Okura', kind: 'rm', u: 0.57, lat: 0.5975, lon: 101.4980, lineCode: 'RM', subtitle: 'Singgahan makan tradisional' },
      { index: 4, name: 'Danau Khayangan Timur', region: 'Lembah Sari', kind: 'stop', u: 0.74, lat: 0.5835, lon: 101.4610, lineCode: 'K11', subtitle: 'Bukit & danau buatan Rumbai' },
      { index: 5, name: 'SPBU & Bengkel Pramuka', region: 'Rumbai Timur', kind: 'spbu', u: 0.87, lat: 0.5600, lon: 101.4525, lineCode: 'SPBU', subtitle: 'BBM & perbaikan bus' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Pramuka Rumbai' },
      { u: 0.22, name: 'Jalan Sungai Ambang' },
      { u: 0.42, name: 'Jalan Raya Okura' },
      { u: 0.68, name: 'Jalan Lembah Sari' },
      { u: 0.86, name: 'Jalan Danau Buatan' },
    ],
  },
  {
    id: 'pku-labuhbaru-payungsekaki',
    mode: 'kota',
    title: 'Labuh Baru – Air Hitam',
    region: 'Kec. Payung Sekaki',
    kecamatan: 'Payung Sekaki · Labuh Baru Barat · Air Hitam · Tampan',
    badge: 'PKU 12',
    subtitle: 'Jl. Durian · Air Hitam · SKA · Terminal BRPS',
    realKm: 20.6,
    targetRadius: 230,
    bridgeURange: [0.44, 0.50],
    bridgeName: 'Jembatan Sungai Sibam',
    waypoints: [
      { lat: 0.5175, lon: 101.4180, elev: 2.5 },
      { lat: 0.5260, lon: 101.3990, elev: 3.0 },
      { lat: 0.5160, lon: 101.3740, elev: 3.8 },
      { lat: 0.5020, lon: 101.3891, elev: 2.7 },
      { lat: 0.4998, lon: 101.4194, elev: 3.1 },
      { lat: 0.5095, lon: 101.4250, elev: 2.6 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Labuh Baru', region: 'Payung Sekaki', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4180, lineCode: 'K12', subtitle: 'Pusat Labuh Baru Barat' },
      { index: 1, name: 'Halte Dharma Bakti', region: 'Labuh Baru Barat', kind: 'stop', u: 0.19, lat: 0.5260, lon: 101.3990, lineCode: 'K12', subtitle: 'Kawasan pergudangan & warga' },
      { index: 2, name: 'Halte Air Hitam', region: 'Air Hitam', kind: 'stop', u: 0.37, lat: 0.5160, lon: 101.3740, lineCode: 'K12', subtitle: 'Arah simpang BRPS' },
      { index: 3, name: 'Terminal BRPS Barat', region: 'Payung Sekaki', kind: 'stop', u: 0.54, lat: 0.5020, lon: 101.3891, lineCode: 'K12', subtitle: 'Penghubung AKAP & kota' },
      { index: 4, name: 'RM Riau Arengka', region: 'Payung Sekaki', kind: 'rm', u: 0.72, lat: 0.4998, lon: 101.4194, lineCode: 'RM', subtitle: 'Istirahat makan siang' },
      { index: 5, name: 'SPBU & Bengkel Durian', region: 'Labuh Baru', kind: 'spbu', u: 0.87, lat: 0.5095, lon: 101.4250, lineCode: 'SPBU', subtitle: 'BBM & perbaikan armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Durian Labuh Baru' },
      { u: 0.20, name: 'Jalan Dharma Bakti' },
      { u: 0.40, name: 'Jalan Air Hitam' },
      { u: 0.62, name: 'Jalan Tuanku Tambusai' },
      { u: 0.84, name: 'Jalan Soekarno Hatta' },
    ],
  },

  // ================= AKAP LINTAS KABUPATEN / KOTA RIAU =================
  {
    id: 'akap-kampar',
    mode: 'akap',
    title: 'Kampar – Bangkinang',
    region: 'Kab. Kampar',
    kecamatan: 'Tambang · Kampar · Air Tiris · Bangkinang Kota',
    badge: 'KAMPAR',
    subtitle: 'Pekanbaru · Terminal BRPS · Air Tiris · Bangkinang',
    realKm: 135.5,
    targetRadius: 295,
    bridgeURange: [0.47, 0.55],
    bridgeName: 'Jembatan Sungai Kampar',
    offlineGeo: AKAP_OFFLINE_GEO,
    waypoints: [
      { lat: 0.51750, lon: 101.44695, elev: 2.2 },
      { lat: 0.50202, lon: 101.38905, elev: 3.4 },
      { lat: 0.46421, lon: 101.34321, elev: 5.2 },
      { lat: 0.38577, lon: 101.24792, elev: 8.6 },
      { lat: 0.35462, lon: 101.10165, elev: 10.4 },
      { lat: 0.34547, lon: 101.02461, elev: 7.4 },
      { lat: 0.43500, lon: 101.31000, elev: 5.6 },
    ],
    pois: [
      { index: 0, name: 'Pool Depo Pekanbaru', region: 'Pekanbaru', kind: 'pool', u: 0.0, lat: 0.51750, lon: 101.44695, lineCode: 'AK1', subtitle: 'Depo keberangkatan AKAP' },
      { index: 1, name: 'Terminal BRPS', region: 'Payung Sekaki', kind: 'stop', u: 0.07, lat: 0.50202, lon: 101.38905, lineCode: 'AK1', subtitle: 'Terminal penumpang antarkota' },
      { index: 2, name: 'SPBU & Bengkel Panam', region: 'HR. Soebrantas', kind: 'spbu', u: 0.15, lat: 0.46625, lon: 101.36754, lineCode: 'SPBU', subtitle: 'BBM, tidur & perbaikan armada' },
      { index: 3, name: 'RM Kampar Rasa Melayu', region: 'Tambang', kind: 'rm', u: 0.28, lat: 0.38577, lon: 101.24792, lineCode: 'RM', subtitle: 'Servis makan lintas Kampar' },
      { index: 4, name: 'Pasar Air Tiris', region: 'Kampar', kind: 'stop', u: 0.44, lat: 0.35462, lon: 101.10165, lineCode: 'AK2', subtitle: 'Perhentian pusat Air Tiris' },
      { index: 5, name: 'Terminal Bangkinang', region: 'Bangkinang Kota', kind: 'stop', u: 0.56, lat: 0.34547, lon: 101.02461, lineCode: 'AK2', subtitle: 'Terminal Antar Kota Bangkinang' },
      { index: 6, name: 'SPBU & Rest Area Tambang', region: 'Kampar Timur', kind: 'spbu', u: 0.84, lat: 0.43500, lon: 101.31000, lineCode: 'SPBU', subtitle: 'Istirahat tidur & servis balik' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Jenderal Sudirman' },
      { u: 0.04, name: 'Jalan Tuanku Tambusai' },
      { u: 0.10, name: 'Jalan HR. Soebrantas' },
      { u: 0.19, name: 'Jalan Garuda Sakti' },
      { u: 0.24, name: 'Jalan Lintas Pekanbaru - Bangkinang' },
      { u: 0.42, name: 'Jalan Naga Beralih' },
      { u: 0.52, name: 'Jalan Professor Mohammad Yamin' },
      { u: 0.60, name: 'Jalan Lintas Pekanbaru - Bangkinang' },
      { u: 0.88, name: 'Jalan SM Amin' },
    ],
  },
  {
    id: 'akap-siak',
    mode: 'akap',
    title: 'Perawang – Siak Sri Indrapura',
    region: 'Kab. Siak',
    kecamatan: 'Minas · Tualang (Perawang) · Koto Gasib · Siak · Dayun',
    badge: 'SIAK',
    subtitle: 'Pekanbaru · Minas · Perawang · Istana Siak',
    realKm: 162.0,
    targetRadius: 310,
    bridgeURange: [0.46, 0.54],
    bridgeName: 'Jembatan Tengku Agung Sultanah Latifah',
    waypoints: [
      { lat: 0.5175, lon: 101.4470, elev: 2.2 }, // Pekanbaru
      { lat: 0.7185, lon: 101.4342, elev: 7.4 }, // Minas
      { lat: 0.6710, lon: 101.6080, elev: 6.2 }, // Perawang / Tualang
      { lat: 0.7995, lon: 102.0432, elev: 9.8 }, // Jembatan & Kota Siak Sri Indrapura
      { lat: 0.6920, lon: 102.0110, elev: 5.4 }, // Dayun
      { lat: 0.6630, lon: 101.8550, elev: 5.8 }, // Koto Gasib
    ],
    pois: [
      { index: 0, name: 'Pool Depo Pekanbaru', region: 'Pekanbaru', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4470, lineCode: 'SK1', subtitle: 'Keberangkatan menuju Negeri Istana' },
      { index: 1, name: 'Simpang Minas', region: 'Minas', kind: 'stop', u: 0.17, lat: 0.7185, lon: 101.4342, lineCode: 'SK1', subtitle: 'Gerbang lintas utara Pekanbaru' },
      { index: 2, name: 'Terminal Perawang', region: 'Tualang', kind: 'stop', u: 0.34, lat: 0.6710, lon: 101.6080, lineCode: 'SK1', subtitle: 'Kota industri Tualang' },
      { index: 3, name: 'Istana Siak Sri Indrapura', region: 'Siak', kind: 'stop', u: 0.52, lat: 0.7995, lon: 102.0432, lineCode: 'SK2', subtitle: 'Istana Asserayah Al-Hasyimiyah' },
      { index: 4, name: 'RM Melayu Dayun', region: 'Dayun', kind: 'rm', u: 0.70, lat: 0.6920, lon: 102.0110, lineCode: 'RM', subtitle: 'Kuliner khas Sungai Siak' },
      { index: 5, name: 'SPBU & Bengkel Koto Gasib', region: 'Koto Gasib', kind: 'spbu', u: 0.84, lat: 0.6630, lon: 101.8550, lineCode: 'SPBU', subtitle: 'BBM, tidur & servis armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Yos Sudarso' },
      { u: 0.16, name: 'Jalan Lintas Pekanbaru - Minas' },
      { u: 0.33, name: 'Jalan Raya Perawang - Tualang' },
      { u: 0.48, name: 'Jembatan Tengku Agung Sultanah Latifah' },
      { u: 0.64, name: 'Jalan Sultan Syarif Kasim Siak' },
      { u: 0.82, name: 'Jalan Lintas Siak - Perawang' },
    ],
  },
  {
    id: 'akap-dumai',
    mode: 'akap',
    title: 'Kandis – Duri – Dumai',
    region: 'Bengkalis & Dumai',
    kecamatan: 'Minas · Kandis · Mandau (Duri) · Bathin Solapan · Dumai',
    badge: 'DUMAI',
    subtitle: 'Pekanbaru · Kandis · Duri · Pelabuhan Dumai',
    realKm: 248.0,
    targetRadius: 320,
    bridgeURange: [0.42, 0.49],
    bridgeName: 'Jembatan Tol Permai – Duri',
    waypoints: [
      { lat: 0.5175, lon: 101.4470, elev: 2.2 }, // Pekanbaru
      { lat: 0.7185, lon: 101.4342, elev: 7.4 }, // Minas
      { lat: 0.9465, lon: 101.3095, elev: 9.2 }, // Kandis
      { lat: 1.2790, lon: 101.2045, elev: 8.1 }, // Duri / Mandau
      { lat: 1.3785, lon: 101.2580, elev: 6.4 }, // Bathin Solapan
      { lat: 1.6675, lon: 101.4470, elev: 2.8 }, // Kota Dumai
    ],
    pois: [
      { index: 0, name: 'Pool Depo Pekanbaru', region: 'Pekanbaru', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4470, lineCode: 'DM1', subtitle: 'Lintas utara Sumatra–Dumai' },
      { index: 1, name: 'Pasar Kandis', region: 'Kandis', kind: 'stop', u: 0.24, lat: 0.9465, lon: 101.3095, lineCode: 'DM1', subtitle: 'Perhentian lintas Kandis' },
      { index: 2, name: 'RM Minang Duri', region: 'Mandau', kind: 'rm', u: 0.45, lat: 1.2790, lon: 101.2045, lineCode: 'RM', subtitle: 'Rest area & makan Duri' },
      { index: 3, name: 'Terminal Duri', region: 'Mandau (Bengkalis)', kind: 'stop', u: 0.52, lat: 1.2980, lon: 101.2150, lineCode: 'DM2', subtitle: 'Kota minyak Mandau – Duri' },
      { index: 4, name: 'Terminal AKAP Dumai', region: 'Kota Dumai', kind: 'stop', u: 0.72, lat: 1.6675, lon: 101.4470, lineCode: 'DM2', subtitle: 'Pelabuhan & pusat Kota Dumai' },
      { index: 5, name: 'SPBU Bathin Solapan', region: 'Bengkalis', kind: 'spbu', u: 0.86, lat: 1.3785, lon: 101.2580, lineCode: 'SPBU', subtitle: 'BBM, istirahat & bengkel' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Pekanbaru - Duri' },
      { u: 0.22, name: 'Jalan Raya Kandis' },
      { u: 0.44, name: 'Jalan Hangtuah Duri' },
      { u: 0.62, name: 'Jalan Soekarno Hatta Dumai' },
      { u: 0.82, name: 'Jalan Lintas Duri - Dumai' },
    ],
  },
  {
    id: 'akap-pelalawan',
    mode: 'akap',
    title: 'Pangkalan Kerinci – Sorek – Ukui',
    region: 'Kab. Pelalawan',
    kecamatan: 'Pangkalan Kerinci · Pangkalan Kuras · Sorek · Ukui · Bunut',
    badge: 'PLLW',
    subtitle: 'Lintas Timur Riau · Kerinci · Sorek · Ukui',
    realKm: 184.5,
    targetRadius: 310,
    bridgeURange: [0.30, 0.37],
    bridgeName: 'Jembatan Sungai Kampar Pelalawan',
    waypoints: [
      { lat: 0.5175, lon: 101.4470, elev: 2.2 }, // Pekanbaru
      { lat: 0.4310, lon: 101.5590, elev: 5.5 }, // Simpang Beringin / Lintas Timur
      { lat: 0.4022, lon: 101.8572, elev: 4.8 }, // Pangkalan Kerinci
      { lat: 0.1650, lon: 102.0480, elev: 6.6 }, // Sorek / Pangkalan Kuras
      { lat: 0.0445, lon: 102.0940, elev: 5.2 }, // Ukui
      { lat: 0.2995, lon: 102.1190, elev: 4.1 }, // Bunut
    ],
    pois: [
      { index: 0, name: 'Pool Depo Lintas Timur', region: 'Pekanbaru', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4470, lineCode: 'PL1', subtitle: 'Gerbang Jalur Lintas Timur' },
      { index: 1, name: 'Simpang Beringin', region: 'Bandar Sei Kijang', kind: 'stop', u: 0.16, lat: 0.4310, lon: 101.5590, lineCode: 'PL1', subtitle: 'Kecamatan Bandar Sei Kijang' },
      { index: 2, name: 'Terminal Pangkalan Kerinci', region: 'Pangkalan Kerinci', kind: 'stop', u: 0.34, lat: 0.4022, lon: 101.8572, lineCode: 'PL1', subtitle: 'Ibu kota Kab. Pelalawan' },
      { index: 3, name: 'RM Lintas Sorek', region: 'Pangkalan Kuras', kind: 'rm', u: 0.54, lat: 0.1650, lon: 102.0480, lineCode: 'RM', subtitle: 'Makan & istirahat Lintas Timur' },
      { index: 4, name: 'Pasar Ukui', region: 'Ukui', kind: 'stop', u: 0.68, lat: 0.0445, lon: 102.0940, lineCode: 'PL2', subtitle: 'Kecamatan Ukui selatan' },
      { index: 5, name: 'SPBU & Bengkel Bunut', region: 'Bunut', kind: 'spbu', u: 0.85, lat: 0.2995, lon: 102.1190, lineCode: 'SPBU', subtitle: 'BBM, tidur & servis armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Timur Sumatera' },
      { u: 0.18, name: 'Jalan Raya Bandar Sei Kijang' },
      { u: 0.34, name: 'Jalan Maharaja Indra Kerinci' },
      { u: 0.52, name: 'Jalan Lintas Timur Sorek' },
      { u: 0.72, name: 'Jalan Raya Ukui - Bunut' },
    ],
  },
  {
    id: 'akap-kuansing',
    mode: 'akap',
    title: 'Lipat Kain – Teluk Kuantan',
    region: 'Kuantan Singingi',
    kecamatan: 'Siak Hulu · Kampar Kiri · Singingi · Teluk Kuantan',
    badge: 'KUANSING',
    subtitle: 'Pasir Putih · Lipat Kain · Muara Lembu · Tepian Narosa',
    realKm: 212.0,
    targetRadius: 315,
    bridgeURange: [0.54, 0.62],
    bridgeName: 'Jembatan Teluk Kuantan (Sungai Kuantan)',
    waypoints: [
      { lat: 0.5175, lon: 101.4470, elev: 2.2 }, // Pekanbaru
      { lat: 0.3715, lon: 101.4610, elev: 4.5 }, // Teratak Buluh / Siak Hulu
      { lat: 0.0420, lon: 101.2240, elev: 8.8 }, // Lipat Kain / Kampar Kiri
      { lat: -0.1800, lon: 101.3500, elev: 11.2 }, // Muara Lembu / Singingi
      { lat: -0.5315, lon: 101.5640, elev: 6.0 }, // Teluk Kuantan
      { lat: -0.3500, lon: 101.5900, elev: 7.2 }, // Sentajo Raya / Benai
    ],
    pois: [
      { index: 0, name: 'Pool Depo Selatan', region: 'Pekanbaru', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4470, lineCode: 'KS1', subtitle: 'Lintas Tengah Riau–Sumbar' },
      { index: 1, name: 'Pasar Teratak Buluh', region: 'Siak Hulu', kind: 'stop', u: 0.16, lat: 0.3715, lon: 101.4610, lineCode: 'KS1', subtitle: 'Perbatasan Pekanbaru–Kampar' },
      { index: 2, name: 'SPBU & Bengkel Lipat Kain', region: 'Kampar Kiri', kind: 'spbu', u: 0.36, lat: 0.0420, lon: 101.2240, lineCode: 'SPBU', subtitle: 'Isi BBM sebelum tanjakan Singingi' },
      { index: 3, name: 'RM Muara Lembu', region: 'Singingi', kind: 'rm', u: 0.52, lat: -0.1800, lon: 101.3500, lineCode: 'RM', subtitle: 'Istirahat lintas perbukitan' },
      { index: 4, name: 'Tepian Narosa Teluk Kuantan', region: 'Kuantan Tengah', kind: 'stop', u: 0.68, lat: -0.5315, lon: 101.5640, lineCode: 'KS2', subtitle: 'Arena Pacu Jalur Riau' },
      { index: 5, name: 'Pasar Benai', region: 'Benai', kind: 'stop', u: 0.84, lat: -0.3500, lon: 101.5900, lineCode: 'KS2', subtitle: 'Jalur balik Kuansing' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Kaharuddin Nasution' },
      { u: 0.15, name: 'Jalan Lintas Pekanbaru - Teluk Kuantan' },
      { u: 0.35, name: 'Jalan Raya Lipat Kain' },
      { u: 0.52, name: 'Jalan Raya Singingi' },
      { u: 0.68, name: 'Jalan Proklamasi Teluk Kuantan' },
    ],
  },
  {
    id: 'akap-rohul',
    mode: 'akap',
    title: 'Ujung Batu – Pasir Pengaraian',
    region: 'Kab. Rokan Hulu',
    kecamatan: 'Kuok · Tandun · Ujung Batu · Rambah · Pasir Pengaraian',
    badge: 'ROHUL',
    subtitle: 'Bangkinang · Tandun · Ujung Batu · Islamic Centre Rohul',
    realKm: 196.0,
    targetRadius: 310,
    bridgeURange: [0.58, 0.66],
    bridgeName: 'Jembatan Batang Lubuh',
    waypoints: [
      { lat: 0.5175, lon: 101.4470, elev: 2.2 }, // Pekanbaru
      { lat: 0.3455, lon: 101.0246, elev: 7.4 }, // Bangkinang / Kuok
      { lat: 0.5920, lon: 100.6250, elev: 11.5 }, // Tandun
      { lat: 0.7130, lon: 100.5110, elev: 9.2 }, // Ujung Batu
      { lat: 0.8585, lon: 100.3210, elev: 10.6 }, // Pasir Pengaraian / Islamic Centre
      { lat: 0.7850, lon: 100.4600, elev: 8.8 }, // Rambah Samo
    ],
    pois: [
      { index: 0, name: 'Pool Depo Pekanbaru', region: 'Pekanbaru', kind: 'pool', u: 0.0, lat: 0.5175, lon: 101.4470, lineCode: 'RH1', subtitle: 'Keberangkatan Negeri Seribu Suluk' },
      { index: 1, name: 'Terminal Bangkinang', region: 'Kampar', kind: 'stop', u: 0.18, lat: 0.3455, lon: 101.0246, lineCode: 'RH1', subtitle: 'Transit jalur barat' },
      { index: 2, name: 'RM Bukit Tandun', region: 'Tandun', kind: 'rm', u: 0.38, lat: 0.5920, lon: 100.6250, lineCode: 'RM', subtitle: 'Makan & rehat tanjakan' },
      { index: 3, name: 'Terminal Ujung Batu', region: 'Ujung Batu', kind: 'stop', u: 0.52, lat: 0.7130, lon: 100.5110, lineCode: 'RH2', subtitle: 'Kota perdagangan Rokan Hulu' },
      { index: 4, name: 'Islamic Centre Rohul', region: 'Pasir Pengaraian', kind: 'stop', u: 0.68, lat: 0.8585, lon: 100.3210, lineCode: 'RH2', subtitle: 'Masjid Agung Nasional Madani' },
      { index: 5, name: 'SPBU Rambah Samo', region: 'Rambah Samo', kind: 'spbu', u: 0.84, lat: 0.7850, lon: 100.4600, lineCode: 'SPBU', subtitle: 'BBM, tidur & servis balik' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Pekanbaru - Bangkinang' },
      { u: 0.25, name: 'Jalan Raya Petapahan - Tandun' },
      { u: 0.45, name: 'Jalan Jenderal Sudirman Ujung Batu' },
      { u: 0.66, name: 'Jalan Tuanku Tambusai Pasir Pengaraian' },
      { u: 0.84, name: 'Jalan Lintas Rambah Samo' },
    ],
  },
  {
    id: 'akap-inhu-inhil',
    mode: 'akap',
    title: 'Rengat – Air Molek – Tembilahan',
    region: 'Inhu & Inhil',
    kecamatan: 'Rengat Barat · Pasir Penyu · Kuala Cenaku · Tembilahan',
    badge: 'INHU-INHIL',
    subtitle: 'Pematang Reba · Air Molek · Rengat · Tembilahan',
    realKm: 274.0,
    targetRadius: 325,
    bridgeURange: [0.46, 0.54],
    bridgeName: 'Jembatan Indragiri (Rengat)',
    waypoints: [
      { lat: -0.3510, lon: 102.2750, elev: 5.5 }, // Air Molek / Pasir Penyu
      { lat: -0.3710, lon: 102.4565, elev: 4.8 }, // Pematang Reba / Rengat Barat
      { lat: -0.3790, lon: 102.5480, elev: 3.4 }, // Kota Rengat
      { lat: -0.3690, lon: 102.6340, elev: 2.9 }, // Kuala Cenaku
      { lat: -0.3190, lon: 103.1570, elev: 2.1 }, // Kota Tembilahan
      { lat: -0.4520, lon: 102.9120, elev: 3.0 }, // Tempuling / Rumbai Jaya
    ],
    pois: [
      { index: 0, name: 'Pool Air Molek', region: 'Pasir Penyu (Inhu)', kind: 'pool', u: 0.0, lat: -0.3510, lon: 102.2750, lineCode: 'IN1', subtitle: 'Pusat lintas selatan Indragiri' },
      { index: 1, name: 'Terminal Pematang Reba', region: 'Rengat Barat', kind: 'stop', u: 0.19, lat: -0.3710, lon: 102.4565, lineCode: 'IN1', subtitle: 'Persimpangan Lintas Timur' },
      { index: 2, name: 'Danau Raja Rengat', region: 'Rengat', kind: 'stop', u: 0.35, lat: -0.3790, lon: 102.5480, lineCode: 'IN1', subtitle: 'Kota bersejarah Indragiri' },
      { index: 3, name: 'RM Tepian Kuala Cenaku', region: 'Kuala Cenaku', kind: 'rm', u: 0.52, lat: -0.3690, lon: 102.6340, lineCode: 'RM', subtitle: 'Singgahan makan sungai Indragiri' },
      { index: 4, name: 'Terminal Tembilahan', region: 'Tembilahan (Inhil)', kind: 'stop', u: 0.70, lat: -0.3190, lon: 103.1570, lineCode: 'IN2', subtitle: 'Negeri Hamparan Kelapa Dunia' },
      { index: 5, name: 'SPBU & Bengkel Tempuling', region: 'Tempuling', kind: 'spbu', u: 0.86, lat: -0.4520, lon: 102.9120, lineCode: 'SPBU', subtitle: 'BBM, istirahat & bengkel' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Jenderal Sudirman Air Molek' },
      { u: 0.18, name: 'Jalan Lintas Timur Pematang Reba' },
      { u: 0.35, name: 'Jalan Azki Aris Rengat' },
      { u: 0.54, name: 'Jalan Raya Kuala Cenaku' },
      { u: 0.70, name: 'Jalan Baharuddin Yusuf Tembilahan' },
    ],
  },
  {
    id: 'akap-rohil',
    mode: 'akap',
    title: 'Ujung Tanjung – Bagansiapiapi',
    region: 'Kab. Rokan Hilir',
    kecamatan: 'Tanah Putih · Rimba Melintang · Bangko (Bagansiapiapi)',
    badge: 'ROHIL',
    subtitle: 'Duri · Ujung Tanjung · Rimba Melintang · Bagansiapiapi',
    realKm: 168.0,
    targetRadius: 305,
    bridgeURange: [0.40, 0.48],
    bridgeName: 'Jembatan Pedamaran (Sungai Rokan)',
    waypoints: [
      { lat: 1.2790, lon: 101.2045, elev: 8.1 }, // Duri
      { lat: 1.6080, lon: 100.9960, elev: 5.2 }, // Ujung Tanjung
      { lat: 1.9280, lon: 100.9450, elev: 3.1 }, // Rimba Melintang
      { lat: 2.1590, lon: 100.8085, elev: 2.0 }, // Bagansiapiapi
      { lat: 1.8820, lon: 100.7850, elev: 3.4 }, // Bangko Pusako
    ],
    pois: [
      { index: 0, name: 'Pool Duri Utara', region: 'Mandau', kind: 'pool', u: 0.0, lat: 1.2790, lon: 101.2045, lineCode: 'RL1', subtitle: 'Arah pesisir Rokan Hilir' },
      { index: 1, name: 'Simpang Ujung Tanjung', region: 'Tanah Putih', kind: 'stop', u: 0.22, lat: 1.6080, lon: 100.9960, lineCode: 'RL1', subtitle: 'Gerbang Kabupaten Rokan Hilir' },
      { index: 2, name: 'RM Sungai Rokan', region: 'Rimba Melintang', kind: 'rm', u: 0.42, lat: 1.9280, lon: 100.9450, lineCode: 'RM', subtitle: 'Istirahat dekat Jembatan Pedamaran' },
      { index: 3, name: 'Kota Bagansiapiapi', region: 'Bangko', kind: 'stop', u: 0.64, lat: 2.1590, lon: 100.8085, lineCode: 'RL2', subtitle: 'Ibu kota pesisir Rokan Hilir' },
      { index: 4, name: 'SPBU & Bengkel Bangko Pusako', region: 'Bangko Pusako', kind: 'spbu', u: 0.84, lat: 1.8820, lon: 100.7850, lineCode: 'SPBU', subtitle: 'BBM, tidur & servis armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Duri - Ujung Tanjung' },
      { u: 0.24, name: 'Jalan Lintas Bagansiapiapi' },
      { u: 0.44, name: 'Jembatan Pedamaran' },
      { u: 0.64, name: 'Jalan Merdeka Bagansiapiapi' },
      { u: 0.84, name: 'Jalan Lintas Bangko Pusako' },
    ],
  },
  {
    id: 'akap-bengkalis-pakning',
    mode: 'akap',
    title: 'Sungai Pakning – Bukit Batu',
    region: 'Kab. Bengkalis',
    kecamatan: 'Siak Kecil · Bukit Batu (Sungai Pakning) · Bandar Laksamana',
    badge: 'BENGKALIS',
    subtitle: 'Dumai · Bandar Laksamana · Sungai Pakning · Siak Kecil',
    realKm: 146.5,
    targetRadius: 300,
    bridgeURange: [0.46, 0.54],
    bridgeName: 'Jembatan Sungai Bukit Batu',
    waypoints: [
      { lat: 1.6675, lon: 101.4470, elev: 2.8 },
      { lat: 1.5680, lon: 101.8420, elev: 3.1 },
      { lat: 1.3570, lon: 102.1540, elev: 2.6 },
      { lat: 1.1990, lon: 102.0750, elev: 3.2 },
      { lat: 1.1480, lon: 101.8620, elev: 4.1 },
      { lat: 1.3850, lon: 101.6820, elev: 4.8 },
    ],
    pois: [
      { index: 0, name: 'Pool Dumai Pesisir', region: 'Kota Dumai', kind: 'pool', u: 0.0, lat: 1.6675, lon: 101.4470, lineCode: 'BK1', subtitle: 'Keberangkatan pesisir Selat Bengkalis' },
      { index: 1, name: 'Bandar Laksamana', region: 'Bengkalis', kind: 'stop', u: 0.19, lat: 1.5680, lon: 101.8420, lineCode: 'BK1', subtitle: 'Lintas pesisir Bukit Batu' },
      { index: 2, name: 'Pelabuhan Sungai Pakning', region: 'Bukit Batu', kind: 'stop', u: 0.39, lat: 1.3570, lon: 102.1540, lineCode: 'BK1', subtitle: 'Penyeberangan RoRo ke Pulau Bengkalis' },
      { index: 3, name: 'RM Laut Pakning', region: 'Bukit Batu', kind: 'rm', u: 0.57, lat: 1.1990, lon: 102.0750, lineCode: 'RM', subtitle: 'Kuliner pesisir Bengkalis' },
      { index: 4, name: 'Pasar Siak Kecil', region: 'Siak Kecil', kind: 'stop', u: 0.72, lat: 1.1480, lon: 101.8620, lineCode: 'BK2', subtitle: 'Kecamatan Siak Kecil selatan' },
      { index: 5, name: 'SPBU & Bengkel Lubuk Muda', region: 'Siak Kecil', kind: 'spbu', u: 0.86, lat: 1.3850, lon: 101.6820, lineCode: 'SPBU', subtitle: 'BBM, istirahat & bengkel' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Dumai - Pakning' },
      { u: 0.22, name: 'Jalan Jenderal Sudirman Bandar Laksamana' },
      { u: 0.40, name: 'Jalan Pelabuhan RoRo Sungai Pakning' },
      { u: 0.65, name: 'Jalan Raya Siak Kecil' },
      { u: 0.85, name: 'Jalan Lintas Lubuk Muda' },
    ],
  },
  {
    id: 'akap-kampar-kiri-tapung',
    mode: 'akap',
    title: 'Petapahan – Tapung – Flamboyan',
    region: 'Kampar Utara',
    kecamatan: 'Tapung · Tapung Hilir · Petapahan · Kubang Jaya',
    badge: 'TAPUNG',
    subtitle: 'Garuda Sakti · Petapahan · Pantai Cermin · Flamboyan',
    realKm: 122.4,
    targetRadius: 285,
    bridgeURange: [0.42, 0.50],
    bridgeName: 'Jembatan Sungai Tapung',
    waypoints: [
      { lat: 0.4642, lon: 101.3432, elev: 4.0 },
      { lat: 0.5310, lon: 101.2010, elev: 6.4 },
      { lat: 0.5940, lon: 101.0780, elev: 8.1 },
      { lat: 0.6780, lon: 101.2450, elev: 7.0 },
      { lat: 0.5890, lon: 101.3310, elev: 5.2 },
    ],
    pois: [
      { index: 0, name: 'Pool Garuda Sakti', region: 'Pekanbaru', kind: 'pool', u: 0.0, lat: 0.4642, lon: 101.3432, lineCode: 'TP1', subtitle: 'Gerbang lintas Tapung' },
      { index: 1, name: 'Pasar Pantai Cermin', region: 'Tapung', kind: 'stop', u: 0.21, lat: 0.5310, lon: 101.2010, lineCode: 'TP1', subtitle: 'Simpang perkebunan sawit Tapung' },
      { index: 2, name: 'Terminal Petapahan', region: 'Tapung', kind: 'stop', u: 0.42, lat: 0.5940, lon: 101.0780, lineCode: 'TP1', subtitle: 'Simpang strategis ke Rohul' },
      { index: 3, name: 'RM Flamboyan Tapung', region: 'Tapung Hilir', kind: 'rm', u: 0.63, lat: 0.6780, lon: 101.2450, lineCode: 'RM', subtitle: 'Singgahan makan jalur Tapung' },
      { index: 4, name: 'SPBU & Bengkel Kota Garo', region: 'Tapung Hilir', kind: 'spbu', u: 0.83, lat: 0.5890, lon: 101.3310, lineCode: 'SPBU', subtitle: 'BBM, istirahat & bengkel' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Garuda Sakti' },
      { u: 0.22, name: 'Jalan Raya Petapahan' },
      { u: 0.45, name: 'Jalan Flamboyan Tapung' },
      { u: 0.72, name: 'Jalan Raya Kota Garo' },
    ],
  },
  {
    id: 'akap-kampar-xiii-koto',
    mode: 'akap',
    title: 'Kuok – XIII Koto – Koto Panjang',
    region: 'Perbatasan Sumbar',
    kecamatan: 'Bangkinang · Kuok · XIII Koto Kampar · Batu Bersurat',
    badge: 'KOTO PJG',
    subtitle: 'Bangkinang · Kelok Indah · Waduk PLTA Koto Panjang',
    realKm: 142.0,
    targetRadius: 295,
    bridgeURange: [0.44, 0.52],
    bridgeName: 'Jembatan Rantau Berangin',
    waypoints: [
      { lat: 0.3455, lon: 101.0246, elev: 7.4 },
      { lat: 0.3120, lon: 100.8920, elev: 11.2 },
      { lat: 0.3160, lon: 100.7520, elev: 15.6 },
      { lat: 0.3350, lon: 100.6280, elev: 14.0 },
      { lat: 0.3890, lon: 100.7450, elev: 12.2 },
      { lat: 0.3690, lon: 100.9180, elev: 9.1 },
    ],
    pois: [
      { index: 0, name: 'Pool Terminal Bangkinang', region: 'Kampar', kind: 'pool', u: 0.0, lat: 0.3455, lon: 101.0246, lineCode: 'KP1', subtitle: 'Arah pegunungan Riau–Sumbar' },
      { index: 1, name: 'Pasar Kuok', region: 'Kuok', kind: 'stop', u: 0.18, lat: 0.3120, lon: 100.8920, lineCode: 'KP1', subtitle: 'Desa wisata Kuok Kampar' },
      { index: 2, name: 'Puncak Kelok Indah PLTA', region: 'XIII Koto Kampar', kind: 'stop', u: 0.38, lat: 0.3160, lon: 100.7520, lineCode: 'KP1', subtitle: 'Panorama Waduk Koto Panjang' },
      { index: 3, name: 'RM Tanjung Alai', region: 'XIII Koto Kampar', kind: 'rm', u: 0.56, lat: 0.3350, lon: 100.6280, lineCode: 'RM', subtitle: 'Makan & rehat perbatasan' },
      { index: 4, name: 'Batu Bersurat', region: 'XIII Koto Kampar', kind: 'stop', u: 0.72, lat: 0.3890, lon: 100.7450, lineCode: 'KP2', subtitle: 'Kecamatan Batu Bersurat' },
      { index: 5, name: 'SPBU & Bengkel Merangin', region: 'Kuok', kind: 'spbu', u: 0.87, lat: 0.3690, lon: 100.9180, lineCode: 'SPBU', subtitle: 'Isi BBM & cek rem tanjakan' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Riau - Sumbar' },
      { u: 0.24, name: 'Jalan Kelok Indah Koto Panjang' },
      { u: 0.48, name: 'Jalan Raya Tanjung Alai' },
      { u: 0.70, name: 'Jalan Batu Bersurat' },
      { u: 0.86, name: 'Jalan Lintas Bangkinang - Kuok' },
    ],
  },
  {
    id: 'akap-siak-bungaraya',
    mode: 'akap',
    title: 'Bunga Raya – Sungai Apit',
    region: 'Kab. Siak Timur',
    kecamatan: 'Siak · Bunga Raya · Sabak Auh · Sungai Apit · Mengkapan',
    badge: 'SUNGAI APIT',
    subtitle: 'Siak · Bunga Raya · Sungai Apit · Pelabuhan Buton',
    realKm: 138.0,
    targetRadius: 295,
    bridgeURange: [0.38, 0.46],
    bridgeName: 'Jembatan Mengkapan Buton',
    waypoints: [
      { lat: 0.7995, lon: 102.0432, elev: 4.8 },
      { lat: 0.9020, lon: 102.1210, elev: 3.6 },
      { lat: 1.0150, lon: 102.1950, elev: 2.9 },
      { lat: 1.1580, lon: 102.2380, elev: 2.1 },
      { lat: 1.0890, lon: 102.0540, elev: 2.8 },
    ],
    pois: [
      { index: 0, name: 'Pool Kota Siak', region: 'Siak', kind: 'pool', u: 0.0, lat: 0.7995, lon: 102.0432, lineCode: 'SA1', subtitle: 'Lintas timur Negeri Istana' },
      { index: 1, name: 'Pasar Bunga Raya', region: 'Bunga Raya', kind: 'stop', u: 0.21, lat: 0.9020, lon: 102.1210, lineCode: 'SA1', subtitle: 'Lumbung padi Kabupaten Siak' },
      { index: 2, name: 'Sabak Auh', region: 'Sabak Auh', kind: 'stop', u: 0.40, lat: 1.0150, lon: 102.1950, lineCode: 'SA1', subtitle: 'Arah Sungai Apit & Buton' },
      { index: 3, name: 'Pelabuhan Mengkapan Buton', region: 'Sungai Apit', kind: 'stop', u: 0.59, lat: 1.1580, lon: 102.2380, lineCode: 'SA2', subtitle: 'Pelabuhan feri Kepri–Siak' },
      { index: 4, name: 'RM & SPBU Sungai Apit', region: 'Sungai Apit', kind: 'spbu', u: 0.81, lat: 1.0890, lon: 102.0540, lineCode: 'SPBU', subtitle: 'BBM, makan & servis' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Raya Siak - Bunga Raya' },
      { u: 0.28, name: 'Jalan Sabak Auh' },
      { u: 0.52, name: 'Jalan Pelabuhan Buton' },
      { u: 0.78, name: 'Jalan Lintas Sungai Apit' },
    ],
  },
  {
    id: 'akap-rohil-baganbatu',
    mode: 'akap',
    title: 'Bagan Batu – Simpang Kanan',
    region: 'Rohil Perbatasan Sumut',
    kecamatan: 'Bagan Sinembah (Bagan Batu) · Balai Jaya · Simpang Kanan',
    badge: 'BAGAN BATU',
    subtitle: 'Ujung Tanjung · Balai Jaya · Bagan Batu · Simpang Kanan',
    realKm: 176.5,
    targetRadius: 310,
    bridgeURange: [0.55, 0.62],
    bridgeName: 'Jembatan Sungai Rokan Hulu',
    waypoints: [
      { lat: 1.6080, lon: 100.9960, elev: 5.2 },
      { lat: 1.7350, lon: 100.6420, elev: 6.1 },
      { lat: 1.7010, lon: 100.4020, elev: 7.4 },
      { lat: 1.9450, lon: 100.4210, elev: 4.5 },
      { lat: 1.8820, lon: 100.7850, elev: 3.4 },
    ],
    pois: [
      { index: 0, name: 'Pool Ujung Tanjung', region: 'Tanah Putih', kind: 'pool', u: 0.0, lat: 1.6080, lon: 100.9960, lineCode: 'BB1', subtitle: 'Lintas barat Riau–Sumut' },
      { index: 1, name: 'Pasar Balai Jaya', region: 'Balai Jaya', kind: 'stop', u: 0.21, lat: 1.7350, lon: 100.6420, lineCode: 'BB1', subtitle: 'Kota lintas sawit Balai Jaya' },
      { index: 2, name: 'Terminal Bagan Batu', region: 'Bagan Sinembah', kind: 'stop', u: 0.42, lat: 1.7010, lon: 100.4020, lineCode: 'BB1', subtitle: 'Gerbang utama Riau–Sumut' },
      { index: 3, name: 'RM Simpang Kanan', region: 'Simpang Kanan', kind: 'rm', u: 0.63, lat: 1.9450, lon: 100.4210, lineCode: 'RM', subtitle: 'Rehat makan jalur utara' },
      { index: 4, name: 'SPBU & Bengkel Balam', region: 'Bangko Pusako', kind: 'spbu', u: 0.84, lat: 1.8820, lon: 100.7850, lineCode: 'SPBU', subtitle: 'BBM, istirahat & bengkel' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Timur Sumatera' },
      { u: 0.24, name: 'Jalan Jenderal Sudirman Bagan Batu' },
      { u: 0.56, name: 'Jalan Raya Simpang Kanan' },
      { u: 0.80, name: 'Jalan Lintas Balam KM 26' },
    ],
  },
  {
    id: 'akap-pelalawan-lirik',
    mode: 'akap',
    title: 'Teluk Meranti – Lirik – Rengat',
    region: 'Pelalawan – Inhu',
    kecamatan: 'Ukui · Lirik · Pasir Penyu · Kuala Kampar · Teluk Meranti',
    badge: 'LIRIK',
    subtitle: 'Ukui · Lirik · Japura · Pematang Reba',
    realKm: 164.0,
    targetRadius: 305,
    bridgeURange: [0.46, 0.53],
    bridgeName: 'Jembatan Sungai Lirik',
    waypoints: [
      { lat: 0.0445, lon: 102.0940, elev: 5.2 },
      { lat: -0.1750, lon: 102.2850, elev: 5.8 },
      { lat: -0.2980, lon: 102.3120, elev: 4.5 },
      { lat: -0.3710, lon: 102.4565, elev: 4.8 },
      { lat: -0.1420, lon: 102.5180, elev: 3.9 },
      { lat: 0.1480, lon: 102.5320, elev: 2.8 },
    ],
    pois: [
      { index: 0, name: 'Pool Pasar Ukui', region: 'Pelalawan', kind: 'pool', u: 0.0, lat: 0.0445, lon: 102.0940, lineCode: 'LR1', subtitle: 'Lintas selatan Pelalawan–Inhu' },
      { index: 1, name: 'Pasar Lirik', region: 'Lirik (Inhu)', kind: 'stop', u: 0.19, lat: -0.1750, lon: 102.2850, lineCode: 'LR1', subtitle: 'Kawasan Lintas Timur Lirik' },
      { index: 2, name: 'Bandara Japura', region: 'Lirik', kind: 'stop', u: 0.36, lat: -0.2980, lon: 102.3120, lineCode: 'LR1', subtitle: 'Akses bandara Indragiri Hulu' },
      { index: 3, name: 'Terminal Pematang Reba', region: 'Rengat Barat', kind: 'stop', u: 0.52, lat: -0.3710, lon: 102.4565, lineCode: 'LR2', subtitle: 'Simpang utama Inhu' },
      { index: 4, name: 'RM Lintas Teluk Meranti', region: 'Teluk Meranti', kind: 'rm', u: 0.71, lat: -0.1420, lon: 102.5180, lineCode: 'RM', subtitle: 'Istirahat jalur Bono Sungai Kampar' },
      { index: 5, name: 'SPBU & Bengkel Bunut Selatan', region: 'Bunut', kind: 'spbu', u: 0.87, lat: 0.1480, lon: 102.5320, lineCode: 'SPBU', subtitle: 'BBM & perbaikan armada' },
    ],
    streets: [
      { u: 0.0, name: 'Jalan Lintas Timur Ukui - Lirik' },
      { u: 0.28, name: 'Jalan Bandara Japura' },
      { u: 0.50, name: 'Jalan Lintas Pematang Reba' },
      { u: 0.74, name: 'Jalan Raya Teluk Meranti' },
    ],
  },
];

export const RIAU_ROUTE_LIST: RouteOptionMeta[] = RIAU_ROUTES.map((r) => ({
  id: r.id,
  mode: r.mode,
  title: r.title,
  region: r.region,
  kecamatan: r.kecamatan,
  badge: r.badge,
  realKm: r.realKm,
  subtitle: r.subtitle,
}));

export function resolveRouteDef(modeOrId: MissionMode | string): RiauRouteDef {
  const byId = RIAU_ROUTES.find((r) => r.id === modeOrId);
  if (byId) return byId;
  if (modeOrId === 'akap') return RIAU_ROUTES.find((r) => r.id === 'akap-kampar') ?? RIAU_ROUTES[5];
  return RIAU_ROUTES[0];
}

// Smoothly interpolate waypoints into a closed offline loop when live OSRM is temporarily unavailable
function buildSmoothOfflineGeo(waypoints: Waypoint[]): [number, number][] {
  const out: [number, number][] = [];
  const n = waypoints.length;
  const sub = 10;
  for (let i = 0; i < n; i++) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      const t2 = t * t;
      const t3 = t2 * t;
      const lon =
        0.5 *
        (2 * p1.lon +
          (-p0.lon + p2.lon) * t +
          (2 * p0.lon - 5 * p1.lon + 4 * p2.lon - p3.lon) * t2 +
          (-p0.lon + 3 * p1.lon - 3 * p2.lon + p3.lon) * t3);
      const lat =
        0.5 *
        (2 * p1.lat +
          (-p0.lat + p2.lat) * t +
          (2 * p0.lat - 5 * p1.lat + 4 * p2.lat - p3.lat) * t2 +
          (-p0.lat + 3 * p1.lat - 3 * p2.lat + p3.lat) * t3);
      out.push([lon, lat]);
    }
  }
  return out;
}

const liveRouteCache = new Map<string, RouteData>();

// Pengali ukuran dunia: jalan lebih panjang, tikungan lebih mirip bentuk aslinya
export const MAP_SCALE = 2.2;

// Buang ruas "masuk lalu putar balik" (efek titik singgah OSRM), lalu samakan jarak antar titik
// supaya posisi halte, nama jalan, dan peta GPS sejajar dengan jalan 3D.
function cleanGeo(coords: [number, number][]): [number, number][] {
  if (coords.length < 4) return coords;
  const mLat = 110540;
  const mLon = 111320 * Math.cos((coords[0][1] * Math.PI) / 180);
  const dist = (a: [number, number], b: [number, number]) =>
    Math.hypot((a[0] - b[0]) * mLon, (a[1] - b[1]) * mLat);

  const resample = (src: [number, number][], stepM: number): [number, number][] => {
    const out: [number, number][] = [src[0]];
    let need = stepM;
    for (let i = 1; i <= src.length; i++) {
      let a = src[i - 1];
      const b = src[i % src.length];
      let d = dist(a, b);
      while (d >= need) {
        const t = need / d;
        a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        out.push(a);
        d -= need;
        need = stepM;
      }
      need -= d;
    }
    if (out.length > 2 && dist(out[0], out[out.length - 1]) < stepM * 0.5) out.pop();
    return out;
  };

  const fine = resample(coords, 12);
  const kept: [number, number][] = [];
  for (let i = 0; i < fine.length; i++) {
    kept.push(fine[i]);
    // Cari titik terjauh (maks. ~1,4 km ruas) yang kembali ke tempat yang sama
    for (let j = Math.min(fine.length - 1, i + 120); j > i + 6; j--) {
      if (dist(fine[i], fine[j]) < 22) {
        i = j;
        break;
      }
    }
  }
  if (kept.length < 16) return coords;
  let total = 0;
  for (let i = 0; i < kept.length; i++) total += dist(kept[i], kept[(i + 1) % kept.length]);
  return resample(kept, total / 700);
}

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
  const scale = (targetRadius * MAP_SCALE) / maxExt;

  // Normalize base elevation so every route hugs terrain naturally instead of floating high in the air
  const rawElevs = waypoints.map((w) => w.elev);
  const minElev = Math.min(...rawElevs);
  const maxElev = Math.max(...rawElevs);
  const elevSpan = Math.max(0.01, maxElev - minElev);
  const targetMaxElev = Math.min(6.2, Math.max(2.6, elevSpan * 0.72 + 1.2));

  const out = raw.map((p, i) => {
    const t = (i / Math.max(1, raw.length)) * waypoints.length;
    const wi = Math.floor(t) % waypoints.length;
    const wn = (wi + 1) % waypoints.length;
    const frac = t - Math.floor(t);
    const smoothF = frac * frac * (3 - 2 * frac);
    const rawElev = waypoints[wi].elev * (1 - smoothF) + waypoints[wn].elev * smoothF;
    void rawElev; void minElev; void elevSpan; void targetMaxElev;
    const elev = 0.25; // dunia dibuat rata supaya ruas yang berdekatan tidak bertingkat
    return {
      x: p.x * scale,
      y: elev,
      z: p.z * scale,
    };
  });

  // Titik jalan tiap ~11 m (bentuk tikungan OSRM tetap terjaga)
  let perim = 0;
  for (let i = 0; i < out.length; i++) {
    const p = out[i];
    const q = out[(i + 1) % out.length];
    perim += Math.hypot(q.x - p.x, q.z - p.z);
  }
  const n = Math.max(60, Math.min(520, Math.round(perim / 11)));
  const sampled: { x: number; y: number; z: number }[] = [];
  for (let k = 0; k < n; k++) {
    const f = (k / n) * out.length;
    const i0 = Math.floor(f) % out.length;
    const p = out[i0];
    const q = out[(i0 + 1) % out.length];
    const t = f - Math.floor(f);
    sampled.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t });
  }

  const smooth = (passes: number) => {
    for (let pass = 0; pass < passes; pass++) {
      const tmp = sampled.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      for (let i = 0; i < n; i++) {
        const prev = tmp[(i - 1 + n) % n];
        const cur = tmp[i];
        const next = tmp[(i + 1) % n];
        sampled[i].x = prev.x * 0.22 + cur.x * 0.56 + next.x * 0.22;
        sampled[i].z = prev.z * 0.22 + cur.z * 0.56 + next.z * 0.22;
        sampled[i].y = prev.y * 0.28 + cur.y * 0.44 + next.y * 0.28;
      }
    }
  };
  smooth(3);

  // Radius tikungan minimum: aspal selebar ~16 m jadi patah/terlipat kalau tikungannya terlalu tajam
  const MAX_TURN = 0.4; // radian per ~11 m => radius sekitar 27 m
  const respace = () => {
    const src = sampled.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    const cum = [0];
    for (let i = 0; i < n; i++) {
      const p = src[i];
      const q = src[(i + 1) % n];
      cum.push(cum[i] + Math.hypot(q.x - p.x, q.z - p.z));
    }
    let seg = 0;
    for (let k = 1; k < n; k++) {
      const d = (k / n) * cum[n];
      while (cum[seg + 1] < d) seg++;
      const t = (d - cum[seg]) / Math.max(1e-6, cum[seg + 1] - cum[seg]);
      const p = src[seg];
      const q = src[(seg + 1) % n];
      sampled[k].x = p.x + (q.x - p.x) * t;
      sampled[k].y = p.y + (q.y - p.y) * t;
      sampled[k].z = p.z + (q.z - p.z) * t;
    }
  };
  // Pisah ruas menumpuk dan lenturkan tikungan bergantian
  for (let round = 0; round < 2; round++) {
    // Hanya pisahkan ruas yang SEJAJAR & menumpuk (pergi-pulang di jalan yang sama).
    // Persimpangan dibiarkan tetap berpotongan supaya bentuk peta tidak rusak.
    const MIN_CLEAR = 25;
    for (let pass = 0; pass < 24; pass++) {
      for (let i = 0; i < n; i++) {
        const a = sampled[i];
        const aP = sampled[(i - 1 + n) % n];
        const aN = sampled[(i + 1) % n];
        const aLen = Math.hypot(aN.x - aP.x, aN.z - aP.z) || 1;
        const tx = (aN.x - aP.x) / aLen;
        const tz = (aN.z - aP.z) / aLen;
        for (let j = i + 1; j < n; j++) {
          if (Math.min(j - i, n - (j - i)) < 8) continue;
          const b = sampled[j];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          if (dx * dx + dz * dz >= MIN_CLEAR * MIN_CLEAR) continue;
          const bP = sampled[(j - 1 + n) % n];
          const bN = sampled[(j + 1) % n];
          const bLen = Math.hypot(bN.x - bP.x, bN.z - bP.z) || 1;
          if (Math.abs((tx * (bN.x - bP.x) + tz * (bN.z - bP.z)) / bLen) < 0.8) continue;
          const side = -dx * tz + dz * tx;
          const sign = side < -0.5 ? -1 : 1;
          const push = (MIN_CLEAR - Math.abs(side)) * 0.4;
          if (push <= 0) continue;
          a.x += tz * sign * push;
          a.z -= tx * sign * push;
          b.x -= tz * sign * push;
          b.z += tx * sign * push;
        }
      }
      smooth(1);
    }

    for (let pass = 0; pass < 400; pass++) {
      respace();
      const mark = new Set<number>();
      for (let i = 0; i < n; i++) {
        const a = sampled[(i - 1 + n) % n];
        const c = sampled[i];
        const b = sampled[(i + 1) % n];
        const t = Math.atan2(b.x - c.x, b.z - c.z) - Math.atan2(c.x - a.x, c.z - a.z);
        if (Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > MAX_TURN) {
          for (let o = -3; o <= 3; o++) mark.add((i + o + n) % n);
        }
      }
      if (mark.size === 0) break;
      const tmp = sampled.map((p) => ({ x: p.x, z: p.z }));
      for (const i of mark) {
        const prev = tmp[(i - 1 + n) % n];
        const next = tmp[(i + 1) % n];
        sampled[i].x = tmp[i].x * 0.5 + (prev.x + next.x) * 0.25;
        sampled[i].z = tmp[i].z * 0.5 + (prev.z + next.z) * 0.25;
      }
    }
  }

  // 4) Clamp longitudinal elevation gradient across the closed loop (max 5.5% smooth highway grade)
  const maxGrade = 0.055;
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < n; i++) {
      const a = sampled[i];
      const b = sampled[(i + 1) % n];
      const horiz = Math.hypot(b.x - a.x, b.z - a.z);
      const maxDy = horiz * maxGrade;
      const dy = b.y - a.y;
      if (Math.abs(dy) > maxDy) {
        const adjust = (Math.abs(dy) - maxDy) * 0.5 * Math.sign(dy);
        a.y += adjust;
        b.y -= adjust;
      }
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
  const siak = segments.findIndex((s) => /jembatan siak|tengku agung|pedamaran/i.test(s.name));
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

export function getFallbackRoute(modeOrId: MissionMode | string): RouteData {
  const def = resolveRouteDef(modeOrId);
  const cached = liveRouteCache.get(def.id);
  if (cached) return cached;
  const geoCoords = cleanGeo(def.offlineGeo ?? buildSmoothOfflineGeo(def.waypoints));
  const snappedPois = snapPoisToCoords(def.pois, geoCoords);
  return {
    id: def.id,
    mode: def.mode,
    title: def.title,
    subtitle: def.subtitle,
    source: 'osrm-offline',
    worldPoints: projectGeoToWorld(geoCoords, def.targetRadius, def.waypoints),
    geoCoords,
    streetSegments: def.streets,
    realKm: def.realKm,
    pois: snappedPois,
    bridgeURange: def.bridgeURange,
    bridgeName: def.bridgeName,
  };
}

export async function fetchOsrmRiauRoute(modeOrId: MissionMode | string): Promise<RouteData> {
  const def = resolveRouteDef(modeOrId);
  const cached = liveRouteCache.get(def.id);
  if (cached) return cached;

  const fallback = getFallbackRoute(def.id);
  const coordStr = [...def.waypoints, def.waypoints[0]]
    .map((w) => `${w.lon.toFixed(5)},${w.lat.toFixed(5)}`)
    .join(';');

  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson&steps=true&continue_straight=true`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 8500);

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

    const trimmed = cleanGeo(coords.length > 2 ? coords.slice(0, -1) : coords);
    const worldPoints = projectGeoToWorld(trimmed, def.targetRadius, def.waypoints);
    if (worldPoints.length < 12) return fallback;

    const streetSegments = buildStreetSegments(route?.legs, trimmed, fallback.streetSegments);
    const snappedPois = snapPoisToCoords(fallback.pois, trimmed);
    const bridgeInfo = findBridgeRange(streetSegments, fallback.bridgeURange, fallback.bridgeName);
    const realKm = route?.distance ? Math.max(8, Math.round((route.distance / 1000) * 10) / 10) : fallback.realKm;

    const live: RouteData = {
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
    liveRouteCache.set(def.id, live);
    return live;
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timer);
  }
}
