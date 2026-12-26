import { useMemo, useState } from 'react';
import { Gamepad2, MapPin, Play, Route, Warehouse } from 'lucide-react';
import { RIAU_ROUTE_LIST } from '../game/osrm';
import { formatRp, type MissionMode, type SaveData } from '../game/types';
import { PWAInstallButton } from './PWAInstall';

interface TitleScreenProps {
  save: SaveData;
  gamepadConnected: boolean;
  onStart: (mission: MissionMode, routeId?: string) => void;
  onOpenGarage: () => void;
}

export function TitleScreen({ save, gamepadConnected, onStart, onOpenGarage }: TitleScreenProps) {
  const initialMode: MissionMode = save.preferences.missionMode === 'akap' ? 'akap' : 'kota';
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
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium tracking-wide text-slate-100/90 drop-shadow">
          Peta OSRM Provinsi Riau · {RIAU_ROUTE_LIST.length} Rute Kecamatan & Kabupaten
        </div>
        {gamepadConnected && (
          <div className="flex items-center gap-2 text-xs font-medium text-amber-300 drop-shadow">
            <Gamepad2 size={15} />
            <span>Stik DualSense Terhubung</span>
          </div>
        )}
      </div>

      {/* Left-aligned hero stack leaving live 3D Riau city unobstructed */}
      <div className="pointer-events-auto max-w-2xl">
        <h1 className="font-display text-5xl font-bold leading-[0.95] tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.68)] md:text-7xl">
          Trayek Riau
        </h1>
        <p className="mt-2.5 max-w-xl text-xs leading-relaxed text-slate-100/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] md:text-sm">
          Pilih {kotaCount} jalur Bus Kota antar-kecamatan Pekanbaru atau {akapCount} AKAP Lintas Kabupaten/Kota se-Riau (Kampar, Siak, Dumai, Bengkalis, Duri, Pelalawan, Kuansing, Rohul, Inhu–Inhil, dan Rohil).
        </p>

        {/* Category Tabs + Compact Riau Route Picker */}
        <div className="mt-4 max-w-xl rounded-xl border border-white/15 bg-[#0b1118]/90 p-2.5 shadow-2xl">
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
              <span>Bus Kota Pekanbaru ({kotaCount})</span>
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
              <span>AKAP Lintas Riau ({akapCount})</span>
            </button>
          </div>

          <div className="hud-scroll grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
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
        </div>

        {/* Main CTAs */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            onClick={() => onStart(activeRoute.mode, activeRoute.id)}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-xl transition-transform duration-150 hover:bg-amber-400 active:scale-95"
          >
            <Play size={17} fill="currentColor" />
            <span>Mulai · {activeRoute.title}</span>
          </button>

          <button
            onClick={onOpenGarage}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/25 bg-[#0b1118]/85 px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:border-white/50 hover:bg-[#141f2c]"
          >
            <Warehouse size={17} />
            <span>Garasi & Modif</span>
          </button>

          <PWAInstallButton />
        </div>

        {/* Clean unboxed career metadata */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-200/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] font-mono-num">
          <span>Level {save.level}</span>
          <span aria-hidden="true">·</span>
          <span>{formatRp(save.money)}</span>
          <span aria-hidden="true">·</span>
          <span>{save.ownedBusIds.length}/6 Armada</span>
          <span aria-hidden="true">·</span>
          <span>{save.totalPassengers} Penumpang</span>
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
        <span>Kontrol Setir & Arrow Sentuh · Stik PS5 DualSense</span>
      </div>
    </div>
  );
}
