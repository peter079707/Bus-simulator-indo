import { useMemo, useState } from 'react';
import {
  Briefcase,
  Bus,
  ChevronDown,
  ChevronUp,
  Clock,
  Gamepad2,
  Home,
  MapPin,
  MessageCircle,
  Play,
  Route,
  Star,
  Users,
  Warehouse,
} from 'lucide-react';
import { RIAU_ROUTE_LIST } from '../game/osrm';
import { formatRp, formatSaldo, type DailyPiketInfo, type MissionMode, type SaveData } from '../game/types';
import { PWAInstallButton } from './PWAInstall';

interface TitleScreenProps {
  save: SaveData;
  piket: DailyPiketInfo;
  claimableMissions: number;
  gamepadConnected: boolean;
  onStartCommute: () => void;
  onStart: (mission: MissionMode, routeId?: string) => void;
  onOpenGarage: () => void;
  onOpenRoom: () => void;
  onOpenMissions: () => void;
}

function formatShiftHour(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function TitleScreen({
  save,
  piket,
  claimableMissions,
  gamepadConnected,
  onStartCommute,
  onStart,
  onOpenGarage,
  onOpenRoom,
  onOpenMissions,
}: TitleScreenProps) {
  const initialMode: MissionMode = save.preferences.missionMode === 'akap' ? 'akap' : 'kota';
  const [freeRoamOpen, setFreeRoamOpen] = useState(false);
  const [tab, setTab] = useState<MissionMode>(initialMode);
  const [selectedId, setSelectedId] = useState<string>(
    save.preferences.routeId || (initialMode === 'akap' ? 'akap-kampar' : 'pku-sudirman'),
  );

  const kotaCount = useMemo(() => RIAU_ROUTE_LIST.filter((r) => r.mode === 'kota').length, []);
  const akapCount = useMemo(() => RIAU_ROUTE_LIST.filter((r) => r.mode === 'akap').length, []);
  const routes = useMemo(() => RIAU_ROUTE_LIST.filter((r) => r.mode === tab), [tab]);
  const activeRoute =
    RIAU_ROUTE_LIST.find((r) => r.id === selectedId) ?? routes[0] ?? RIAU_ROUTE_LIST[0];

  const handleTab = (next: MissionMode) => {
    setTab(next);
    const firstInTab = RIAU_ROUTE_LIST.find((r) => r.mode === next);
    if (firstInTab && activeRoute.mode !== next) {
      setSelectedId(firstInTab.id);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-10">
      {/* Top quiet line */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-sm font-medium tracking-wide text-slate-100/95 drop-shadow">
          <span className="rounded border border-amber-400/50 bg-[#0b1118]/85 px-2 py-0.5 font-mono-num text-xs font-bold text-amber-300">
            Hari ke-{piket.day}
          </span>
          <span>
            {piket.shiftLabel} · Jaringan {RIAU_ROUTE_LIST.length} Rute Riau
          </span>
        </div>
        {gamepadConnected && (
          <div className="flex items-center gap-2 text-xs font-medium text-amber-300 drop-shadow">
            <Gamepad2 size={15} />
            <span>Stik DualSense Terhubung</span>
          </div>
        )}
      </div>

      {/* Left-aligned hero stack leaving live 3D Riau city unobstructed */}
      <div className="pointer-events-auto max-w-xl">
        <h1 className="font-display text-5xl font-bold leading-[0.95] tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.68)] md:text-7xl">
          Trayek Riau
        </h1>
        <p className="mt-2.5 max-w-lg text-xs leading-relaxed text-slate-100/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] md:text-sm">
          Mulai hari dari rumah menuju <span className="font-semibold text-amber-300">Kantor Pool</span> untuk{' '}
          <span className="font-semibold text-white">Ceklok In</span> dan menerima jadwal rute piket hari ini. Jalanan ramai bersama bus NPC rekan PO Riau.
        </p>

        {/* Daily Shift Briefing Card (Home -> Pool -> Ceklok In) */}
        <div className="mt-4 rounded-xl border border-white/15 bg-[#0b1118]/92 p-3.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Briefcase size={14} />
              <span>Jadwal Berangkat Kerja · {save.driverName || 'Sopir Riau'}</span>
            </div>
            <div className="flex items-center gap-2 font-mono-num text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Star size={12} className="fill-amber-400 text-amber-400" />
                {save.poRating.toFixed(1)}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-200">
                <Clock size={12} className="text-sky-300" />
                <span>Masuk {formatShiftHour(piket.shiftStartHour)} WIB</span>
              </span>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px]">
            <div>
              <div className="text-[10px] text-slate-400">Tugas Rute</div>
              <div className="font-semibold text-amber-200">Di Kantor Pool</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Gaji Pokok</div>
              <div className="font-mono-num font-bold text-emerald-300">
                {formatRp(piket.baseSalaryRp)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Rekan Aktif</div>
              <div className="inline-flex items-center gap-1 font-semibold text-sky-300">
                <Users size={11} />
                {piket.colleagues.length} Bus NPC
              </div>
            </div>
          </div>

          {/* Subtle NPC Roster Pills */}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {piket.colleagues.map((c) => (
              <span
                key={c.id}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-200"
              >
                <Bus size={10} style={{ color: c.accentHex }} />
                <span>{c.driverName}</span>
                <span className="text-slate-400">· {c.poName}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Main CTAs */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            onClick={onStartCommute}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-xl transition-transform duration-150 hover:bg-amber-400 active:scale-95"
          >
            <Play size={17} fill="currentColor" />
            <span>Berangkat ke Kantor Pool</span>
          </button>

          <button
            onClick={onOpenMissions}
            className={`relative flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-3 text-sm font-semibold transition-colors duration-150 ${
              claimableMissions > 0
                ? 'border-emerald-400/70 bg-emerald-950/90 text-emerald-200 hover:bg-emerald-900'
                : 'border-white/25 bg-[#0b1118]/88 text-emerald-200 hover:border-emerald-400/50 hover:bg-[#141f2c]'
            }`}
          >
            <MessageCircle size={16} />
            <span>Misi</span>
            {claimableMissions > 0 && (
              <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 font-mono-num text-[10px] font-black leading-none text-slate-950">
                {claimableMissions}
              </span>
            )}
          </button>

          <button
            onClick={onOpenRoom}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/25 bg-[#0b1118]/88 px-3.5 py-3 text-sm font-semibold text-amber-200 transition-colors duration-150 hover:border-amber-400/50 hover:bg-[#141f2c]"
          >
            <Home size={16} />
            <span>Kamar Sopir</span>
          </button>

          <button
            onClick={onOpenGarage}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/25 bg-[#0b1118]/88 px-3.5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:border-white/50 hover:bg-[#141f2c]"
          >
            <Warehouse size={16} />
            <span>Garasi</span>
          </button>

          <PWAInstallButton />
        </div>

        {/* Optional Collapsible Free Roam Route Picker */}
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setFreeRoamOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-200/90 underline-offset-4 drop-shadow hover:text-amber-300 hover:underline"
          >
            {freeRoamOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <span>Mode Bebas (Pilih Rute Sendiri)</span>
          </button>

          {freeRoamOpen && (
            <div className="mt-2 rounded-xl border border-white/15 bg-[#0b1118]/92 p-2.5 shadow-2xl">
              <div className="mb-2 flex items-center gap-1.5">
                <button
                  onClick={() => handleTab('kota')}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'kota'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <MapPin size={13} />
                  <span>Bus Kota ({kotaCount})</span>
                </button>
                <button
                  onClick={() => handleTab('akap')}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'akap'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Route size={13} />
                  <span>AKAP ({akapCount})</span>
                </button>
              </div>

              <div className="hud-scroll grid max-h-32 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
                {routes.map((r) => {
                  const isSel = r.id === activeRoute.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`flex cursor-pointer flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                        isSel
                          ? 'border-amber-400 bg-amber-500/20 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{r.title}</span>
                        <span className="shrink-0 font-mono-num text-[10px] font-semibold text-amber-300">
                          {r.realKm.toFixed(0)} km
                        </span>
                      </div>
                      <div className="w-full truncate text-[10px] text-slate-300/90">
                        {r.region} · {r.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onStart(activeRoute.mode, activeRoute.id)}
                className="mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/30"
              >
                <Play size={13} fill="currentColor" />
                <span>Main Bebas · {activeRoute.title}</span>
              </button>
            </div>
          )}
        </div>

        {/* Clean unboxed career metadata */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-xs font-medium text-slate-200/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
          <span>Level {save.level}</span>
          <span aria-hidden="true">·</span>
          <span className={save.cheatUnlimitedMoney ? 'font-bold text-emerald-300' : undefined}>
            {formatSaldo(save.money, save.cheatUnlimitedMoney)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{save.totalShiftsDone} Shift</span>
          <span aria-hidden="true">·</span>
          <span>{save.ownedBusIds.length}/6 Armada</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <MapPin size={12} className="text-sky-300" />
            Riau, Indonesia
          </span>
        </div>
      </div>

      {/* Bottom quiet control hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200/80 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
        <span>Keyboard: WASD / Panah · Spasi Pintu · H Klakson / Telolet · Z/X Sein · M Matik/Manual · Q/E Gigi</span>
        <span>Kontrol Setir &amp; Arrow Sentuh · Stik PS5 DualSense</span>
      </div>
    </div>
  );
}
