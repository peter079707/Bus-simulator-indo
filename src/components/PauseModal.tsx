import { useState } from 'react';
import {
  Car,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Disc,
  Gamepad2,
  MapPin,
  Moon,
  Play,
  RotateCcw,
  Route,
  Sun,
  Sunrise,
  Sunset,
  Trophy,
  Volume2,
  VolumeX,
  Warehouse,
} from 'lucide-react';
import { RIAU_ROUTE_LIST } from '../game/osrm';
import {
  ACHIEVEMENT_LIST,
  formatRp,
  type HudSnapshot,
  type MissionMode,
  type SaveData,
  type SteerControlMode,
  type TimePreset,
  type TrafficDensityMode,
  type WeatherType,
} from '../game/types';
import { PWAInstallButton } from './PWAInstall';

interface PauseModalProps {
  hud: HudSnapshot;
  save: SaveData;
  muted: boolean;
  onResume: () => void;
  onOpenGarage: () => void;
  onSwitchMission: (mode: MissionMode) => void;
  onSwitchRoute: (routeId: string) => void;
  onSteerMode: (mode: SteerControlMode) => void;
  onTimePreset: (p: TimePreset) => void;
  onWeather: (w: WeatherType) => void;
  onTrafficMode: (mode: TrafficDensityMode) => void;
  onToggleManual: () => void;
  onToggleMute: () => void;
  onResetRoad: () => void;
  onResetProgress: () => void;
}

const TIME_OPTIONS: { id: TimePreset; label: string; icon: typeof Sun }[] = [
  { id: 'auto', label: 'Otomatis', icon: Sun },
  { id: 'morning', label: 'Pagi', icon: Sunrise },
  { id: 'noon', label: 'Siang', icon: Sun },
  { id: 'sunset', label: 'Senja', icon: Sunset },
  { id: 'night', label: 'Malam', icon: Moon },
];

const WEATHER_OPTIONS: { id: WeatherType; label: string; icon: typeof Sun }[] = [
  { id: 'clear', label: 'Cerah', icon: Sun },
  { id: 'overcast', label: 'Mendung', icon: Cloud },
  { id: 'fog', label: 'Kabut', icon: CloudFog },
  { id: 'rain', label: 'Hujan', icon: CloudRain },
  { id: 'storm', label: 'Badai', icon: CloudLightning },
];

const TRAFFIC_OPTIONS: { id: TrafficDensityMode; label: string; desc: string }[] = [
  { id: 'sepi', label: 'Sepi / Lancar', desc: '6 kendaraan' },
  { id: 'normal', label: 'Normal', desc: '16 kendaraan' },
  { id: 'padat', label: 'Padat / Macet', desc: '34 kendaraan' },
];

