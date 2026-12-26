import { MapPin, Play, Route, Warehouse, Gamepad2 } from 'lucide-react';
import { formatRp, type MissionMode, type SaveData } from '../game/types';

interface TitleScreenProps {
  save: SaveData;
  gamepadConnected: boolean;
  onStart: (mission: MissionMode) => void;
  onOpenGarage: () => void;
}

export function TitleScreen({ save, gamepadConnected, onStart, onOpenGarage }: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12">
      {/* Top quiet line */}
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium tracking-wide text-slate-100/90 drop-shadow">
          Peta OSRM Provinsi Riau · Simulator Bus 3D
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
        <h1 className="font-display text-6xl font-bold leading-[0.95] tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.68)] md:text-8xl">
          Trayek Riau
        </h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-100/90 drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)] md:text-base">
          Jelajahi rute nyata OSRM wilayah Riau dengan pilihan misi Bus Kota Pekanbaru atau AKAP Lintas Kampar–Bangkinang. Lengkap dengan Pool Depo, Halte, Rumah Makan, SPBU istirahat tidur, bengkel perbaikan, dan modifikasi armada.
        </p>

        {/* Two clear Mission CTAs + Garage */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={() => onStart('kota')}
            className="flex cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-xl transition-transform duration-150 hover:bg-amber-400 active:scale-95"
          >
            <Play size={17} fill="currentColor" />
            <span>Misi Bus Kota (Pekanbaru)</span>
          </button>

          <button
            onClick={() => onStart('akap')}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-400/60 bg-[#0b1118]/90 px-5 py-3 text-sm font-semibold text-amber-300 shadow-xl transition-colors duration-150 hover:bg-amber-500/20"
          >
            <Route size={17} />
            <span>Misi AKAP (Lintas Riau)</span>
          </button>

          <button
            onClick={onOpenGarage}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/25 bg-[#0b1118]/85 px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:border-white/50 hover:bg-[#141f2c]"
          >
            <Warehouse size={17} />
            <span>Garasi & Modif</span>
          </button>
        </div>

        {/* Clean unboxed career metadata */}
        <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-200/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] font-mono-num">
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
