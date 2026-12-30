import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CloudRain,
  Disc,
  DoorClosed,
  DoorOpen,
  Lightbulb,
  Music,
  Power,
  RotateCcw,
  Sun,
  TriangleAlert,
  Tv,
  Wind,
  Zap,
} from 'lucide-react';
import type { BlinkerState, HudSnapshot, LightMode, RetarderLevel, WiperMode } from '../game/types';

export interface TouchPedalHandlers {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void;
  onLostPointerCapture: (e: ReactPointerEvent<HTMLElement>) => void;
  onContextMenu: (e: ReactMouseEvent<HTMLElement>) => void;
}

/** Realistic vertical parking handbrake lever (Rem Tangan / P) */
export function AirBrakeLever({
  engaged,
  airBar,
  airPressure,
  onToggle,
  compact = false,
}: {
  engaged: boolean;
  airBar: number;
  airPressure: number;
  onToggle: () => void;
  compact?: boolean;
}) {
  const lowAir = airPressure < 32;
  return (
    <button
      type="button"
      onClick={onToggle}
      title="Rem Tangan / Parkir (U) — Tarik untuk mengunci bus saat berhenti"
      className={`group flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border transition-all duration-150 active:scale-[0.98] ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      } ${
        engaged
          ? 'border-red-400/80 bg-red-950/92 text-red-100 shadow-lg shadow-red-900/40'
          : lowAir
          ? 'border-amber-400/80 bg-amber-950/88 text-amber-100'
          : 'border-white/15 bg-[#0b1118]/92 text-slate-200 hover:border-sky-400/50'
      }`}
    >
      {/* Physical vertical lever slot & sliding red parking knob */}
      <div className="relative flex h-12 w-6 shrink-0 flex-col items-center justify-between rounded-md border border-white/15 bg-black/70 py-1">
        <div className="h-8 w-1 rounded-full bg-white/15" />
        <div
          className={`absolute left-1/2 h-4 w-5 -translate-x-1/2 rounded border transition-all duration-200 ease-out ${
            engaged
              ? 'top-1 border-red-200 bg-gradient-to-b from-red-400 to-red-700 shadow-md shadow-red-500/40'
              : 'bottom-1 border-sky-200/80 bg-gradient-to-b from-slate-300 to-slate-500 shadow-sm'
          }`}
        />
      </div>

      <div className="flex flex-col items-start leading-tight">
        <div className="flex items-center gap-1">
          <span
            className={`flex h-4 w-4 items-center justify-center rounded-sm text-[9px] font-black leading-none ${
              engaged ? 'bg-red-500 text-white' : 'bg-white/10 text-sky-300'
            }`}
          >
            P
          </span>
          <span className="whitespace-nowrap text-[11px] font-bold">
            {compact ? 'Tangan' : 'Rem Tangan'}
          </span>
        </div>
        <span className={`text-[10px] font-semibold ${engaged ? 'text-red-300' : 'text-emerald-300'}`}>
          {engaged ? 'TERKUNCI' : 'LEPAS'}
        </span>
        <div className="mt-1 flex items-center gap-1.5">
          <div className="h-1.5 w-11 overflow-hidden rounded-full bg-black/60">
            <div
              className={`h-full transition-all duration-200 ease-out ${
                engaged ? 'bg-red-400' : lowAir ? 'bg-amber-400' : 'bg-sky-400'
              }`}
              style={{ width: `${Math.max(4, Math.min(100, airPressure))}%` }}
            />
          </div>
          <span className="font-mono-num text-[9px] text-sky-200">{airBar.toFixed(1)}b</span>
        </div>
      </div>
    </button>
  );
}

