import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Disc,
  DoorClosed,
  DoorOpen,
  Fan,
  Fuel,
  Lightbulb,
  Map,
  MapPin,
  Navigation,
  Pause,
  Power,
  RotateCcw,
  Smartphone,
  Sun,
  TriangleAlert,
  Tv,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Warehouse,
  Wind,
  Wrench,
} from 'lucide-react';
import {
  formatRp,
  type BlinkerState,
  type HudSnapshot,
  type LocationKind,
  type NavAction,
  type TimePreset,
  type TrafficDensityMode,
  type WeatherType,
} from '../game/types';
import { Speedometer } from './Speedometer';

interface HUDProps {
  hud: HudSnapshot;
  muted: boolean;
  onMiniMapRef: (el: HTMLCanvasElement | null) => void;
  onToggleDoors: () => void;
  onToggleRetarder: () => void;
  onCycleCamera: () => void;
  onSetBlinker: (state: BlinkerState) => void;
  onToggleHeadlights: () => void;
  onToggleWipers: () => void;
  onSetHorn: (active: boolean) => void;
  onToggleManualGear: () => void;
  onShiftGear: (delta: -1 | 1) => void;
  onSetGear: (gear: number) => void;
  onSetAutoDrive: (mode: 'R' | 'N' | 'D') => void;
  onToggleAirBrake: () => void;
  onToggleNavVoice: () => void;
  onCycleTime: () => void;
  onCycleWeather: () => void;
  onCycleTraffic: () => void;
  onToggleMute: () => void;
  onOpenMap: () => void;
  onOpenGarage: () => void;
  onOpenPause: () => void;
  onResetRoad: () => void;
  onToggleStarter: () => void;
  onRefuel: () => void;
  onRepair: () => void;
  onRest: (isRm: boolean) => void;
  onWheelSteer: (val: number) => void;
  onToggleSteerMode: () => void;
  onTouchControl: (c: 'left' | 'right' | 'gas' | 'brake', active: boolean) => void;
}

