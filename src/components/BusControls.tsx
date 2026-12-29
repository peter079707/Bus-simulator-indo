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
  Power,
  RotateCcw,
  Sun,
  TriangleAlert,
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

/** Realistic vertical pneumatic parking / air-brake lever (Tuas Rem Angin) */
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
      title="Tuas Rem Angin / Parkir (U) — Tarik untuk mengunci, tekan untuk melepas"
      className={`group flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border transition-colors ${
        compact ? 'px-2 py-1.5' : 'px-2.5 py-2'
      } ${
        engaged
          ? 'border-red-400/80 bg-red-950/92 text-red-100 shadow-lg shadow-red-900/40'
          : lowAir
          ? 'border-amber-400/80 bg-amber-950/88 text-amber-100'
          : 'border-white/15 bg-[#0b1118]/92 text-slate-200 hover:border-sky-400/50'
      }`}
    >
      {/* Physical vertical lever slot & sliding red pneumatic knob */}
      <div className="relative flex h-12 w-6 shrink-0 flex-col items-center justify-between rounded-md border border-white/15 bg-black/70 py-1">
        <div className="h-8 w-1 rounded-full bg-white/15" />
        <div
          className={`absolute left-1/2 h-4 w-5 -translate-x-1/2 rounded border transition-transform duration-150 ${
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
            {compact ? 'Angin' : 'Tuas Rem'}
          </span>
        </div>
        <span className={`text-[10px] font-semibold ${engaged ? 'text-red-300' : 'text-emerald-300'}`}>
          {engaged ? 'DITARIK' : 'LEPAS'}
        </span>
        <div className="mt-1 flex items-center gap-1.5">
          <div className="h-1.5 w-11 overflow-hidden rounded-full bg-black/60">
            <div
              className={`h-full transition-all duration-150 ${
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

/** Realistic 4-notch exhaust / retarder brake lever (0 / 1 / 2 / 3) */
export function RetarderLever({
  level,
  onSetLevel,
  compact = false,
}: {
  level: RetarderLevel;
  onSetLevel: (lvl: RetarderLevel) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex shrink-0 flex-col gap-1 rounded-xl border border-white/15 bg-[#0b1118]/92 ${
        compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
      }`}
      title="Tuas Retarder / Rem Mesin (R) — Tahan laju bus di turunan tanpa menguras angin"
    >
      <div className="flex items-center justify-between gap-2 text-[9px] font-bold text-slate-300">
        <span className="flex items-center gap-1">
          <Wind size={11} className={level > 0 ? 'text-amber-400' : 'text-slate-400'} />
          RET
        </span>
        <span className={`font-mono-num ${level > 0 ? 'text-amber-300' : 'text-slate-500'}`}>
          {level === 0 ? 'OFF' : `T${level}`}
        </span>
      </div>
      <div className="flex items-center gap-0.5">
        {([0, 1, 2, 3] as RetarderLevel[]).map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onSetLevel(n)}
            className={`h-6 w-6 cursor-pointer rounded border font-mono-num text-[10px] font-bold transition-colors ${
              level === n
                ? n === 0
                  ? 'border-white/30 bg-white/15 text-white'
                  : 'border-amber-400 bg-amber-500/35 text-amber-100'
                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {n}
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
      {/* REM ANGIN / SERVICE BRAKE PEDAL */}
      <button
        type="button"
        {...brakeHandlers}
        aria-label="Pedal Rem Angin"
        title="Pedal Rem Angin (S / Panah Bawah) — Tahan untuk mengerem halus"
        className={`relative flex touch-none select-none cursor-pointer flex-col items-center justify-between overflow-hidden rounded-xl border-2 text-white shadow-2xl transition-colors ${
          compact ? 'h-20 w-[4.25rem] pb-2 pt-2' : 'h-24 w-[4.75rem] pb-2.5 pt-2.5'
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
          <span className="text-[11px] font-extrabold tracking-wide">REM</span>
          <span className="text-[8px] font-semibold text-red-200/80">
            {bDepth > 0.1 ? `${Math.round(bDepth * 100)}%` : 'ANGIN'}
          </span>
        </div>
      </button>

      {/* GAS / ACCELERATOR PEDAL */}
      <button
        type="button"
        {...gasHandlers}
        aria-label="Pedal Gas"
        title="Pedal Gas (W / Panah Atas) — Tahan untuk melaju"
        className={`relative flex touch-none select-none cursor-pointer flex-col items-center justify-between overflow-hidden rounded-xl border-2 text-white shadow-2xl transition-colors ${
          compact ? 'h-24 w-[4.25rem] pb-2 pt-2' : 'h-28 w-[4.75rem] pb-2.5 pt-2.5'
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
          <span className="text-[11px] font-extrabold tracking-wide">GAS</span>
          <span className="text-[8px] font-semibold text-emerald-200/80">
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