export function PauseModal({
  hud,
  save,
  muted,
  onResume,
  onOpenGarage,
  onSwitchMission,
  onSwitchRoute,
  onSteerMode,
  onTimePreset,
  onWeather,
  onTrafficMode,
  onToggleManual,
  onToggleMute,
  onResetRoad,
  onResetProgress,
}: PauseModalProps) {
  const [routeTab, setRouteTab] = useState<MissionMode>(hud.missionMode);
  const kotaCount = RIAU_ROUTE_LIST.filter((r) => r.mode === 'kota').length;
  const akapCount = RIAU_ROUTE_LIST.filter((r) => r.mode === 'akap').length;
  const filteredRoutes = RIAU_ROUTE_LIST.filter((r) => r.mode === routeTab);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="hud-scroll flex max-h-[90vh] w-full max-w-3xl flex-col gap-5 overflow-y-auto rounded-xl border border-white/15 bg-[#0d141e] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-3xl font-bold text-white">Jeda & Pengaturan</h2>
            <p className="text-xs text-slate-400 font-mono-num">
              Level {save.level} · Skor Aman {hud.safetyScore}% · Total {save.totalKm.toFixed(1)} km · {save.totalTrips} Putaran
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Peta: <span className={hud.routeSource === 'osrm-live' ? 'text-emerald-400' : 'text-amber-300'}>
                {hud.routeSource === 'osrm-live' ? 'OSRM Riau Live' : 'Rute Riau Offline'}
              </span> · {hud.routeTitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton compact />
            <button
              onClick={onOpenGarage}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/10"
            >
              <Warehouse size={14} />
              <span>Garasi & Modif</span>
            </button>
            <button
              onClick={onResume}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Play size={14} fill="currentColor" />
              <span>Lanjutkan</span>
            </button>
          </div>
        </div>

        {/* Shift summary */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="text-[11px] text-slate-400">Pendapatan Sesi</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400 sm:text-xl">
              +{formatRp(hud.sessionEarnings)}
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="text-[11px] text-slate-400">Total Denda</div>
            <div className="font-mono-num text-lg font-bold text-red-400 sm:text-xl">
              −{formatRp(hud.sessionFines)}
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="text-[11px] text-slate-400">Halte Dilayani</div>
            <div className="font-mono-num text-lg font-bold text-white sm:text-xl">{hud.sessionStops}</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="text-[11px] text-slate-400">Saldo Kas</div>
            <div className="font-mono-num text-lg font-bold text-amber-400 sm:text-xl">{formatRp(hud.money)}</div>
          </div>
        </div>

        {/* Mission Route & Steering Control Mode */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-300">Pilih Rute Riau — Kecamatan & Kabupaten ({RIAU_ROUTE_LIST.length} Rute)</div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setRouteTab('kota')}
                  className={`flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                    routeTab === 'kota'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <MapPin size={12} />
                  <span>Kota ({kotaCount})</span>
                </button>
                <button
                  onClick={() => setRouteTab('akap')}
                  className={`flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                    routeTab === 'akap'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Route size={12} />
                  <span>AKAP Lintas ({akapCount})</span>
                </button>
              </div>
            </div>
            <div className="hud-scroll grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
              {filteredRoutes.map((r) => {
                const active = hud.routeId === r.id;
                return (
                  <button
                    key={r.id}
                    onClick={() => onSwitchRoute(r.id)}
                    className={`flex cursor-pointer flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold">{r.title}</span>
                      <span className="shrink-0 font-mono-num text-[10px] text-amber-300">{r.realKm.toFixed(0)} km</span>
                    </div>
                    <span className="w-full truncate text-[10px] text-slate-400">{r.region}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-300">Mode Kendali Setir Layar</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => onSteerMode('arrow')}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  hud.steerMode === 'arrow'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                }`}
              >
                <span>Tombol Arrow</span>
              </button>
              <button
                onClick={() => onSteerMode('wheel')}
                className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  hud.steerMode === 'wheel'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                }`}
              >
                <Disc size={13} />
                <span>Setir Putar</span>
              </button>
            </div>
          </div>
        </div>

        {/* Time & Weather */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-medium text-slate-300">Waktu & Siklus Siang-Malam</div>
            <div className="flex flex-wrap gap-1.5">
              {TIME_OPTIONS.map((t) => {
                const Icon = t.icon;
                const active = hud.timePreset === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onTimePreset(t.id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-300">Cuaca</div>
            <div className="flex flex-wrap gap-1.5">
              {WEATHER_OPTIONS.map((w) => {
                const Icon = w.icon;
                const active = hud.weather === w.id;
                return (
                  <button
                    key={w.id}
                    onClick={() => onWeather(w.id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{w.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Traffic Density Selector */}
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Car size={13} className="text-orange-400" />
            <span>Kepadatan Lalu Lintas (Tombol T)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TRAFFIC_OPTIONS.map((t) => {
              const active = hud.trafficMode === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => onTrafficMode(t.id)}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? t.id === 'padat'
                        ? 'border-orange-400 bg-orange-500/20 text-orange-300'
                        : t.id === 'sepi'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                        : 'border-sky-400 bg-sky-500/20 text-sky-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="font-mono-num text-[10px] opacity-75">({t.desc})</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toggles row */}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <button
            onClick={onToggleManual}
            className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-medium ${
              hud.manualGear
                ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            Transmisi: {hud.manualGear ? 'Non-Matik / Manual (Q/E)' : 'Matik / Otomatis'}
          </button>
          <button
            onClick={onToggleMute}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{muted ? 'Suara Mati' : 'Suara Aktif'}</span>
          </button>
          <button
            onClick={() => {
              onResetRoad();
              onResume();
            }}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <RotateCcw size={14} />
            <span>Kembali ke Jalur</span>
          </button>
          <button
            onClick={onResetProgress}
            className="ml-auto cursor-pointer rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20"
          >
            Reset Karir
          </button>
        </div>

        {/* Achievements */}
        <div className="border-t border-white/10 pt-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Trophy size={13} className="text-amber-400" />
            <span>Pencapaian ({save.achievements.length}/{ACHIEVEMENT_LIST.length})</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ACHIEVEMENT_LIST.map((a) => {
              const unlocked = save.achievements.includes(a.id);
              return (
                <div
                  key={a.id}
                  className={`flex flex-col rounded-lg border px-3 py-2 ${
                    unlocked
                      ? 'border-amber-400/40 bg-amber-500/10 text-white'
                      : 'border-white/5 bg-white/[0.02] text-slate-500'
                  }`}
                >
                  <span className="text-xs font-semibold">{a.title}</span>
                  <span className="text-[11px] opacity-80">{a.description}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Controls Reference (Touch / Keyboard / PS5 DualSense) */}
        <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-4 text-[11px] text-slate-400 md:grid-cols-3">
          <div>
            <div className="mb-1 font-semibold text-amber-300">HP & Tablet Android (Layar Sentuh)</div>
            <p>Multi-touch aktif di semua sudut kamera: jempol kiri putar Setir / Panah, jempol kanan injak pedal REM ANGIN & GAS. Tuas Rem Angin (P), Retarder (0–3), Persneling (R · N · D / 1–6), Lampu (OFF/KOTA/DEKAT/JAUH, DIM, Kabin), serta Wiper (OFF/INT/LOW/HIGH) selalu tampil di layar.</p>
          </div>
          <div>
            <div className="mb-1 font-semibold text-slate-200">Kontrol Keyboard PC</div>
            <p>K: Starter · P: Peta GPS · T: Lalu Lintas · WASD / Panah: Setir, Gas, Pedal Rem Angin · Spasi: Pintu · U: Tuas Rem Angin (P) · R: Retarder (0–3) · H: Klakson / Telolet · Z/X/B: Sein & Hazard · V: Mode Wiper · L: Mode Lampu · J: Tahan Dim · I: Lampu Kabin · C: Kamera · M: Matik/Manual · N: Netral · Q/E: Gigi · G: Garasi · F: Reset Jalur</p>
          </div>
          <div>
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-200">
              <Gamepad2 size={13} className="text-amber-400" />
              <span>Kontrol Stik / Gamepad</span>
            </div>
            <p>L3: Starter · Stik Kiri: Setir · R2/L2: Gas & Rem · ✕: Pintu · ○: Retarder · □: Klakson · △: Kamera · L1/R1: Sein / Gigi · Atas: Wiper · Bawah: Hazard · Kiri/Kanan: Gigi</p>
          </div>
        </div>
      </div>
    </div>
  );
}