function formatClock(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

const POI_META: Record<LocationKind, { label: string; colorClass: string; bgClass: string }> = {
  pool: { label: 'Pool Depo', colorClass: 'text-sky-300', bgClass: 'bg-sky-500/20 text-sky-300' },
  stop: { label: 'Halte', colorClass: 'text-amber-300', bgClass: 'bg-amber-500/20 text-amber-400' },
  rm: { label: 'Rumah Makan', colorClass: 'text-orange-300', bgClass: 'bg-orange-500/20 text-orange-300' },
  spbu: { label: 'SPBU & Bengkel', colorClass: 'text-emerald-300', bgClass: 'bg-emerald-500/20 text-emerald-300' },
};

const STEER_MAX_DEG = 115;

function NavArrowIcon({ action }: { action: NavAction }) {
  if (action === 'arrive') {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0 text-amber-300" fill="none">
        <path
          d="M18 4C11.9 4 7 8.9 7 15c0 8 11 17 11 17s11-9 11-17c0-6.1-4.9-11-11-11z"
          fill="currentColor"
        />
        <circle cx="18" cy="15" r="4.5" fill="#0d6b47" />
      </svg>
    );
  }
  if (action === 'straight') {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 shrink-0 text-white" fill="none">
        <path d="M18 30V9" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M10 16L18 7L26 16" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  const mirror = action === 'right' || action === 'slight-right' || action === 'sharp-right';
  const isSlight = action === 'slight-left' || action === 'slight-right';
  const isSharp = action === 'sharp-left' || action === 'sharp-right';
  return (
    <svg
      viewBox="0 0 36 36"
      className="h-8 w-8 shrink-0 text-white"
      style={mirror ? { transform: 'scaleX(-1)' } : undefined}
      fill="none"
    >
      {isSlight ? (
        <>
          <path d="M22 30V21C22 18 20.5 16 17.5 13L12 8" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          <path d="M19 8H11V16" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : isSharp ? (
        <>
          <path d="M23 30V14C23 10.5 20.5 8 17 8C13.5 8 11 10.5 11 14V21" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          <path d="M6 17L11 23L16 17" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <path d="M24 30V18C24 14.7 21.3 12 18 12H8" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M14 6L7 12L14 18" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}

export function HUD({
  hud,
  muted,
  onMiniMapRef,
  onToggleDoors,
  onToggleRetarder,
  onCycleCamera,
  onSetBlinker,
  onToggleHeadlights,
  onToggleWipers,
  onSetHorn,
  onToggleManualGear,
  onShiftGear,
  onSetGear,
  onSetAutoDrive,
  onToggleAirBrake,
  onToggleNavVoice,
  onCycleTime,
  onCycleWeather,
  onCycleTraffic,
  onToggleMute,
  onOpenMap,
  onOpenGarage,
  onOpenPause,
  onResetRoad,
  onToggleStarter,
  onRefuel,
  onRepair,
  onRest,
  onWheelSteer,
  onToggleSteerMode,
  onTouchControl,
}: HUDProps) {
  const mapRef = useRef<HTMLCanvasElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelDragRef = useRef<{ active: boolean; pointerId: number | null; lastAngle: number; deg: number }>({
    active: false,
    pointerId: null,
    lastAngle: 0,
    deg: 0,
  });
  const activePointersRef = useRef<Record<'left' | 'right' | 'gas' | 'brake', Set<number>>>({
    left: new Set<number>(),
    right: new Set<number>(),
    gas: new Set<number>(),
    brake: new Set<number>(),
  });

  const [isCoarse, setIsCoarse] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse)').matches ||
        navigator.maxTouchPoints > 0 ||
        window.innerWidth < 960
      : false,
  );
  const [isShortScreen, setIsShortScreen] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight < 520 : false,
  );
  const [touchOverride, setTouchOverride] = useState<'auto' | 'on' | 'off'>('auto');
  const [dockOpen, setDockOpen] = useState(() =>
    typeof window !== 'undefined'
      ? !(
          window.matchMedia('(pointer: coarse)').matches ||
          navigator.maxTouchPoints > 0 ||
          window.innerWidth < 960 ||
          window.innerHeight < 520
        )
      : true,
  );
  const [wheelDeg, setWheelDeg] = useState(0);
  const [draggingWheel, setDraggingWheel] = useState(false);

  useEffect(() => {
    onMiniMapRef(mapRef.current);
    return () => onMiniMapRef(null);
  }, [onMiniMapRef]);

  useEffect(() => {
    const check = () => {
      const coarse =
        window.matchMedia('(pointer: coarse)').matches ||
        navigator.maxTouchPoints > 0 ||
        window.innerWidth < 960;
      setIsCoarse(coarse);
      setIsShortScreen(window.innerHeight < 520);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  const onTouchControlRef = useRef(onTouchControl);
  const onWheelSteerRef = useRef(onWheelSteer);
  onTouchControlRef.current = onTouchControl;
  onWheelSteerRef.current = onWheelSteer;

  // Ensure pedals/wheel never stay stuck after app switch, notification shade, or unmount on Android
  useEffect(() => {
    const releaseAllTouch = () => {
      (['left', 'right', 'gas', 'brake'] as const).forEach((key) => {
        if (activePointersRef.current[key].size > 0) {
          activePointersRef.current[key].clear();
          onTouchControlRef.current(key, false);
        }
      });
      wheelDragRef.current = { active: false, pointerId: null, lastAngle: 0, deg: 0 };
      setWheelDeg(0);
      setDraggingWheel(false);
      onWheelSteerRef.current(0);
    };
    const onVisibility = () => {
      if (document.hidden) releaseAllTouch();
    };
    window.addEventListener('blur', releaseAllTouch);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', releaseAllTouch);
      document.removeEventListener('visibilitychange', onVisibility);
      releaseAllTouch();
    };
  }, []);

  // Reset wheel angle cleanly when switching away from wheel mode
  useEffect(() => {
    if (hud.steerMode !== 'wheel') {
      wheelDragRef.current = { active: false, pointerId: null, lastAngle: 0, deg: 0 };
      setWheelDeg(0);
      setDraggingWheel(false);
      onWheelSteer(0);
    }
  }, [hud.steerMode, onWheelSteer]);

  const makeTouchHandlers = (control: 'left' | 'right' | 'gas' | 'brake') => {
    const release = (e: React.PointerEvent<HTMLElement>) => {
      const set = activePointersRef.current[control];
      if (!set.has(e.pointerId)) return;
      set.delete(e.pointerId);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore already released capture
      }
      if (set.size === 0) onTouchControl(control, false);
    };
    return {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore unsupported capture edge case
        }
        const set = activePointersRef.current[control];
        const wasEmpty = set.size === 0;
        set.add(e.pointerId);
        if (wasEmpty) onTouchControl(control, true);
      },
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
      onContextMenu: (e: React.MouseEvent<HTMLElement>) => e.preventDefault(),
    };
  };

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (wheelDragRef.current.active && wheelDragRef.current.pointerId !== e.pointerId) return;
    const el = wheelRef.current;
    if (!el) return;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported capture edge case
    }
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);
    wheelDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastAngle: angle,
      deg: wheelDragRef.current.deg,
    };
    setDraggingWheel(true);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      !wheelDragRef.current.active ||
      wheelDragRef.current.pointerId !== e.pointerId ||
      !wheelRef.current
    ) {
      return;
    }
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    // Guard against wild atan2 jumps when finger/cursor passes right through the wheel center
    if (Math.hypot(dx, dy) < 14) return;
    const angle = Math.atan2(dy, dx);
    let delta = angle - wheelDragRef.current.lastAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    wheelDragRef.current.lastAngle = angle;

    const nextDeg = Math.max(-STEER_MAX_DEG, Math.min(STEER_MAX_DEG, wheelDragRef.current.deg + (delta * 180) / Math.PI));
    wheelDragRef.current.deg = nextDeg;
    setWheelDeg(nextDeg);
    // In engine.ts: +1 = left (CCW / negative deg), -1 = right (CW / positive deg)
    onWheelSteer(-nextDeg / STEER_MAX_DEG);
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelDragRef.current.pointerId !== e.pointerId) return;
    try {
      if (wheelRef.current && wheelRef.current.hasPointerCapture(e.pointerId)) {
        wheelRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore already released pointer
    }
    wheelDragRef.current = { active: false, pointerId: null, lastAngle: 0, deg: 0 };
    setWheelDeg(0);
    setDraggingWheel(false);
    onWheelSteer(0);
  };

  // Visual wheel rotation: show player drag immediately, otherwise reflect actual steering angle
  const displayedWheelDeg = draggingWheel ? wheelDeg : (-hud.steerAngle * 180) / Math.PI * 2.2;

  const bearingDeg = (-hud.poiBearingRad * 180) / Math.PI;
  const repairBearingDeg = (-hud.nearestRepairBearingRad * 180) / Math.PI;
  const isLate = hud.timeRemaining <= 0;
  const poiMeta = POI_META[hud.poiKind] ?? POI_META.stop;

  const weatherLabel: Record<WeatherType, string> = {
    clear: 'Cerah',
    overcast: 'Mendung',
    fog: 'Kabut',
    rain: 'Hujan',
    storm: 'Badai',
  };
  const trafficLabel: Record<TrafficDensityMode, string> = {
    sepi: 'Sepi',
    normal: 'Normal',
    padat: 'Padat',
  };
  const WeatherIcon =
    hud.weather === 'storm'
      ? CloudLightning
      : hud.weather === 'rain'
      ? CloudRain
      : hud.weather === 'fog'
      ? CloudFog
      : hud.weather === 'overcast'
      ? Cloud
      : Sun;
  const weatherIconColor =
    hud.weather === 'storm'
      ? 'text-indigo-300'
      : hud.weather === 'rain'
      ? 'text-sky-300'
      : hud.weather === 'fog'
      ? 'text-amber-200'
      : hud.weather === 'overcast'
      ? 'text-slate-300'
      : 'text-amber-400';
  const trafficColor =
    hud.trafficMode === 'padat'
      ? 'text-orange-400'
      : hud.trafficMode === 'sepi'
      ? 'text-emerald-400'
      : 'text-sky-300';
  const timeLabel: Record<TimePreset, string> = {
    auto: 'Auto',
    morning: 'Pagi',
    noon: 'Siang',
    sunset: 'Senja',
    night: 'Malam',
  };

  const showTouchCluster =
    touchOverride === 'on' ? true : touchOverride === 'off' ? false : isCoarse || hud.steerMode === 'wheel';
  const showPedals = showTouchCluster;
  const hornLabel = hud.hornMode === 'telolet' ? 'Telolet' : 'Klakson';
  const toggleTouchControls = () => {
    setTouchOverride((cur) => {
      if (cur === 'auto') return showTouchCluster ? 'off' : 'on';
      return cur === 'on' ? 'off' : 'on';
    });
  };

  return (
    <div className="hud-safe-inset pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* TOP ROW: Route Info (left) + Contextual Alerts & Service Panels (center) + Mini-Map & Utilities (right) */}
      <div className="flex items-start justify-between gap-2">
        {/* Route & Economy strip */}
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={onOpenMap}
            title="Ketuk untuk buka Peta GPS Riau"
            className="pointer-events-auto flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/15 bg-[#0b1118]/92 px-2.5 py-1.5 text-left shadow-xl transition-colors hover:border-amber-400/50 sm:gap-3 sm:px-3 sm:py-2"
          >
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${poiMeta.bgClass}`}>
              <Navigation
                size={18}
                style={{ transform: `rotate(${bearingDeg}deg)` }}
                className="transition-transform duration-100"
              />
            </div>

            <div className="flex flex-col leading-tight">
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-bold text-white sm:text-xl">{hud.poiName}</span>
                <span className="font-mono-num text-xs font-semibold text-amber-400">
                  {hud.poiDistance} m
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
                <span className={poiMeta.colorClass}>{poiMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span>{hud.regionName}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-mono-num font-semibold ${isLate ? 'text-red-400' : 'text-emerald-400'}`}>
                  {isLate ? 'Terlambat' : `${hud.timeRemaining} dtk`}
                </span>
              </div>
            </div>
          </button>

          {/* Compact secondary telemetry strip */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-white/10 bg-[#0b1118]/88 px-3 py-1.5 text-xs font-mono-num text-slate-200">
            <span className="flex items-center gap-1">
              <Users size={13} className="text-sky-300" />
              {hud.passengers}/{hud.capacity}
            </span>
            <span aria-hidden="true" className="text-white/20">|</span>
            <span className="font-bold text-amber-400">{formatRp(hud.money)}</span>
            <span aria-hidden="true" className="text-white/20">|</span>
            <span className={hud.safetyScore < 70 ? 'text-red-400' : 'text-emerald-400'}>
              Aman {hud.safetyScore}%
            </span>
            <span aria-hidden="true" className="hidden text-white/20 sm:inline">|</span>
            <span className="hidden text-[11px] text-amber-300/90 sm:inline">
              {hud.currentStreet}
            </span>
            <span aria-hidden="true" className="hidden text-white/20 md:inline">|</span>
            <span className="hidden text-[11px] text-slate-400 md:inline">
              {hud.routeSource === 'osrm-live' ? 'OSRM Live' : 'Rute Riau'} · {hud.missionMode === 'akap' ? 'AKAP' : 'Kota'}
            </span>
            {(hud.tvLevel > 0 || hud.acLevel > 0) && (
              <>
                <span aria-hidden="true" className="hidden text-white/20 md:inline">|</span>
                <span className="hidden items-center gap-1.5 text-[10px] text-slate-300 md:inline-flex">
                  {hud.tvLevel > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-sky-300">
                      <Tv size={11} /> TV{hud.tvLevel}
                    </span>
                  )}
                  {hud.acLevel > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-cyan-300">
                      <Fan size={11} /> AC{hud.acLevel}
                    </span>
                  )}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Google Maps Turn-by-Turn Navigation Banner + Contextual Alerts */}
        <div className="flex flex-col items-center gap-1.5">
          {/* Maps-style Turn-by-Turn Arrow + Voice Assistant */}
          <div
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3 py-1.5 shadow-2xl sm:gap-3 sm:px-3.5 sm:py-2 ${
              hud.navAction === 'arrive'
                ? 'border-amber-300/60 bg-[#0d5c40]'
                : 'border-emerald-300/45 bg-[#0d6b47]'
            }`}
          >
            <NavArrowIcon action={hud.navAction} />
            <div className="flex min-w-[92px] max-w-[185px] flex-col leading-tight sm:max-w-[230px]">
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono-num text-base font-extrabold text-white sm:text-lg">
                  {hud.navDistanceM} m
                </span>
                <span className="truncate text-xs font-bold text-emerald-50 sm:text-[13px]">
                  {hud.navInstruction}
                </span>
              </div>
              <span className="truncate text-[10px] font-medium text-emerald-100/90 sm:text-[11px]">
                {hud.navTargetStreet || hud.currentStreet}
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleNavVoice}
              title={
                hud.navVoiceEnabled
                  ? 'Matikan Asisten Suara Navigasi'
                  : 'Aktifkan Asisten Suara Navigasi'
              }
              className={`ml-0.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                hud.navVoiceEnabled
                  ? 'border-emerald-200/60 bg-white/20 text-white hover:bg-white/30'
                  : 'border-white/15 bg-black/25 text-emerald-200/60 hover:bg-black/40'
              }`}
              aria-label="Asisten Suara Navigasi"
            >
              {hud.navVoiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>

          {!hud.engineOn && (
            <button
              onClick={onToggleStarter}
              className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-xl border border-amber-400/70 bg-[#0b1118]/94 px-4 py-2 text-xs font-semibold text-amber-300 shadow-2xl transition-colors hover:bg-amber-500/20"
            >
              <Power size={15} className={hud.engineStarting ? 'text-emerald-400' : 'text-amber-400'} />
              <span>
                {hud.engineStarting
                  ? 'Menstarter mesin...'
                  : isCoarse
                  ? 'Mesin mati · Ketuk Starter'
                  : 'Mesin mati · Ketuk Starter atau tekan K'}
              </span>
            </button>
          )}

          {hud.damageAlert && (
            <div className="flex max-w-[90vw] items-center gap-2.5 rounded-lg border border-red-400/60 bg-red-950/92 px-3 py-1.5 text-xs text-red-100 shadow-xl">
              <TriangleAlert size={15} className="shrink-0 text-red-400" />
              <div className="flex flex-col leading-tight">
                <span className="font-semibold">{hud.damageSummary}</span>
                <span className="flex items-center gap-1 text-[10px] text-red-200/90">
                  Menuju {hud.nearestRepairName} ({hud.nearestRepairDist} m)
                </span>
              </div>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-red-500/25 text-red-200">
                <Navigation
                  size={14}
                  style={{ transform: `rotate(${repairBearingDeg}deg)` }}
                  className="transition-transform duration-100"
                />
              </div>
            </div>
          )}

          {hud.redLightAhead && (
            <div className="rounded-lg border border-red-400/50 bg-red-950/92 px-3.5 py-1.5 text-xs font-semibold text-red-200">
              Lampu merah di depan — berhenti!
            </div>
          )}

          {hud.atStop && !hud.doorsOpen && (
            <button
              type="button"
              onClick={onToggleDoors}
              className="pointer-events-auto flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/70 bg-[#0b1118]/94 px-3.5 py-2 text-xs font-semibold text-amber-300 shadow-xl hover:bg-amber-500/20"
            >
              <DoorOpen size={15} />
              <span>
                {isCoarse
                  ? `Di ${hud.poiName} · Ketuk Buka Pintu`
                  : `Di ${hud.poiName} · Ketuk / Spasi Buka Pintu`}
              </span>
            </button>
          )}

          {hud.atStop && hud.doorsOpen && hud.boardingProgress < 1 && (
            <div className="flex min-w-[210px] flex-col gap-1 rounded-lg border border-emerald-400/40 bg-[#0b1118]/92 px-3.5 py-2 text-xs text-emerald-300">
              <div className="flex justify-between font-medium">
                <span>Penumpang naik/turun</span>
                <span className="font-mono-num">{Math.round(hud.boardingProgress * 100)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${hud.boardingProgress * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* SPBU Service Panel: Refuel, Sleep/Rest, Repair */}
          {hud.atSpbu && (
            <div className="pointer-events-auto flex flex-col gap-1.5 rounded-xl border border-emerald-400/50 bg-[#0b1118]/94 p-2.5 shadow-2xl">
              <div className="flex items-center justify-between gap-3 text-[11px] font-semibold text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <MapPin size={13} />
                  {hud.spbuName || 'SPBU & Bengkel'}
                </span>
                {hud.refueling && <span className="text-[10px] text-amber-300">Mengisi...</span>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={onRefuel}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-600/25 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-600/40"
                >
                  <Fuel size={14} />
                  <span>{hud.fuelType === 'electric' ? 'Cas Baterai' : 'Isi BBM'}</span>
                </button>
                <button
                  onClick={() => onRest(false)}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-600/25 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-600/40"
                >
                  <BedDouble size={14} />
                  <span>Istirahat Tidur</span>
                </button>
                <button
                  onClick={onRepair}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-600/25 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-600/40"
                >
                  <Wrench size={14} />
                  <span>Perbaikan Bengkel</span>
                </button>
              </div>
            </div>
          )}

          {/* Rumah Makan Service Panel */}
          {hud.atRm && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-orange-400/50 bg-[#0b1118]/94 px-3 py-2 shadow-2xl">
              <UtensilsCrossed size={15} className="text-orange-300" />
              <span className="text-xs font-semibold text-orange-200">{hud.poiName}</span>
              <button
                onClick={() => onRest(true)}
                className="cursor-pointer rounded-lg border border-orange-400/40 bg-orange-500/25 px-2.5 py-1 text-xs font-semibold text-orange-100 hover:bg-orange-500/40"
              >
                Istirahat Makan
              </button>
            </div>
          )}

          {/* Pool Depo Quick Garage Button */}
          {hud.atPool && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-sky-400/50 bg-[#0b1118]/94 px-3 py-2 shadow-2xl">
              <Warehouse size={15} className="text-sky-300" />
              <span className="text-xs font-semibold text-sky-200">{hud.poiName}</span>
              <button
                onClick={onOpenGarage}
                className="cursor-pointer rounded-lg border border-sky-400/40 bg-sky-500/25 px-2.5 py-1 text-xs font-semibold text-sky-100 hover:bg-sky-500/40"
              >
                Buka Garasi & Modif
              </button>
            </div>
          )}

          {hud.toastAlpha > 0.02 && hud.toastText && (
            <div
              className={`hidden rounded-lg border px-3.5 py-1.5 text-xs font-semibold shadow-lg transition-opacity md:block ${
                hud.toastType === 'danger'
                  ? 'border-red-400/50 bg-red-950/92 text-red-200'
                  : hud.toastType === 'warning'
                  ? 'border-amber-400/50 bg-amber-950/92 text-amber-200'
                  : hud.toastType === 'success'
                  ? 'border-emerald-400/50 bg-emerald-950/92 text-emerald-200'
                  : 'border-white/20 bg-[#0b1118]/92 text-white'
              }`}
              style={{ opacity: Math.min(1, hud.toastAlpha * 1.4) }}
            >
              {hud.toastText}
            </div>
          )}
        </div>

        {/* Right: Quick Utilities + Live Radar Mini-Map + Legend */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/15 bg-[#0b1118]/92 p-1 shadow-xl">
            <button
              onClick={onCycleTime}
              title={`Waktu: ${timeLabel[hud.timePreset]}`}
              className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-mono-num text-slate-200 hover:bg-white/10"
            >
              <Sun size={13} className="text-amber-400" />
              <span className="hidden sm:inline">{formatClock(hud.clockHour)}</span>
            </button>
            <button
              onClick={onCycleWeather}
              title={`Cuaca: ${weatherLabel[hud.weather]} (klik untuk ganti)`}
              className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
            >
              <WeatherIcon size={13} className={weatherIconColor} />
              <span className="hidden sm:inline">{weatherLabel[hud.weather]}</span>
            </button>
            <button
              onClick={onCycleTraffic}
              title={`Lalu Lintas: ${trafficLabel[hud.trafficMode]} (${hud.activeTrafficCount} kendaraan · T)`}
              className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
            >
              <Car size={13} className={trafficColor} />
              <span className="hidden sm:inline">{trafficLabel[hud.trafficMode]}</span>
            </button>
            <button
              onClick={onOpenMap}
              title="Buka Peta GPS Riau (P)"
              className="flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-white/10"
            >
              <Map size={14} />
              <span className="hidden sm:inline">Peta</span>
            </button>
            <button
              onClick={onOpenGarage}
              title="Garasi & Modifikasi (G)"
              className="cursor-pointer rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
            >
              <Warehouse size={15} />
            </button>
            <button
              onClick={onToggleMute}
              title={muted ? 'Aktifkan Suara' : 'Matikan Suara'}
              className="cursor-pointer rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
            >
              {muted ? <VolumeX size={15} className="text-red-300" /> : <Volume2 size={15} />}
            </button>
            <button
              onClick={toggleTouchControls}
              title={showTouchCluster ? 'Sembunyikan Kontrol Layar Sentuh' : 'Tampilkan Kontrol Layar Sentuh (HP / Tablet)'}
              className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
                showTouchCluster
                  ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Smartphone size={15} />
            </button>
            <button
              onClick={onOpenPause}
              title="Jeda & Pengaturan"
              className="cursor-pointer rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
            >
              <Pause size={15} />
            </button>
          </div>

          {/* Clickable Radar Mini-Map Canvas + Legend */}
          {!isShortScreen && (
            <button
              type="button"
              onClick={onOpenMap}
              title="Ketuk untuk buka Peta GPS & pilih tujuan"
              className="pointer-events-auto hidden cursor-pointer overflow-hidden rounded-xl border border-white/15 bg-[#0b1118]/92 text-left shadow-2xl transition-colors hover:border-amber-400/60 sm:block"
            >
            <canvas ref={mapRef} width={156} height={156} className="block h-[142px] w-[142px]" />
            <div className="flex items-center justify-between border-t border-white/10 px-2 py-1 text-[9px] text-slate-300">
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                Pool
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                Halte
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                RM
              </span>
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                SPBU
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 px-2.5 py-1 text-[10px] font-mono-num text-slate-300">
              <span>{hud.elevationM}m</span>
              <span className="text-sky-300">Buka Peta</span>
            </div>
            </button>
          )}
        </div>
      </div>

      {/* BOTTOM ROW: Steering Touch / Wheel Controls + Speedometer + Collapsible Console Dock */}
      <div className="flex flex-col gap-2">
        {/* Mobile toast fallback */}
        {hud.toastAlpha > 0.02 && hud.toastText && (
          <div className="flex justify-center md:hidden">
            <div
              className={`rounded-lg border px-3 py-1 text-[11px] font-semibold shadow-lg ${
                hud.toastType === 'danger'
                  ? 'border-red-400/50 bg-red-950/92 text-red-200'
                  : hud.toastType === 'warning'
                  ? 'border-amber-400/50 bg-amber-950/92 text-amber-200'
                  : hud.toastType === 'success'
                  ? 'border-emerald-400/50 bg-emerald-950/92 text-emerald-200'
                  : 'border-white/20 bg-[#0b1118]/92 text-white'
              }`}
              style={{ opacity: Math.min(1, hud.toastAlpha * 1.4) }}
            >
              {hud.toastText}
            </div>
          </div>
        )}

        {/* Bottom layout switches seamlessly between Dual-Thumb Touch (HP/Tablet Android) and Desktop PC */}
        {showTouchCluster ? (
          <div className="pointer-events-none flex items-end justify-between gap-2">
            {/* LEFT THUMB ZONE: Quick Sein/Pintu/Klakson + Steering Wheel or Arrow Pads */}
            <div className="pointer-events-auto flex flex-col items-start gap-1.5">
              <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#0b1118]/90 p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => onSetBlinker('left')}
                  title="Sein Kiri"
                  className={`cursor-pointer rounded-lg p-2 ${
                    hud.blinker === 'left'
                      ? 'bg-amber-500/30 text-amber-300'
                      : 'text-slate-300 active:bg-white/15'
                  }`}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => onSetBlinker('hazard')}
                  title="Hazard"
                  className={`cursor-pointer rounded-lg p-2 ${
                    hud.blinker === 'hazard'
                      ? 'bg-amber-500/30 text-amber-300'
                      : 'text-slate-300 active:bg-white/15'
                  }`}
                >
                  <TriangleAlert size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => onSetBlinker('right')}
                  title="Sein Kanan"
                  className={`cursor-pointer rounded-lg p-2 ${
                    hud.blinker === 'right'
                      ? 'bg-amber-500/30 text-amber-300'
                      : 'text-slate-300 active:bg-white/15'
                  }`}
                >
                  <ArrowRight size={16} />
                </button>
                <div className="mx-0.5 h-5 w-px bg-white/15" />
                <button
                  type="button"
                  onClick={onToggleDoors}
                  title="Buka/Tutup Pintu"
                  className={`flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold ${
                    hud.doorsOpen
                      ? 'bg-amber-500/30 text-amber-200'
                      : 'text-slate-200 active:bg-white/15'
                  }`}
                >
                  {hud.doorsOpen ? <DoorOpen size={16} /> : <DoorClosed size={16} />}
                </button>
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
                  title={hornLabel}
                  className={`touch-none select-none cursor-pointer rounded-lg px-2 py-1.5 text-[10px] font-bold ${
                    hud.hornActive
                      ? 'bg-amber-500/35 text-amber-100'
                      : 'bg-white/[0.06] text-slate-200 active:bg-amber-500/25'
                  }`}
                >
                  {hornLabel === 'Telolet' ? 'TLT' : 'KLK'}
                </button>
              </div>

              {hud.steerMode === 'wheel' ? (
                <div
                  ref={wheelRef}
                  onPointerDown={handleWheelPointerDown}
                  onPointerMove={handleWheelPointerMove}
                  onPointerUp={handleWheelPointerUp}
                  onPointerCancel={handleWheelPointerUp}
                  onLostPointerCapture={handleWheelPointerUp}
                  onContextMenu={(e) => e.preventDefault()}
                  className="relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border-2 border-white/20 bg-[#0b1118]/90 shadow-2xl sm:h-36 sm:w-36"
                  title="Putar setir kiri / kanan"
                >
                  <svg
                    viewBox="0 0 120 120"
                    className="h-24 w-24 sm:h-32 sm:w-32"
                    style={{
                      transform: `rotate(${displayedWheelDeg}deg)`,
                      transition: draggingWheel ? 'none' : 'transform 140ms ease-out',
                    }}
                  >
                    <circle cx="60" cy="60" r="48" fill="none" stroke="#1e293b" strokeWidth="12" />
                    <circle cx="60" cy="60" r="48" fill="none" stroke="#64748b" strokeWidth="1.5" opacity="0.6" />
                    <rect x="56" y="6" width="8" height="12" rx="2" fill="#f59e0b" />
                    <path d="M16 58 L46 60 L16 64 Z" fill="#334155" />
                    <path d="M104 58 L74 60 L104 64 Z" fill="#334155" />
                    <path d="M54 74 L60 106 L66 74 Z" fill="#334155" />
                    <path d="M22 30 A48 48 0 0 1 36 18" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />
                    <path d="M84 18 A48 48 0 0 1 98 30" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" opacity="0.35" />
                    <circle cx="60" cy="60" r="18" fill="#0f172a" stroke="#475569" strokeWidth="2" />
                    <circle cx="60" cy="60" r="7" fill="#f59e0b" opacity="0.85" />
                  </svg>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    {...makeTouchHandlers('left')}
                    className="flex h-16 w-[4.5rem] touch-none select-none items-center justify-center rounded-2xl border-2 border-white/25 bg-[#0b1118]/90 text-white shadow-2xl active:scale-95 active:border-amber-400 active:bg-amber-500/35 sm:h-20 sm:w-24"
                    aria-label="Belok Kiri"
                  >
                    <ArrowLeft size={30} />
                  </button>
                  <button
                    type="button"
                    {...makeTouchHandlers('right')}
                    className="flex h-16 w-[4.5rem] touch-none select-none items-center justify-center rounded-2xl border-2 border-white/25 bg-[#0b1118]/90 text-white shadow-2xl active:scale-95 active:border-amber-400 active:bg-amber-500/35 sm:h-20 sm:w-24"
                    aria-label="Belok Kanan"
                  >
                    <ArrowRight size={30} />
                  </button>
                </div>
              )}
            </div>

            {/* CENTER ZONE: Compact live telemetry + collapsible Bus Console */}
            <div className="pointer-events-auto flex min-w-0 flex-1 flex-col items-center gap-1.5">
              {dockOpen && (
                <div className="hud-scroll flex max-w-full flex-wrap items-center justify-center gap-1.5 overflow-x-auto rounded-xl border border-white/15 bg-[#0b1118]/94 px-2 py-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={onToggleStarter}
                    className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                      hud.engineOn
                        ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                        : hud.engineStarting
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                        : 'border-red-400/60 bg-red-500/20 text-red-200'
                    }`}
                  >
                    <Power size={13} />
                    <span>{hud.engineOn ? 'ON' : hud.engineStarting ? '...' : 'Start'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleSteerMode}
                    className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                      hud.steerMode === 'wheel'
                        ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                        : 'border-white/10 bg-white/[0.04] text-slate-200'
                    }`}
                  >
                    <Disc size={13} />
                    <span>{hud.steerMode === 'wheel' ? 'Setir' : 'Panah'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onToggleWipers}
                    className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                      hud.wipers
                        ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                        : 'border-white/10 bg-white/[0.04] text-slate-200'
                    }`}
                  >
                    <CloudRain size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleHeadlights}
                    className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                      hud.headlights
                        ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                        : 'border-white/10 bg-white/[0.04] text-slate-200'
                    }`}
                  >
                    <Lightbulb size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleRetarder}
                    className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                      hud.retarder
                        ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                        : 'border-white/10 bg-white/[0.04] text-slate-200'
                    }`}
                  >
                    <Wind size={13} />
                    <span>RET</span>
                  </button>
                  <button
                    type="button"
                    onClick={onCycleCamera}
                    className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[11px] font-medium text-slate-200"
                  >
                    <Camera size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={onResetRoad}
                    title="Kembalikan ke Jalur"
                    className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#0b1118]/92 px-2.5 py-1.5 shadow-xl">
                  <span className="font-mono-num text-lg font-bold leading-none text-white sm:text-xl">
                    {hud.speedKmh}
                  </span>
                  <span className="text-[9px] text-slate-400">km/j</span>
                  <span className="font-display text-base font-bold leading-none text-amber-400">
                    {hud.gearLabel}
                  </span>
                  <span className="hidden font-mono-num text-[10px] text-sky-300 sm:inline">
                    {hud.airBar.toFixed(1)}b
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-300">{hud.fuelPct}%</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDockOpen((o) => !o)}
                  className="flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-[#0b1118]/92 px-2.5 py-2 text-[10px] font-semibold text-slate-200 hover:text-white"
                >
                  {dockOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                  <span className="hidden sm:inline">{dockOpen ? 'Tutup' : 'Kontrol'}</span>
                </button>
              </div>
            </div>

            {/* RIGHT THUMB ZONE: Compact Persneling + Rem Angin right above Vertical REM & GAS Pedals */}
            <div className="pointer-events-auto flex flex-col items-end gap-1.5">
              {/* Compact touch shifter + air brake strip */}
              <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#0b1118]/92 p-1.5 shadow-2xl">
                {!hud.manualGear ? (
                  <div className="flex items-center gap-1">
                    {(['R', 'N', 'D'] as const).map((m) => {
                      const active = hud.autoDriveMode === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onSetAutoDrive(m)}
                          className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border font-mono-num text-xs font-bold ${
                            active
                              ? m === 'R'
                                ? 'border-rose-400 bg-rose-500/35 text-rose-100'
                                : m === 'N'
                                ? 'border-amber-400 bg-amber-500/35 text-amber-100'
                                : 'border-emerald-400 bg-emerald-500/35 text-emerald-100'
                              : 'border-white/10 bg-white/[0.04] text-slate-300'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onShiftGear(-1)}
                      className="flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-sm font-bold text-slate-100"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetGear(hud.gearIndex === -1 ? 0 : -1)}
                      className={`flex h-9 min-w-[34px] cursor-pointer items-center justify-center rounded-lg border px-1.5 font-mono-num text-xs font-bold ${
                        hud.gearIndex === -1
                          ? 'border-rose-400 bg-rose-500/35 text-rose-100'
                          : hud.gearIndex === 0
                          ? 'border-amber-400 bg-amber-500/35 text-amber-100'
                          : 'border-emerald-400 bg-emerald-500/35 text-emerald-100'
                      }`}
                    >
                      {hud.gearLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => onShiftGear(1)}
                      className="flex h-9 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-sm font-bold text-slate-100"
                    >
                      +
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onToggleManualGear}
                  title="Ganti Matik / Manual"
                  className="flex h-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-2 font-mono-num text-[10px] font-bold text-slate-200"
                >
                  {hud.manualGear ? 'M' : 'A'}
                </button>

                <button
                  type="button"
                  onClick={onToggleAirBrake}
                  title="Rem Angin"
                  className={`flex h-9 cursor-pointer flex-col items-center justify-center rounded-lg border px-2 leading-none ${
                    hud.airBrake
                      ? 'border-red-400 bg-red-600/40 text-red-100'
                      : hud.airPressure < 35
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                      : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                  }`}
                >
                  <span className="text-[11px] font-black">P</span>
                  <span className="font-mono-num text-[8px]">{hud.airBar.toFixed(1)}b</span>
                </button>
              </div>

              {/* Vertical Ergonomic REM & GAS Pedals */}
              {showPedals && (
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    {...makeTouchHandlers('brake')}
                    className="flex h-20 w-[4.5rem] touch-none select-none flex-col items-center justify-end rounded-2xl border-2 border-red-400/70 bg-red-900/90 pb-2.5 text-xs font-extrabold tracking-wide text-white shadow-2xl active:scale-95 active:bg-red-600 sm:h-24 sm:w-24"
                  >
                    <span className="mb-1.5 h-1.5 w-8 rounded-full bg-red-200/60" />
                    <span>REM</span>
                  </button>
                  <button
                    type="button"
                    {...makeTouchHandlers('gas')}
                    className="flex h-24 w-[4.5rem] touch-none select-none flex-col items-center justify-end rounded-2xl border-2 border-emerald-400/70 bg-emerald-800/92 pb-2.5 text-xs font-extrabold tracking-wide text-white shadow-2xl active:scale-95 active:bg-emerald-600 sm:h-28 sm:w-24"
                  >
                    <span className="mb-1.5 h-1.5 w-8 rounded-full bg-emerald-200/60" />
                    <span className="mb-1 h-1.5 w-8 rounded-full bg-emerald-200/40" />
                    <span>GAS</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
        <div className="flex items-end justify-between gap-3">
          {/* Analog Speedometer Cluster (Desktop PC / Gamepad) */}
          <div className="pointer-events-auto hidden sm:block">
            <Speedometer hud={hud} />
          </div>

          {/* Mobile compact numeric readout fallback */}
          <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0b1118]/92 px-3 py-1.5 sm:hidden">
            <span className="font-mono-num text-xl font-bold text-white">{hud.speedKmh}</span>
            <span className="text-[10px] text-slate-400">km/j</span>
            <span className="font-display text-lg font-bold text-amber-400">{hud.gearLabel}</span>
            <span className="text-[10px] font-mono-num text-sky-300">{hud.airBar.toFixed(1)}b</span>
            <span className="text-[10px] font-mono-num text-slate-300">{hud.fuelPct}%</span>
          </div>

          {/* Unified Collapsible Console Dock (bottom-right) */}
          <div className="pointer-events-auto flex flex-col items-end gap-1.5">
            {/* Tactile Persneling Gigi & Rem Angin Panel */}
            <div className="hud-scroll flex max-w-[94vw] items-stretch gap-2 overflow-x-auto rounded-xl border border-white/15 bg-[#0b1118]/92 px-2.5 py-2 shadow-2xl">
              {/* Gear Shifter (Matik R/N/D or Manual R/N/1-6) */}
              <div className="flex shrink-0 flex-col justify-between gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      Persneling
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono-num text-[11px] font-bold leading-none ${
                        !hud.engineOn
                          ? 'bg-slate-700/60 text-slate-400'
                          : hud.gearIndex === -1
                          ? 'bg-rose-500/25 text-rose-300'
                          : hud.gearIndex === 0
                          ? 'bg-amber-500/25 text-amber-300'
                          : 'bg-emerald-500/25 text-emerald-300'
                      }`}
                    >
                      {hud.gearLabel}
                    </span>
                  </div>
                  <button
                    onClick={onToggleManualGear}
                    title="Ganti Transmisi Matik / Manual (M)"
                    className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold transition-colors ${
                      hud.manualGear
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
                        : 'border-sky-400/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
                    }`}
                  >
                    {hud.manualGear ? 'MANUAL' : 'MATIK'}
                  </button>
                </div>

                {!hud.manualGear ? (
                  <div className="flex items-center gap-1.5">
                    {(['R', 'N', 'D'] as const).map((mode) => {
                      const active = hud.autoDriveMode === mode;
                      const activeClass =
                        mode === 'R'
                          ? 'border-rose-400 bg-rose-500/30 text-rose-100 shadow-sm shadow-rose-500/30'
                          : mode === 'N'
                          ? 'border-amber-400 bg-amber-500/30 text-amber-100 shadow-sm shadow-amber-500/30'
                          : 'border-emerald-400 bg-emerald-500/30 text-emerald-100 shadow-sm shadow-emerald-500/30';
                      const labelSub =
                        mode === 'R' ? 'Mundur' : mode === 'N' ? 'Netral' : 'Jalan';
                      return (
                        <button
                          key={mode}
                          onClick={() => onSetAutoDrive(mode)}
                          title={`Gigi ${labelSub} (${mode})`}
                          className={`flex min-w-[46px] cursor-pointer flex-col items-center justify-center rounded-lg border px-2 py-1 transition-colors ${
                            active
                              ? activeClass
                              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span className="font-mono-num text-sm font-bold leading-none">
                            {mode}
                          </span>
                          <span className="mt-0.5 text-[9px] leading-none opacity-80">
                            {labelSub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onSetGear(-1)}
                      title="Gigi Mundur (R)"
                      className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border font-mono-num text-xs font-bold transition-colors ${
                        hud.gearIndex === -1
                          ? 'border-rose-400 bg-rose-500/30 text-rose-100'
                          : 'border-white/10 bg-white/[0.04] text-rose-300/80 hover:bg-white/10'
                      }`}
                    >
                      R
                    </button>
                    <button
                      onClick={() => onSetGear(0)}
                      title="Gigi Netral (N)"
                      className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border font-mono-num text-xs font-bold transition-colors ${
                        hud.gearIndex === 0
                          ? 'border-amber-400 bg-amber-500/30 text-amber-100'
                          : 'border-white/10 bg-white/[0.04] text-amber-300/80 hover:bg-white/10'
                      }`}
                    >
                      N
                    </button>
                    {[1, 2, 3, 4, 5, 6].map((g) => (
                      <button
                        key={g}
                        onClick={() => onSetGear(g)}
                        title={`Gigi ${g}`}
                        className={`flex h-8 w-7 cursor-pointer items-center justify-center rounded-md border font-mono-num text-xs font-bold transition-colors ${
                          hud.gearIndex === g
                            ? 'border-emerald-400 bg-emerald-500/30 text-emerald-100'
                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                    <div className="ml-0.5 flex flex-col gap-0.5">
                      <button
                        onClick={() => onShiftGear(1)}
                        title="Naik Gigi (E)"
                        className="flex h-[15px] w-6 cursor-pointer items-center justify-center rounded border border-white/15 bg-white/[0.06] text-[10px] font-bold leading-none text-slate-200 hover:bg-white/15"
                      >
                        +
                      </button>
                      <button
                        onClick={() => onShiftGear(-1)}
                        title="Turun Gigi (Q)"
                        className="flex h-[15px] w-6 cursor-pointer items-center justify-center rounded border border-white/15 bg-white/[0.06] text-[10px] font-bold leading-none text-slate-200 hover:bg-white/15"
                      >
                        −
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Divider */}
              <div className="w-px shrink-0 bg-white/10" />

              {/* Dedicated Rem Angin (Air Brake / Parking Hold) */}
              <button
                onClick={onToggleAirBrake}
                title="Aktifkan / Lepas Rem Angin (U)"
                className={`flex min-w-[116px] shrink-0 cursor-pointer flex-col justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                  hud.airBrake
                    ? 'border-red-400 bg-red-600/30 text-red-100 shadow-sm shadow-red-500/30'
                    : hud.airPressure < 35
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-black leading-none ${
                        hud.airBrake
                          ? 'border-red-200 bg-red-500 text-white'
                          : 'border-sky-300/60 bg-sky-500/15 text-sky-300'
                      }`}
                    >
                      P
                    </span>
                    <span className="text-[11px] font-bold leading-tight">Rem Angin</span>
                  </div>
                  <span
                    className={`rounded px-1 py-0.5 font-mono-num text-[9px] font-bold leading-none ${
                      hud.airBrake
                        ? 'bg-red-500 text-white'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {hud.airBrake ? 'ON' : 'U'}
                  </span>
                </div>

                <div className="w-full space-y-1">
                  <div className="flex items-center justify-between font-mono-num text-[10px] leading-none">
                    <span className={hud.airBrake ? 'text-red-200' : 'text-sky-300'}>
                      {hud.airBar.toFixed(1)} bar
                    </span>
                    <span className="opacity-75">{Math.round(hud.airPressure)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/50">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hud.airBrake
                          ? 'bg-red-400'
                          : hud.airPressure < 35
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, hud.airPressure))}%` }}
                    />
                  </div>
                </div>
              </button>
            </div>

            <button
              onClick={() => setDockOpen((o) => !o)}
              className="flex cursor-pointer items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[#0b1118]/92 px-2.5 py-1 text-[10px] font-medium text-slate-300 hover:text-white"
            >
              {dockOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
              <span>{dockOpen ? 'Tutup Panel' : 'Kontrol Bus'}</span>
            </button>

            {dockOpen && (
              <div className="hud-scroll flex max-w-[92vw] items-center gap-1.5 overflow-x-auto rounded-xl rounded-tr-none border border-white/15 bg-[#0b1118]/92 px-2.5 py-2 shadow-2xl">
                <button
                  onClick={onToggleStarter}
                  title="Starter / Matikan Mesin (K)"
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    hud.engineOn
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                      : hud.engineStarting
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-red-400/60 bg-red-500/20 text-red-200 hover:bg-red-500/30'
                  }`}
                >
                  <Power size={14} />
                  <span>{hud.engineOn ? 'Mesin ON' : hud.engineStarting ? 'Start...' : 'Starter'}</span>
                </button>

                <button
                  onClick={onToggleSteerMode}
                  title="Ganti Mode Kendali: Setir Putar / Tombol Arrow"
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    hud.steerMode === 'wheel'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Disc size={14} />
                  <span>{hud.steerMode === 'wheel' ? 'Setir' : 'Arrow'}</span>
                </button>

                <button
                  onClick={onToggleDoors}
                  title="Buka/Tutup Pintu (Spasi)"
                  className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                    hud.doorsOpen
                      ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {hud.doorsOpen ? <DoorOpen size={15} /> : <DoorClosed size={15} />}
                  <span>Pintu</span>
                </button>

                <button
                  onPointerDown={() => onSetHorn(true)}
                  onPointerUp={() => onSetHorn(false)}
                  onPointerLeave={() => onSetHorn(false)}
                  title={`${hornLabel} (H)`}
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    hud.hornActive
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <span>{hornLabel}</span>
                </button>

                <div className="flex shrink-0 items-center gap-1 border-x border-white/10 px-1.5">
                  <button
                    onClick={() => onSetBlinker('left')}
                    title="Sein Kiri (Z)"
                    className={`cursor-pointer rounded-md p-1.5 ${
                      hud.blinker === 'left'
                        ? 'bg-amber-500/25 text-amber-300'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <ArrowLeft size={15} />
                  </button>
                  <button
                    onClick={() => onSetBlinker('hazard')}
                    title="Hazard (B)"
                    className={`cursor-pointer rounded-md p-1.5 ${
                      hud.blinker === 'hazard'
                        ? 'bg-amber-500/25 text-amber-300'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <TriangleAlert size={15} />
                  </button>
                  <button
                    onClick={() => onSetBlinker('right')}
                    title="Sein Kanan (X)"
                    className={`cursor-pointer rounded-md p-1.5 ${
                      hud.blinker === 'right'
                        ? 'bg-amber-500/25 text-amber-300'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <ArrowRight size={15} />
                  </button>
                </div>

                <button
                  onClick={onToggleWipers}
                  title="Wiper Kaca (V)"
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    hud.wipers
                      ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <CloudRain size={14} />
                  <span>Wiper</span>
                </button>

                <button
                  onClick={onToggleHeadlights}
                  title="Lampu Utama (L)"
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    hud.headlights
                      ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Lightbulb size={14} />
                  <span>Lampu</span>
                </button>

                <button
                  onClick={onToggleRetarder}
                  title="Retarder (R)"
                  className={`flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    hud.retarder
                      ? 'border-amber-400 bg-amber-500/25 text-amber-300'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Wind size={14} />
                  <span>RET</span>
                </button>

                <button
                  onClick={onToggleManualGear}
                  title="Ganti Transmisi Matik/Manual (M)"
                  className={`shrink-0 cursor-pointer rounded-lg border px-2 py-2 text-xs font-mono-num font-bold ${
                    hud.manualGear
                      ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                      : 'border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {hud.manualGear ? 'M' : 'A'}
                </button>
                {hud.manualGear && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => onShiftGear(-1)}
                      title="Turun Gigi (Q)"
                      className="cursor-pointer rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-xs font-bold hover:bg-white/15"
                    >
                      −
                    </button>
                    <button
                      onClick={() => onShiftGear(1)}
                      title="Naik Gigi (E)"
                      className="cursor-pointer rounded-md border border-white/15 bg-white/5 px-2 py-1.5 text-xs font-bold hover:bg-white/15"
                    >
                      +
                    </button>
                  </div>
                )}

                <button
                  onClick={onCycleCamera}
                  title="Ganti Sudut Kamera (C)"
                  className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <Camera size={14} />
                  <span className="hidden sm:inline">{hud.cameraLabel}</span>
                </button>

                <button
                  onClick={onResetRoad}
                  title="Kembalikan ke Jalur (F)"
                  className="cursor-pointer rounded-lg border border-white/10 bg-white/[0.04] p-2 text-slate-300 hover:bg-white/10"
                >
                  <RotateCcw size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