/** Prominent ON/OFF Tuas Rem Angin (Exhaust / Pneumatic Brake) — slows bus smoothly without slamming! */
export function RetarderLever({
  level,
  onSetLevel,
  onToggle,
  compact = false,
}: {
  level: RetarderLevel;
  onSetLevel: (lvl: RetarderLevel) => void;
  onToggle?: () => void;
  compact?: boolean;
}) {
  const isOn = level > 0;
  const handleToggle = () => {
    if (onToggle) onToggle();
    else onSetLevel(isOn ? 0 : 2);
  };
  return (
    <div
      className={`flex shrink-0 flex-col gap-1.5 rounded-xl border transition-all duration-150 ${
        compact ? 'px-2 py-1.5' : 'px-2.5 py-2'
      } ${
        isOn
          ? 'border-sky-400/80 bg-[#0d2236]/95 shadow-lg shadow-sky-900/40'
          : 'border-white/15 bg-[#0b1118]/92'
      }`}
      title="Tuas Rem Angin ON/OFF (R) — Perlambat laju bus dengan halus tanpa berhenti mendadak"
    >
      <button
        type="button"
        onClick={handleToggle}
        className="flex cursor-pointer items-center justify-between gap-2 text-left transition-transform active:scale-[0.97]"
      >
        <div className="flex items-center gap-1.5">
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-lg border transition-all duration-150 ${
              isOn
                ? 'border-sky-300 bg-sky-500/35 text-sky-100'
                : 'border-white/15 bg-white/[0.06] text-slate-300'
            }`}
          >
            <Wind size={13} />
          </span>
          <div className="flex flex-col leading-tight">
            <span className="whitespace-nowrap text-[11px] font-bold text-white">Rem Angin</span>
            <span className={`text-[9px] font-semibold ${isOn ? 'text-sky-300' : 'text-slate-400'}`}>
              {isOn ? `AKTIF · T${level}` : 'NONAKTIF'}
            </span>
          </div>
        </div>
        {/* Big tactile ON / OFF lever pill */}
        <div
          className={`relative flex h-6 w-11 shrink-0 items-center rounded-full border p-0.5 transition-all duration-200 ease-out ${
            isOn
              ? 'border-sky-300 bg-sky-500/40 justify-end'
              : 'border-white/20 bg-black/50 justify-start'
          }`}
        >
          <span
            className={`h-4 w-4 rounded-full shadow transition-all duration-200 ease-out ${
              isOn ? 'bg-sky-200' : 'bg-slate-400'
            }`}
          />
        </div>
      </button>

      {/* Fine strength selector when active or compact quick pick */}
      <div className="flex items-center gap-1">
        {([1, 2, 3] as RetarderLevel[]).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onSetLevel(level === n ? 0 : n)}
            className={`h-5 flex-1 cursor-pointer rounded border font-mono-num text-[9px] font-bold transition-all duration-150 ${
              level === n
                ? 'border-sky-300 bg-sky-500/40 text-white'
                : 'border-white/10 bg-white/[0.04] text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            T{n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Realistic interactive & animated Air Brake Pedal (REM) + Accelerator Pedal (GAS) */
export function PedalCluster({
  gasPress,
  brakePress,
  airBrakeLocked,
  compact = false,
  brakeHandlers,
  gasHandlers,
}: {
  gasPress: number; // 0..1 live animation (keyboard + touch + gamepad)
  brakePress: number; // 0..1 live animation
  airBrakeLocked: boolean;
  compact?: boolean;
  brakeHandlers: TouchPedalHandlers;
  gasHandlers: TouchPedalHandlers;
}) {
  const bDepth = Math.min(1, Math.max(0, brakePress));
  const gDepth = Math.min(1, Math.max(0, gasPress));

  return (
    <div className="flex items-end gap-2">
      {/* REM KAKI / SERVICE BRAKE PEDAL */}
      <button
        type="button"
        {...brakeHandlers}
        aria-label="Pedal Rem"
        title="Pedal Rem (S / Panah Bawah) — Tahan untuk mengerem halus"
        className={`relative flex touch-none select-none cursor-pointer flex-col items-center justify-between overflow-hidden rounded-xl border-2 text-white shadow-2xl transition-all duration-100 ease-out ${
          compact ? 'h-24 w-[4.75rem] pb-2 pt-2' : 'h-28 w-[5.25rem] pb-2.5 pt-2.5'
        } ${
          bDepth > 0.1 || airBrakeLocked
            ? 'border-red-300 bg-gradient-to-b from-red-700 to-red-950'
            : 'border-red-500/70 bg-gradient-to-b from-[#2b1416]/95 to-[#160b0c]/95 hover:border-red-400'
        }`}
        style={{
          transform: `perspective(240px) rotateX(${bDepth * 14}deg) translateY(${bDepth * 3}px)`,
        }}
      >
        {/* Rubber tread ribs */}
        <div className="flex w-full flex-col items-center gap-1 px-3 opacity-80">
          <span className="h-1.5 w-full rounded-full bg-red-200/45" />
          <span className="h-1.5 w-full rounded-full bg-red-200/35" />
          <span className="h-1.5 w-full rounded-full bg-red-200/25" />
        </div>
        <div className="flex flex-col items-center leading-tight">
          <span className="text-[12px] font-extrabold tracking-wide">REM</span>
          <span className="text-[8.5px] font-semibold text-red-200/80">
            {bDepth > 0.1 ? `${Math.round(bDepth * 100)}%` : 'KAKI'}
          </span>
        </div>
      </button>

      {/* GAS / ACCELERATOR PEDAL */}
      <button
        type="button"
        {...gasHandlers}
        aria-label="Pedal Gas"
        title="Pedal Gas (W / Panah Atas) — Tahan untuk melaju"
        className={`relative flex touch-none select-none cursor-pointer flex-col items-center justify-between overflow-hidden rounded-xl border-2 text-white shadow-2xl transition-all duration-100 ease-out ${
          compact ? 'h-28 w-[4.75rem] pb-2 pt-2' : 'h-32 w-[5.25rem] pb-2.5 pt-2.5'
        } ${
          gDepth > 0.1
            ? 'border-emerald-300 bg-gradient-to-b from-emerald-700 to-emerald-950'
            : 'border-emerald-500/70 bg-gradient-to-b from-[#11271e]/95 to-[#0a1712]/95 hover:border-emerald-400'
        }`}
        style={{
          transform: `perspective(240px) rotateX(${gDepth * 14}deg) translateY(${gDepth * 3}px)`,
        }}
      >
        <div className="flex w-full flex-col items-center gap-1 px-3 opacity-80">
          <span className="h-1.5 w-full rounded-full bg-emerald-200/45" />
          <span className="h-1.5 w-full rounded-full bg-emerald-200/35" />
          <span className="h-1.5 w-full rounded-full bg-emerald-200/25" />
          <span className="h-1.5 w-full rounded-full bg-emerald-200/20" />
        </div>
        <div className="flex flex-col items-center leading-tight">
          <span className="text-[12px] font-extrabold tracking-wide">GAS</span>
          <span className="text-[8.5px] font-semibold text-emerald-200/80">
            {gDepth > 0.1 ? `${Math.round(gDepth * 100)}%` : 'MAJU'}
          </span>
        </div>
      </button>
    </div>
  );
}

const LIGHT_LABEL: Record<LightMode, string> = {
  off: 'OFF',
  parking: 'KOTA',
  low: 'DEKAT',
  high: 'JAUH',
};

const WIPER_LABEL: Record<WiperMode, string> = {
  off: 'OFF',
  int: 'INT',
  low: 'LOW',
  high: 'HIGH',
};

/** Always-accessible dashboard switchboard (lights, dim flash, cabin light, wiper stalk, signals, doors, starter, camera) — works identically in ALL camera views! */
export function DashboardSwitchboard({
  hud,
  hornLabel,
  onToggleStarter,
  onToggleDoors,
  onSetBlinker,
  onCycleLightMode,
  onSetHighBeamFlash,
  onToggleCabinLight,
  onCycleWiperMode,
  onToggleTv,
  onToggleMusic,
  onSetHorn,
  onCycleCamera,
  onToggleSteerMode,
  onResetRoad,
  compact = false,
  orientation = 'horizontal',
}: {
  hud: HudSnapshot;
  hornLabel: string;
  onToggleStarter: () => void;
  onToggleDoors: () => void;
  onSetBlinker: (state: BlinkerState) => void;
  onCycleLightMode: () => void;
  onSetHighBeamFlash: (active: boolean) => void;
  onToggleCabinLight: () => void;
  onCycleWiperMode: () => void;
  onToggleTv?: () => void;
  onToggleMusic?: () => void;
  onSetHorn: (active: boolean) => void;
  onCycleCamera: () => void;
  onToggleSteerMode: () => void;
  onResetRoad: () => void;
  compact?: boolean;
  orientation?: 'horizontal' | 'vertical' | 'compact-grid';
}) {
  const lightActive = hud.lightMode !== 'off' || hud.highBeamFlash;
  const isHigh = hud.lightMode === 'high' || hud.highBeamFlash;
  const isVert = orientation === 'vertical';
  const isGrid = orientation === 'compact-grid';

  const containerCls = isVert
    ? `grid grid-cols-2 gap-1 rounded-xl border border-white/15 bg-[#0b1118]/94 shadow-2xl ${
        compact ? 'p-1' : 'p-1.5'
      }`
    : isGrid
    ? 'grid grid-cols-4 gap-1 rounded-xl border border-white/15 bg-[#0b1118]/95 p-1.5 shadow-2xl sm:grid-cols-6'
    : `hud-scroll flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/15 bg-[#0b1118]/94 shadow-2xl ${
        compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
      }`;

  const btnBase = isVert
    ? 'flex w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-[9px] font-bold transition-colors'
    : isGrid
    ? 'flex min-w-[46px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1 text-[8.5px] font-bold leading-none transition-colors'
    : 'flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-bold transition-colors';

  return (
    <div className={containerCls}>
      {/* Starter */}
      <button
        type="button"
        onClick={onToggleStarter}
        title="Starter / Matikan Mesin (K)"
        className={`${btnBase} ${
          hud.engineOn
            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
            : hud.engineStarting
            ? 'border-amber-400 bg-amber-500/25 text-amber-200'
            : 'border-red-400/70 bg-red-500/20 text-red-200'
        }`}
      >
        <Power size={isVert ? 14 : isGrid ? 12 : 13} />
        <span className="whitespace-nowrap">{hud.engineOn ? 'ON' : hud.engineStarting ? '...' : 'STR'}</span>
      </button>

      {/* Pintu */}
      <button
        type="button"
        onClick={onToggleDoors}
        title="Buka / Tutup Pintu (Spasi)"
        className={`${btnBase} ${
          hud.doorsOpen
            ? 'border-amber-400 bg-amber-500/25 text-amber-200'
            : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
        }`}
      >
        {hud.doorsOpen ? <DoorOpen size={isVert ? 14 : isGrid ? 12 : 13} /> : <DoorClosed size={isVert ? 14 : isGrid ? 12 : 13} />}
        <span className={isVert || isGrid ? 'whitespace-nowrap' : 'hidden whitespace-nowrap sm:inline'}>Pintu</span>
      </button>

      {/* Tuas Lampu Utama (OFF / KOTA / DEKAT / JAUH) */}
      <button
        type="button"
        onClick={onCycleLightMode}
        title="Saklar Lampu: OFF → Kota → Dekat → Jauh (L)"
        className={`${btnBase} ${
          isHigh
            ? 'border-sky-300 bg-sky-500/35 text-white'
            : lightActive
            ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
        }`}
      >
        <Lightbulb size={isVert ? 14 : 13} />
        <span className="whitespace-nowrap font-mono-num">{LIGHT_LABEL[hud.lightMode]}</span>
      </button>

      {/* Dim-Dim / Lampu Tembak */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onSetHighBeamFlash(true);
        }}
        onPointerUp={() => onSetHighBeamFlash(false)}
        onPointerCancel={() => onSetHighBeamFlash(false)}
        onPointerLeave={() => onSetHighBeamFlash(false)}
        onContextMenu={(e) => e.preventDefault()}
        title="Tahan untuk Lampu Tembak / Dim (J)"
        className={`${btnBase} touch-none select-none ${
          hud.highBeamFlash
            ? 'border-white bg-sky-400/50 text-white'
            : 'border-white/10 bg-white/[0.04] text-sky-200 hover:bg-white/10'
        }`}
      >
        <Zap size={isVert ? 14 : 12} />
        <span className="whitespace-nowrap">DIM</span>
      </button>

      {/* Lampu Kabin */}
      <button
        type="button"
        onClick={onToggleCabinLight}
        title="Lampu Kabin Dalam (I)"
        className={`${btnBase} ${
          hud.cabinLight
            ? 'border-amber-300 bg-amber-400/25 text-amber-100'
            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
        }`}
      >
        <Sun size={isVert ? 14 : isGrid ? 12 : 12} />
        <span className={isVert || isGrid ? 'whitespace-nowrap' : 'hidden whitespace-nowrap md:inline'}>Kabin</span>
      </button>

      {/* Tuas Wiper 4-Posisi (OFF / INT / LOW / HIGH) */}
      <button
        type="button"
        onClick={onCycleWiperMode}
        title="Tuas Wiper: OFF → INT → LOW → HIGH (V)"
        className={`${btnBase} ${
          hud.wiperMode !== 'off'
            ? 'border-sky-400 bg-sky-500/25 text-sky-200'
            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
        }`}
      >
        <CloudRain size={isVert ? 14 : 13} />
        <span className="whitespace-nowrap font-mono-num">{WIPER_LABEL[hud.wiperMode]}</span>
      </button>

      {/* TV Kabin ON/OFF (with audio!) */}
      {onToggleTv && (
        <button
          type="button"
          onClick={onToggleTv}
          title="Nyalakan / Matikan TV & Audio Kabin (Y)"
          className={`${btnBase} ${
            hud.tvOn
              ? 'border-cyan-300 bg-cyan-500/25 text-cyan-100'
              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
          }`}
        >
          <Tv size={isVert ? 14 : isGrid ? 12 : 12} />
          <span className="whitespace-nowrap">{hud.tvOn ? 'TV ON' : 'TV'}</span>
        </button>
      )}

      {/* Musik / Radio Kabin ON/OFF */}
      {onToggleMusic && (
        <button
          type="button"
          onClick={onToggleMusic}
          title="Nyalakan / Matikan Musik Radio Kabin"
          className={`${btnBase} ${
            hud.musicOn
              ? 'border-violet-300 bg-violet-500/25 text-violet-100'
              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
          }`}
        >
          <Music size={isVert ? 14 : isGrid ? 12 : 12} />
          <span className="whitespace-nowrap">{hud.musicOn ? 'MUS ON' : 'Musik'}</span>
        </button>
      )}

      {/* Sein Kiri / Hazard / Sein Kanan */}
      <div
        className={
          isVert || isGrid
            ? 'col-span-2 flex items-center justify-between gap-0.5 rounded-lg border border-white/10 bg-black/30 p-0.5'
            : 'flex shrink-0 items-center gap-0.5 border-x border-white/10 px-1'
        }
      >
        <button
          type="button"
          onClick={() => onSetBlinker('left')}
          title="Sein Kiri (Z)"
          className={`flex flex-1 cursor-pointer items-center justify-center rounded-md p-1.5 ${
            hud.blinker === 'left'
              ? 'bg-amber-500/30 text-amber-300'
              : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <ArrowLeft size={13} />
        </button>
        <button
          type="button"
          onClick={() => onSetBlinker('hazard')}
          title="Lampu Hazard (B)"
          className={`flex flex-1 cursor-pointer items-center justify-center rounded-md p-1.5 ${
            hud.blinker === 'hazard'
              ? 'bg-amber-500/30 text-amber-300'
              : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <TriangleAlert size={13} />
        </button>
        <button
          type="button"
          onClick={() => onSetBlinker('right')}
          title="Sein Kanan (X)"
          className={`flex flex-1 cursor-pointer items-center justify-center rounded-md p-1.5 ${
            hud.blinker === 'right'
              ? 'bg-amber-500/30 text-amber-300'
              : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <ArrowRight size={13} />
        </button>
      </div>

      {/* Klakson / Telolet */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          onSetHorn(true);
        }}
        onPointerUp={() => onSetHorn(false)}
        onPointerCancel={() => onSetHorn(false)}
        onPointerLeave={() => onSetHorn(false)}
        onContextMenu={(e) => e.preventDefault()}
        title={`${hornLabel} (H)`}
        className={`${btnBase} touch-none select-none ${
          hud.hornActive
            ? 'border-amber-300 bg-amber-500/35 text-white'
            : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
        }`}
      >
        <span className={isVert ? 'text-[10px]' : ''}>{hornLabel === 'Telolet' ? 'TLT' : 'KLK'}</span>
      </button>

      {/* Mode Setir / Panah */}
      <button
        type="button"
        onClick={onToggleSteerMode}
        title="Ganti Setir Putar / Tombol Panah"
        className={`${btnBase} ${
          hud.steerMode === 'wheel'
            ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
        }`}
      >
        <Disc size={isVert ? 14 : isGrid ? 12 : 13} />
        <span className={isVert || isGrid ? 'whitespace-nowrap' : 'hidden whitespace-nowrap lg:inline'}>
          {hud.steerMode === 'wheel' ? 'Setir' : 'Panah'}
        </span>
      </button>

      {/* Ganti Kamera */}
      <button
        type="button"
        onClick={onCycleCamera}
        title="Ganti Kamera (C)"
        className={`${btnBase} border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10`}
      >
        <Camera size={isVert ? 14 : isGrid ? 12 : 13} />
        <span className={isVert || isGrid ? 'max-w-[52px] truncate' : 'hidden whitespace-nowrap lg:inline'}>
          {isVert || isGrid ? hud.cameraLabel.split(' ')[0] : hud.cameraLabel}
        </span>
      </button>

      {/* Reset Jalur */}
      <button
        type="button"
        onClick={onResetRoad}
        title="Kembalikan ke Jalur (F)"
        className={`${btnBase} border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10`}
      >
        <RotateCcw size={isVert ? 14 : isGrid ? 12 : 13} />
        {(isVert || isGrid) && <span className="whitespace-nowrap">Reset</span>}
      </button>
    </div>
  );
}
