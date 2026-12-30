import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Briefcase,
  Bus,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  DoorOpen,
  Fan,
  Flame,
  Fuel,
  Gamepad2,
  Home,
  Map,
  MapPin,
  MessageCircle,
  Move,
  Music,
  Navigation,
  Pause,
  Power,
  SlidersHorizontal,
  Smartphone,
  Star,
  Sun,
  TriangleAlert,
  Tv,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wallet,
  Warehouse,
  Wrench,
  Youtube,
} from 'lucide-react';
import {
  MUSIC_TRACKS,
  formatRp,
  formatSaldo,
  type AudioMixerSettings,
  type BlinkerState,
  type HudSnapshot,
  type LightMode,
  type LocationKind,
  type NavAction,
  type RetarderLevel,
  type TimePreset,
  type TrafficDensityMode,
  type WeatherType,
  type WiperMode,
} from '../game/types';
import {
  AirBrakeLever,
  DashboardSwitchboard,
  PedalCluster,
  RetarderLever,
} from './BusControls';
import { Speedometer } from './Speedometer';

interface HUDProps {
  hud: HudSnapshot;
  muted: boolean;
  onMiniMapRef: (el: HTMLCanvasElement | null) => void;
  onToggleDoors: () => void;
  onToggleRetarder: () => void;
  onSetRetarderLevel: (lvl: RetarderLevel) => void;
  onCycleCamera: () => void;
  onSetBlinker: (state: BlinkerState) => void;
  onToggleHeadlights: () => void;
  onSetLightMode: (mode: LightMode) => void;
  onSetHighBeamFlash: (active: boolean) => void;
  onToggleCabinLight: () => void;
  onToggleWipers: () => void;
  onSetWiperMode: (mode: WiperMode) => void;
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
  onOpenRoom: () => void;
  onOpenMiniGame: () => void;
  onOpenMissions: () => void;
  onOpenCeklokIn: () => void;
  onOpenCeklokOut: () => void;
  onOpenPause: () => void;
  onResetRoad: () => void;
  onToggleStarter: () => void;
  onRefuel: () => void;
  onRepair: () => void;
  onRest: (isRm: boolean) => void;
  onWheelSteer: (val: number) => void;
  onToggleSteerMode: () => void;
  onToggleTv: () => void;
  onToggleMusic: () => void;
  onSetAudioMixer: (patch: Partial<AudioMixerSettings>) => void;
  onOpenYouTube: () => void;
  youtubeActive: boolean;
  onTouchControl: (c: 'left' | 'right' | 'gas' | 'brake', active: boolean) => void;
}

type HudLayoutPreset = 'kokpit' | 'minimal' | 'bawah';
type HudClusterKey = 'switchboard' | 'console' | 'steer' | 'pedals' | 'speedo';

interface HudLayoutPrefs {
  preset: HudLayoutPreset;
  autoScale: boolean;
  dashScale: number;
  pedalScale: number;
  opacity: number;
  offsets: Record<HudClusterKey, { x: number; y: number }>;
}

const DEFAULT_OFFSETS: Record<HudClusterKey, { x: number; y: number }> = {
  switchboard: { x: 0, y: 0 },
  console: { x: 0, y: 0 },
  steer: { x: 0, y: 0 },
  pedals: { x: 0, y: 0 },
  speedo: { x: 0, y: 0 },
};

interface DeviceHudProfile {
  label: string;
  dashScale: number;
  pedalScale: number;
  miniMapPx: number;
  isCoarse: boolean;
  isShortScreen: boolean;
}

function detectDeviceHudProfile(): DeviceHudProfile {
  if (typeof window === 'undefined') {
    return {
      label: 'Desktop',
      dashScale: 0.96,
      pedalScale: 0.98,
      miniMapPx: 126,
      isCoarse: false,
      isShortScreen: false,
    };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const coarse =
    window.matchMedia('(pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0 ||
    w < 960;
  const isPortrait = h >= w;
  const isShortScreen = h < 520;
  const isPhoneLandscape = !isPortrait && (h < 500 || (coarse && w < 960 && h < 560));

  if (isPhoneLandscape) {
    const tight = h < 395 || w < 680;
    return {
      label: tight ? 'HP Landscape Kecil' : 'HP Landscape',
      dashScale: tight ? 0.88 : 0.96,
      pedalScale: tight ? 0.96 : 1.06,
      miniMapPx: 96,
      isCoarse: coarse,
      isShortScreen: true,
    };
  }
  if (coarse && isPortrait) {
    if (w < 400) {
      return {
        label: 'HP Portrait Kecil',
        dashScale: 0.9,
        pedalScale: 0.98,
        miniMapPx: 96,
        isCoarse: true,
        isShortScreen: h < 560,
      };
    }
    if (w < 640) {
      return {
        label: 'HP Portrait',
        dashScale: 0.96,
        pedalScale: 1.06,
        miniMapPx: 106,
        isCoarse: true,
        isShortScreen: h < 560,
      };
    }
    return {
      label: 'Tablet Portrait',
      dashScale: 1.04,
      pedalScale: 1.12,
      miniMapPx: 122,
      isCoarse: true,
      isShortScreen: false,
    };
  }
  if (coarse) {
    return {
      label: w < 1080 ? 'Tablet Kecil' : 'Tablet Landscape',
      dashScale: w < 1080 ? 0.98 : 1.06,
      pedalScale: w < 1080 ? 1.06 : 1.14,
      miniMapPx: w < 1080 ? 116 : 128,
      isCoarse: true,
      isShortScreen,
    };
  }
  if (w < 1280) {
    return {
      label: 'Laptop Kecil',
      dashScale: 0.96,
      pedalScale: 1.02,
      miniMapPx: 118,
      isCoarse: false,
      isShortScreen: h < 560,
    };
  }
  if (w >= 1600 && h >= 860) {
    return {
      label: 'Monitor Lebar',
      dashScale: 1.12,
      pedalScale: 1.14,
      miniMapPx: 142,
      isCoarse: false,
      isShortScreen: false,
    };
  }
  return {
    label: 'Desktop / Laptop',
    dashScale: 1.02,
    pedalScale: 1.06,
    miniMapPx: 128,
    isCoarse: false,
    isShortScreen,
  };
}

const HUD_PREFS_KEY = 'trayek_riau_hud_layout_v3';
const DEFAULT_HUD_PREFS: HudLayoutPrefs = {
  preset: 'kokpit',
  autoScale: true,
  dashScale: 1.02,
  pedalScale: 1.1,
  opacity: 0.94,
  offsets: {
    switchboard: { x: 0, y: 0 },
    console: { x: 0, y: 0 },
    steer: { x: 0, y: 0 },
    pedals: { x: 0, y: 0 },
    speedo: { x: 0, y: 0 },
  },
};

function clampOffset(o: unknown): { x: number; y: number } {
  if (!o || typeof o !== 'object') return { x: 0, y: 0 };
  const rec = o as { x?: unknown; y?: unknown };
  const x = typeof rec.x === 'number' && Number.isFinite(rec.x) ? Math.max(-520, Math.min(520, rec.x)) : 0;
  const y = typeof rec.y === 'number' && Number.isFinite(rec.y) ? Math.max(-360, Math.min(360, rec.y)) : 0;
  return { x, y };
}

function loadHudPrefs(): HudLayoutPrefs {
  try {
    const raw = localStorage.getItem(HUD_PREFS_KEY);
    if (!raw) return DEFAULT_HUD_PREFS;
    const p = JSON.parse(raw) as Partial<HudLayoutPrefs>;
    const preset: HudLayoutPreset =
      p.preset === 'kokpit' || p.preset === 'minimal' || p.preset === 'bawah' ? p.preset : 'kokpit';
    const rawOff = p.offsets;
    return {
      preset,
      autoScale: typeof p.autoScale === 'boolean' ? p.autoScale : true,
      dashScale: typeof p.dashScale === 'number' ? Math.max(0.7, Math.min(1.65, p.dashScale)) : DEFAULT_HUD_PREFS.dashScale,
      pedalScale: typeof p.pedalScale === 'number' ? Math.max(0.75, Math.min(1.75, p.pedalScale)) : DEFAULT_HUD_PREFS.pedalScale,
      opacity: typeof p.opacity === 'number' ? Math.max(0.25, Math.min(1, p.opacity)) : DEFAULT_HUD_PREFS.opacity,
      offsets: {
        switchboard: clampOffset(rawOff?.switchboard),
        console: clampOffset(rawOff?.console),
        steer: clampOffset(rawOff?.steer),
        pedals: clampOffset(rawOff?.pedals),
        speedo: clampOffset(rawOff?.speedo),
      },
    };
  } catch {
    return DEFAULT_HUD_PREFS;
  }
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

const STEER_MAX_DEG = 360; // 1 putaran penuh tiap sisi (2 putaran lock-to-lock)
const STEER_RETURN_EXP = 8.5;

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
  onSetRetarderLevel,
  onCycleCamera,
  onSetBlinker,
  onToggleHeadlights,
  onSetLightMode: _onSetLightMode,
  onSetHighBeamFlash,
  onToggleCabinLight,
  onToggleWipers,
  onSetWiperMode: _onSetWiperMode,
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
  onOpenRoom,
  onOpenMiniGame,
  onOpenMissions,
  onOpenCeklokIn,
  onOpenCeklokOut,
  onOpenPause,
  onResetRoad,
  onToggleStarter,
  onRefuel,
  onRepair,
  onRest,
  onWheelSteer,
  onToggleSteerMode,
  onToggleTv,
  onToggleMusic,
  onSetAudioMixer,
  onOpenYouTube,
  youtubeActive,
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
  const layoutDragRef = useRef<{
    key: HudClusterKey;
    pointerId: number;
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  const [deviceProfile, setDeviceProfile] = useState<DeviceHudProfile>(() => detectDeviceHudProfile());
  const isCoarse = deviceProfile.isCoarse;
  const isShortScreen = deviceProfile.isShortScreen;
  const [touchOverride, setTouchOverride] = useState<'auto' | 'on' | 'off'>('auto');
  const [hudPrefs, setHudPrefs] = useState<HudLayoutPrefs>(() => loadHudPrefs());
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [editLayout, setEditLayout] = useState(false);
  const [dockOpen, setDockOpen] = useState(() => loadHudPrefs().preset !== 'minimal');
  const [wheelDeg, setWheelDeg] = useState(0);
  const [draggingWheel, setDraggingWheel] = useState(false);

  const effectiveDashScale = hudPrefs.autoScale ? deviceProfile.dashScale : hudPrefs.dashScale;
  const effectivePedalScale = hudPrefs.autoScale ? deviceProfile.pedalScale : hudPrefs.pedalScale;

  const updateHudPrefs = (patch: Partial<HudLayoutPrefs>) => {
    setHudPrefs((cur) => {
      const next = {
        ...cur,
        ...patch,
        offsets: patch.offsets ? { ...cur.offsets, ...patch.offsets } : cur.offsets,
      };
      try {
        localStorage.setItem(HUD_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (patch.preset === 'minimal') setDockOpen(false);
      else if (patch.preset === 'kokpit' || patch.preset === 'bawah') setDockOpen(true);
      return next;
    });
  };

  const clusterStyle = (key: HudClusterKey, scale: number, origin: string) => {
    const off = hudPrefs.offsets[key] ?? { x: 0, y: 0 };
    return {
      opacity: hudPrefs.opacity,
      transform: `translate(${off.x}px, ${off.y}px) scale(${scale})`,
      transformOrigin: origin,
    };
  };

  const makeLayoutDragHandlers = (key: HudClusterKey) => ({
    onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
      if (!editLayout) return;
      e.preventDefault();
      e.stopPropagation();
    },
    onPointerDownCapture: (e: React.PointerEvent<HTMLElement>) => {
      if (!editLayout) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const cur = hudPrefs.offsets[key] ?? { x: 0, y: 0 };
      layoutDragRef.current = {
        key,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        baseX: cur.x,
        baseY: cur.y,
      };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const d = layoutDragRef.current;
      if (!editLayout || !d || d.key !== key || d.pointerId !== e.pointerId) return;
      e.preventDefault();
      const nx = Math.max(-520, Math.min(520, Math.round(d.baseX + (e.clientX - d.startX))));
      const ny = Math.max(-360, Math.min(360, Math.round(d.baseY + (e.clientY - d.startY))));
      updateHudPrefs({ offsets: { ...hudPrefs.offsets, [key]: { x: nx, y: ny } } });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      if (layoutDragRef.current?.pointerId === e.pointerId) {
        layoutDragRef.current = null;
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }
    },
    onPointerCancel: () => {
      layoutDragRef.current = null;
    },
  });

  const dragHighlightCls = editLayout
    ? 'cursor-move rounded-2xl border-2 border-dashed border-amber-400/90 bg-amber-500/10 p-1'
    : '';

  useEffect(() => {
    onMiniMapRef(mapRef.current);
    return () => onMiniMapRef(null);
  }, [onMiniMapRef]);

  useEffect(() => {
    const check = () => {
      setDeviceProfile(detectDeviceHudProfile());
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

  const steerReturnRef = useRef<number | null>(null);
  const stopSteerReturn = () => {
    if (steerReturnRef.current !== null) cancelAnimationFrame(steerReturnRef.current);
    steerReturnRef.current = null;
  };

  // Ensure pedals/wheel never stay stuck after app switch, notification shade, or unmount on Android
  useEffect(() => {
    const releaseAllTouch = () => {
      (['left', 'right', 'gas', 'brake'] as const).forEach((key) => {
        if (activePointersRef.current[key].size > 0) {
          activePointersRef.current[key].clear();
          onTouchControlRef.current(key, false);
        }
      });
      stopSteerReturn();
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
      stopSteerReturn();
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
        if (editLayout) return;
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
    if (editLayout) return;
    e.preventDefault();
    if (wheelDragRef.current.active && wheelDragRef.current.pointerId !== e.pointerId) return;
    const el = wheelRef.current;
    if (!el) return;
    stopSteerReturn(); // tangkap setir di posisi terakhirnya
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
    wheelDragRef.current.active = false;
    wheelDragRef.current.pointerId = null;

    // Setir kembali ke tengah secara halus (exponential ease-out)
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const cur = wheelDragRef.current.deg;
      const next = cur * Math.exp(-STEER_RETURN_EXP * dt);
      const snapped = Math.abs(next) < 0.8 ? 0 : next;
      wheelDragRef.current.deg = snapped;
      setWheelDeg(snapped);
      onWheelSteerRef.current(-snapped / STEER_MAX_DEG);
      if (snapped !== 0) {
        steerReturnRef.current = requestAnimationFrame(step);
      } else {
        steerReturnRef.current = null;
        setDraggingWheel(false);
      }
    };
    stopSteerReturn();
    steerReturnRef.current = requestAnimationFrame(step);
  };

  // Visual wheel rotation: show player drag immediately, otherwise reflect actual steering angle
  const displayedWheelDeg = draggingWheel ? wheelDeg : (-hud.steerAngle / 0.62) * STEER_MAX_DEG;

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
            <span className={`font-bold ${hud.cheatUnlimitedMoney ? 'text-emerald-400' : 'text-amber-400'}`}>
              {formatSaldo(hud.money, hud.cheatUnlimitedMoney)}
            </span>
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

          {/* Shift / Piket & NPC Colleague Status Chip */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={
                hud.shiftStage === 'commute'
                  ? onOpenCeklokIn
                  : hud.shiftStage === 'done'
                  ? onOpenCeklokOut
                  : onOpenMap
              }
              className={`pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-lg transition-colors ${
                hud.shiftStage === 'done'
                  ? 'border-emerald-400/70 bg-emerald-950/92 text-emerald-200 hover:bg-emerald-900/90'
                  : hud.shiftStage === 'commute'
                  ? 'border-amber-400/70 bg-amber-950/92 text-amber-200 hover:bg-amber-900/90'
                  : 'border-white/12 bg-[#0b1118]/88 text-slate-200 hover:border-amber-400/45'
              }`}
            >
              {hud.shiftStage === 'commute' ? (
                <Clock size={12} className="text-amber-300" />
              ) : hud.shiftStage === 'done' ? (
                <Wallet size={12} className="text-emerald-300" />
              ) : (
                <Briefcase size={12} className="text-amber-300" />
              )}
              <span className="font-mono-num">Hari {hud.shiftDay}</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span>
                {hud.shiftStage === 'commute'
                  ? 'Menuju Pool (Ceklok In)'
                  : hud.shiftStage === 'done'
                  ? 'Selesai! Ceklok Out'
                  : `Piket ${hud.piketStopsDone}/${hud.piketStopsGoal}`}
              </span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="inline-flex items-center gap-1 font-mono-num text-sky-300">
                <Bus size={11} />
                {hud.npcBusCount} NPC
              </span>
            </button>

            {hud.nearbyNpcName && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#0b1118]/92 px-2.5 py-1 text-[11px] font-semibold text-sky-200 shadow-lg">
                <Bus size={12} className="text-sky-300" />
                <span>Rekan: {hud.nearbyNpcName}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onOpenMissions}
              title="Buka HP Misi & Rating PO"
              className={`pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 font-mono-num text-[11px] font-bold shadow-lg transition-colors ${
                hud.claimableMissions > 0
                  ? 'border-emerald-400/75 bg-emerald-950/92 text-emerald-200 hover:bg-emerald-900/90'
                  : 'border-white/12 bg-[#0b1118]/88 text-amber-300 hover:border-amber-400/50'
              }`}
            >
              <Star size={11} className="fill-amber-400 text-amber-400" />
              <span>{hud.poRating.toFixed(1)}</span>
              {hud.claimableMissions > 0 && (
                <span className="ml-0.5 rounded-full bg-emerald-400 px-1.5 text-[9px] font-black text-slate-950">
                  +{hud.claimableMissions}
                </span>
              )}
            </button>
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

          {/* Ceklok In Prompt when commuting to Kantor Pool */}
          {hud.shiftStage === 'commute' && (
            <button
              type="button"
              onClick={onOpenCeklokIn}
              className={`pointer-events-auto flex cursor-pointer items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold shadow-2xl transition-colors ${
                hud.atPool
                  ? 'border-amber-300 bg-amber-500 text-slate-950 hover:bg-amber-400'
                  : 'border-amber-400/65 bg-[#0b1118]/94 text-amber-200 hover:bg-amber-500/20'
              }`}
            >
              <Clock size={15} />
              <span>
                {hud.atPool
                  ? 'Di Kantor Pool · Ketuk Ceklok In!'
                  : `Menuju Kantor Pool (${hud.poiDistance} m) · Ceklok In`}
              </span>
            </button>
          )}

          {/* Ceklok Out / 17:00 Closing Prompt when shift quota is reached or evening arrives */}
          {(hud.shiftStage === 'done' || (hud.clockHour >= 16.5 && hud.shiftStage !== 'home')) && (
            <button
              type="button"
              onClick={onOpenCeklokOut}
              className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-2xl transition-all hover:bg-emerald-400 active:scale-[0.98]"
            >
              <Wallet size={15} />
              <span>
                {hud.clockHour >= 17.0
                  ? 'Jam 17:00 · Tutup Shift & Ceklok Pulang'
                  : 'Target Piket Selesai · Ceklok Pulang & Gaji'}
              </span>
            </button>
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
                Buka Garasi &amp; Modif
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
              onClick={onOpenRoom}
              title="Kamar Sopir / Mes PO (Istirahat & Kustomisasi)"
              className={`cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-white/10 ${
                hud.driverStress >= 68 ? 'bg-rose-500/20 text-rose-300' : 'text-amber-300'
              }`}
            >
              <Home size={15} />
            </button>
            <button
              onClick={onOpenMissions}
              title="HP Misi & Pesan Masuk (Misi Harian + Cerita)"
              className={`relative cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-white/10 ${
                hud.claimableMissions > 0 ? 'bg-emerald-500/20 text-emerald-300' : 'text-emerald-300'
              }`}
            >
              <MessageCircle size={15} />
              {hud.claimableMissions > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-emerald-400 px-0.5 font-mono-num text-[8px] font-black text-slate-950">
                  {hud.claimableMissions}
                </span>
              )}
            </button>
            <button
              onClick={onOpenMiniGame}
              title="Mini-Game Sopir (Kembalian & Cek Angin)"
              className="cursor-pointer rounded-lg p-1.5 text-violet-300 hover:bg-white/10"
            >
              <Gamepad2 size={15} />
            </button>
            <button
              onClick={() => {
                setLayoutOpen((o) => !o);
                setAudioOpen(false);
              }}
              title="Atur Tata Letak, Posisi, Ukuran & Transparansi Kontrol"
              className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
                layoutOpen || editLayout
                  ? 'bg-sky-500/25 text-sky-300'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal size={15} />
            </button>
            <button
              onClick={onOpenGarage}
              title="Garasi & Modifikasi (G)"
              className="cursor-pointer rounded-lg p-1.5 text-slate-200 hover:bg-white/10"
            >
              <Warehouse size={15} />
            </button>
            <button
              onClick={onOpenYouTube}
              title="Pilih Lagu YouTube (Putar langsung / Mini Player)"
              className={`relative cursor-pointer rounded-lg p-1.5 transition-colors ${
                youtubeActive
                  ? 'bg-red-500/25 text-red-400'
                  : 'text-red-300 hover:bg-white/10'
              }`}
            >
              <Youtube size={15} />
              {youtubeActive && (
                <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-red-400" />
              )}
            </button>
            <button
              onClick={() => {
                setAudioOpen((o) => !o);
                setLayoutOpen(false);
              }}
              title="Pengaturan Suara (Bus, Lalu Lintas, NPC, Musik, Asisten, TV)"
              className={`cursor-pointer rounded-lg p-1.5 transition-colors ${
                audioOpen
                  ? 'bg-amber-500/25 text-amber-300'
                  : muted
                  ? 'text-red-300 hover:bg-white/10'
                  : 'text-slate-200 hover:bg-white/10'
              }`}
            >
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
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

          {/* Quick Live Audio Mixer Popover (Bus, Musik, Asisten Navigasi, TV Kabin) */}
          {audioOpen && (
            <div className="pointer-events-auto flex w-[256px] flex-col gap-2.5 rounded-xl border border-amber-400/40 bg-[#0b1118]/98 p-3 shadow-2xl">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span>Mixer Suara</span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] font-bold ${
                    muted
                      ? 'border-red-400/60 bg-red-500/20 text-red-200'
                      : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  }`}
                >
                  {muted ? 'SUARA MATI' : 'AKTIF'}
                </button>
              </div>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex justify-between font-mono-num">
                  <span>Master</span>
                  <span className="text-white">{Math.round(hud.audioMixer.master * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={hud.audioMixer.master}
                  onChange={(e) => onSetAudioMixer({ master: Number(e.target.value) })}
                  className="accent-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex justify-between font-mono-num">
                  <span>Mesin, Rem Angin &amp; Klakson</span>
                  <span className="text-amber-300">{Math.round(hud.audioMixer.bus * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={hud.audioMixer.bus}
                  onChange={(e) => onSetAudioMixer({ bus: Number(e.target.value) })}
                  className="accent-amber-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex items-center justify-between font-mono-num">
                  <span>Asisten Navigasi</span>
                  <button
                    type="button"
                    onClick={onToggleNavVoice}
                    className={`cursor-pointer rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                      hud.navVoiceEnabled
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-white/[0.05] text-slate-400'
                    }`}
                  >
                    {hud.navVoiceEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={hud.audioMixer.voice}
                  onChange={(e) => onSetAudioMixer({ voice: Number(e.target.value) })}
                  className="accent-emerald-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex items-center justify-between font-mono-num">
                  <span className="inline-flex items-center gap-1"><Music size={11} /> Musik / Radio</span>
                  <button
                    type="button"
                    onClick={onToggleMusic}
                    className={`cursor-pointer rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                      hud.musicOn
                        ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                        : 'border-white/15 bg-white/[0.05] text-slate-400'
                    }`}
                  >
                    {hud.musicOn ? 'ON' : 'OFF'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={hud.audioMixer.music}
                  onChange={(e) => onSetAudioMixer({ music: Number(e.target.value) })}
                  className="accent-violet-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex items-center justify-between font-mono-num">
                  <span className="inline-flex items-center gap-1"><Tv size={11} /> TV Kabin</span>
                  <button
                    type="button"
                    onClick={onToggleTv}
                    className={`cursor-pointer rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                      hud.tvOn
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/15 bg-white/[0.05] text-slate-400'
                    }`}
                  >
                    {hud.tvOn ? 'ON' : 'OFF'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={hud.audioMixer.tv}
                  onChange={(e) => onSetAudioMixer({ tv: Number(e.target.value) })}
                  className="accent-cyan-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex justify-between font-mono-num">
                  <span className="inline-flex items-center gap-1"><Car size={11} /> Lalu Lintas &amp; Kota</span>
                  <span className="text-orange-300">{Math.round((hud.audioMixer.ambience ?? 0.85) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={hud.audioMixer.ambience ?? 0.85}
                  onChange={(e) => onSetAudioMixer({ ambience: Number(e.target.value) })}
                  className="accent-orange-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex justify-between font-mono-num">
                  <span className="inline-flex items-center gap-1"><Users size={11} /> Suara NPC &amp; Penumpang</span>
                  <span className="text-pink-300">{Math.round((hud.audioMixer.npc ?? 0.92) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={hud.audioMixer.npc ?? 0.92}
                  onChange={(e) => onSetAudioMixer({ npc: Number(e.target.value) })}
                  className="accent-pink-400"
                />
              </label>
              <div className="flex flex-col gap-1.5 border-t border-white/10 pt-2">
                <span className="text-[10px] font-semibold text-slate-300">Pilih Backsound Soundtrack</span>
                <div className="grid grid-cols-2 gap-1">
                  {MUSIC_TRACKS.map((tr) => {
                    const active = (hud.audioMixer.musicTrack ?? 'melayu') === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => onSetAudioMixer({ musicTrack: tr.id, musicOn: true })}
                        className={`cursor-pointer truncate rounded-md border px-2 py-1 text-[10px] font-semibold ${
                          active
                            ? 'border-violet-400 bg-violet-500/25 text-violet-200'
                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {tr.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAudioOpen(false);
                    onOpenYouTube();
                  }}
                  className="mt-0.5 flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-400/50 bg-red-600/20 px-2.5 py-1.5 text-[10px] font-bold text-red-200 hover:bg-red-600/35"
                >
                  <Youtube size={13} />
                  <span>{youtubeActive ? 'YouTube Aktif · Ganti Lagu' : 'Buka Lagu di YouTube'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Dashboard Layout & Size Popover (No backdrop-blur over WebGL) */}
          {layoutOpen && (
            <div className="pointer-events-auto flex w-[256px] flex-col gap-2.5 rounded-xl border border-sky-400/35 bg-[#0b1118]/98 p-3 shadow-2xl">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span>Tata Letak & Ukuran</span>
                <button
                  type="button"
                  onClick={() => updateHudPrefs({ ...DEFAULT_HUD_PREFS, offsets: { ...DEFAULT_OFFSETS } })}
                  className="cursor-pointer text-[10px] font-medium text-sky-300 hover:underline"
                >
                  Reset
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'kokpit', label: 'Kokpit' },
                    { id: 'minimal', label: 'Minimal' },
                    { id: 'bawah', label: 'Bawah' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateHudPrefs({ preset: opt.id })}
                    className={`cursor-pointer rounded-lg border py-1.5 text-[10px] font-bold transition-colors ${
                      hudPrefs.preset === opt.id
                        ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                        : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditLayout((e) => !e);
                    setLayoutOpen(false);
                  }}
                  className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[10px] font-bold transition-colors ${
                    editLayout
                      ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                      : 'border-amber-400/50 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                  }`}
                >
                  <Move size={12} />
                  <span>{editLayout ? 'Selesai Geser' : 'Geser Posisi Kontrol'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateHudPrefs({ offsets: { ...DEFAULT_OFFSETS } })}
                  className="cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] px-2 py-1.5 text-[10px] font-semibold text-slate-200 hover:bg-white/10"
                >
                  Reset Posisi
                </button>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px]">
                <span className="text-slate-300">
                  Layar: <strong className="text-white">{deviceProfile.label}</strong>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateHudPrefs({
                      autoScale: !hudPrefs.autoScale,
                      dashScale: deviceProfile.dashScale,
                      pedalScale: deviceProfile.pedalScale,
                    })
                  }
                  className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-bold transition-colors ${
                    hudPrefs.autoScale
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-white/[0.04] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {hudPrefs.autoScale ? 'AUTO ON' : 'MANUAL'}
                </button>
              </div>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex justify-between font-mono-num">
                  <span>Ukuran Panel &amp; Saklar</span>
                  <span className="text-sky-300">{Math.round(effectiveDashScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.65}
                  step={0.02}
                  value={effectiveDashScale}
                  onChange={(e) =>
                    updateHudPrefs({
                      autoScale: false,
                      dashScale: Number(e.target.value),
                      pedalScale: effectivePedalScale,
                    })
                  }
                  className="accent-sky-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex justify-between font-mono-num">
                  <span>Ukuran Pedal &amp; Setir</span>
                  <span className="text-emerald-300">{Math.round(effectivePedalScale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.75}
                  step={0.02}
                  value={effectivePedalScale}
                  onChange={(e) =>
                    updateHudPrefs({
                      autoScale: false,
                      dashScale: effectiveDashScale,
                      pedalScale: Number(e.target.value),
                    })
                  }
                  className="accent-emerald-400"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <div className="flex justify-between font-mono-num">
                  <span>Transparansi (Opacity)</span>
                  <span className="text-amber-300">{Math.round(hudPrefs.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1}
                  step={0.02}
                  value={hudPrefs.opacity}
                  onChange={(e) => updateHudPrefs({ opacity: Number(e.target.value) })}
                  className="accent-amber-400"
                />
              </label>
            </div>
          )}

          {/* Clickable Radar Mini-Map Canvas + Legend */}
          {!isShortScreen && (
            <button
              type="button"
              onClick={onOpenMap}
              title="Ketuk untuk buka Peta GPS & pilih tujuan"
              style={{ opacity: hudPrefs.opacity }}
              className="pointer-events-auto hidden cursor-pointer overflow-hidden rounded-xl border border-white/15 bg-[#0b1118]/92 text-left shadow-2xl transition-colors hover:border-amber-400/60 sm:block"
            >
            <canvas
              ref={mapRef}
              width={156}
              height={156}
              className="block"
              style={{ width: deviceProfile.miniMapPx, height: deviceProfile.miniMapPx }}
            />
            <div className="flex items-center justify-between border-t border-white/10 px-2 py-0.5 text-[9px] text-slate-300">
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
            <div className="flex items-center justify-between border-t border-white/10 px-2 py-0.5 text-[9px] font-mono-num text-slate-300">
              <span>{hud.elevationM}m</span>
              <span className="text-sky-300">Buka Peta</span>
            </div>
            </button>
          )}
        </div>
      </div>

      {/* Floating Edit-Layout Toolbar */}
      {editLayout && (
        <div className="pointer-events-auto fixed left-1/2 top-20 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-amber-400/70 bg-[#0b1118]/98 px-3.5 py-2 shadow-2xl">
          <Move size={14} className="text-amber-300" />
          <span className="text-xs font-bold text-white">Geser panel kontrol ke posisi favorit</span>
          <button
            type="button"
            onClick={() => updateHudPrefs({ offsets: { ...DEFAULT_OFFSETS } })}
            className="cursor-pointer rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => setEditLayout(false)}
            className="cursor-pointer rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
          >
            Selesai
          </button>
        </div>
      )}

      {/* VARIED SIDE FLANKS (Kokpit & Minimal presets): top-anchored & z-20 so Saklar NEVER gets covered by steering wheel! */}
      {hudPrefs.preset !== 'bawah' && (
        <div className="pointer-events-none relative z-20 flex min-h-0 flex-1 items-start justify-between gap-2 overflow-visible py-1.5">
          {/* LEFT FLANK: Top-aligned Saklar menu (compact horizontal grid on touch/short screens to clear steering wheel completely) */}
          <div
            {...makeLayoutDragHandlers('switchboard')}
            className={`pointer-events-auto flex max-h-full min-h-0 flex-col items-start gap-1 ${dragHighlightCls}`}
            style={clusterStyle('switchboard', effectiveDashScale, 'left top')}
          >
            <button
              type="button"
              onClick={() => !editLayout && setDockOpen((o) => !o)}
              className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-[#0b1118]/94 px-2.5 py-1 text-[10px] font-bold text-slate-100 shadow-lg hover:border-amber-400/50 hover:text-white"
            >
              {editLayout ? <Move size={11} className="text-amber-300" /> : dockOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
              <span>{editLayout ? 'Geser Saklar' : dockOpen ? 'Tutup Saklar' : 'Saklar'}</span>
            </button>
            {dockOpen && (
              <div className="hud-scroll max-h-full overflow-y-auto pr-0.5">
                <DashboardSwitchboard
                  hud={hud}
                  hornLabel={hornLabel}
                  onToggleStarter={onToggleStarter}
                  onToggleDoors={onToggleDoors}
                  onSetBlinker={onSetBlinker}
                  onCycleLightMode={onToggleHeadlights}
                  onSetHighBeamFlash={onSetHighBeamFlash}
                  onToggleCabinLight={onToggleCabinLight}
                  onCycleWiperMode={onToggleWipers}
                  onToggleTv={onToggleTv}
                  onToggleMusic={onToggleMusic}
                  onSetHorn={onSetHorn}
                  onCycleCamera={onCycleCamera}
                  onToggleSteerMode={onToggleSteerMode}
                  onResetRoad={onResetRoad}
                  orientation={showTouchCluster || isShortScreen ? 'compact-grid' : 'vertical'}
                  compact={isCoarse || isShortScreen}
                />
              </div>
            )}
          </div>

          {/* RIGHT FLANK: Vertical Driver Side Console (Rem Tangan P + Rem Angin ON/OFF + Persneling) */}
          <div
            {...makeLayoutDragHandlers('console')}
            className={`pointer-events-auto flex max-h-full min-h-0 flex-col items-end gap-1.5 overflow-y-auto ${dragHighlightCls}`}
            style={clusterStyle('console', effectiveDashScale, 'right top')}
          >
            {editLayout && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/25 px-2 py-0.5 text-[9px] font-bold text-amber-200">
                <Move size={10} /> Geser Konsol
              </span>
            )}
            <AirBrakeLever
              engaged={hud.airBrake}
              airBar={hud.airBar}
              airPressure={hud.airPressure}
              onToggle={onToggleAirBrake}
              compact={isCoarse || hudPrefs.preset === 'minimal'}
            />

            <RetarderLever
              level={hud.retarderLevel}
              onSetLevel={onSetRetarderLevel}
              onToggle={onToggleRetarder}
              compact={isCoarse || hudPrefs.preset === 'minimal'}
            />

            {/* Side-Console Persneling */}
            <div className="flex flex-col items-end gap-1 rounded-xl border border-white/15 bg-[#0b1118]/92 p-1.5 shadow-2xl">
              <div className="flex w-full items-center justify-between gap-2 px-0.5">
                <span className="text-[9px] font-bold text-slate-400">GIGI</span>
                <button
                  type="button"
                  onClick={onToggleManualGear}
                  title="Ganti Transmisi Matik / Manual (M)"
                  className={`cursor-pointer rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-bold ${
                    hud.manualGear
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
                      : 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                  }`}
                >
                  {hud.manualGear ? 'M' : 'A'}
                </button>
              </div>
              {!hud.manualGear ? (
                <div className="flex items-center gap-1">
                  {(['R', 'N', 'D'] as const).map((m) => {
                    const active = hud.autoDriveMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onSetAutoDrive(m)}
                        className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border font-mono-num text-xs font-bold ${
                          active
                            ? m === 'R'
                              ? 'border-rose-400 bg-rose-500/35 text-rose-100'
                              : m === 'N'
                              ? 'border-amber-400 bg-amber-500/35 text-amber-100'
                              : 'border-emerald-400 bg-emerald-500/35 text-emerald-100'
                            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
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
                    className="flex h-8 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-sm font-bold text-slate-100"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetGear(hud.gearIndex === -1 ? 0 : -1)}
                    className={`flex h-8 min-w-[32px] cursor-pointer items-center justify-center rounded-lg border px-1 font-mono-num text-xs font-bold ${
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
                    className="flex h-8 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-sm font-bold text-slate-100"
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM ROW: z-10 so Saklar drawer stays accessible above the steering wheel */}
      <div className="relative z-10 flex shrink-0 flex-col gap-2">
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

        {/* Bottom layout: 'kokpit'/'minimal' keep ONLY Steering/Speedometer left & Pedals right; 'bawah' uses classic full bottom console */}
        {showTouchCluster ? (
          <div className="pointer-events-none flex items-end justify-between gap-2">
            {/* LEFT THUMB ZONE: Steering Wheel or Arrow Pads */}
            <div
              {...makeLayoutDragHandlers('steer')}
              className={`pointer-events-auto flex flex-col items-start gap-1.5 ${dragHighlightCls}`}
              style={clusterStyle('steer', effectivePedalScale, 'left bottom')}
            >
              {editLayout && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/25 px-2 py-0.5 text-[9px] font-bold text-amber-200">
                  <Move size={10} /> Geser Setir
                </span>
              )}
              {hudPrefs.preset === 'bawah' && (
                <div className="flex items-center gap-1.5">
                  <RetarderLever level={hud.retarderLevel} onSetLevel={onSetRetarderLevel} onToggle={onToggleRetarder} compact />
                  {hud.reverseAlert && (
                    <span className="rounded-lg border border-rose-400/70 bg-rose-950/90 px-2 py-1 text-[10px] font-bold text-rose-200">
                      MUNDUR
                    </span>
                  )}
                </div>
              )}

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

            {/* CENTER ZONE: Tiny compact readout (+ bottom switchboard only in 'bawah' preset) */}
            <div className="pointer-events-auto flex min-w-0 flex-1 flex-col items-center gap-1.5" style={{ opacity: hudPrefs.opacity }}>
              {hudPrefs.preset === 'bawah' && dockOpen && (
                <DashboardSwitchboard
                  hud={hud}
                  hornLabel={hornLabel}
                  onToggleStarter={onToggleStarter}
                  onToggleDoors={onToggleDoors}
                  onSetBlinker={onSetBlinker}
                  onCycleLightMode={onToggleHeadlights}
                  onSetHighBeamFlash={onSetHighBeamFlash}
                  onToggleCabinLight={onToggleCabinLight}
                  onCycleWiperMode={onToggleWipers}
                  onToggleTv={onToggleTv}
                  onToggleMusic={onToggleMusic}
                  onSetHorn={onSetHorn}
                  onCycleCamera={onCycleCamera}
                  onToggleSteerMode={onToggleSteerMode}
                  onResetRoad={onResetRoad}
                  compact
                />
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
                  <span className={`inline-flex items-center gap-0.5 font-mono-num text-[10px] ${hud.driverStress >= 68 ? 'text-rose-400' : 'text-amber-200'}`}>
                    <Flame size={10} />
                    {hud.driverStress}%
                  </span>
                  <span className="font-mono-num text-[10px] text-slate-300">{hud.fuelPct}%</span>
                </div>
                {hudPrefs.preset === 'bawah' && (
                  <button
                    type="button"
                    onClick={() => setDockOpen((o) => !o)}
                    className="flex cursor-pointer items-center gap-1 rounded-xl border border-white/15 bg-[#0b1118]/92 px-2.5 py-2 text-[10px] font-semibold text-slate-200 hover:text-white"
                  >
                    {dockOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                  </button>
                )}
              </div>
            </div>

            {/* RIGHT THUMB ZONE: Realistic REM & GAS Pedals (+ inline gear/air brake only in 'bawah' preset) */}
            <div
              {...makeLayoutDragHandlers('pedals')}
              className={`pointer-events-auto flex flex-col items-end gap-1.5 ${dragHighlightCls}`}
              style={clusterStyle('pedals', effectivePedalScale, 'right bottom')}
            >
              {editLayout && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/25 px-2 py-0.5 text-[9px] font-bold text-amber-200">
                  <Move size={10} /> Geser Pedal
                </span>
              )}
              {hudPrefs.preset === 'bawah' && (
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-[#0b1118]/92 p-1.5 shadow-2xl">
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
                  </div>

                  <AirBrakeLever
                    engaged={hud.airBrake}
                    airBar={hud.airBar}
                    airPressure={hud.airPressure}
                    onToggle={onToggleAirBrake}
                    compact
                  />
                </div>
              )}

              {showPedals && (
                <PedalCluster
                  gasPress={hud.gasPedal}
                  brakePress={hud.brakePedal}
                  airBrakeLocked={hud.airBrake}
                  compact
                  brakeHandlers={makeTouchHandlers('brake')}
                  gasHandlers={makeTouchHandlers('gas')}
                />
              )}
            </div>
          </div>
        ) : hudPrefs.preset !== 'bawah' ? (
          /* Desktop Kokpit / Minimal bottom: clean open road center! */
          <div className="flex items-end justify-between gap-3">
            <div
              {...makeLayoutDragHandlers('speedo')}
              className={`pointer-events-auto hidden sm:block ${dragHighlightCls}`}
              style={clusterStyle('speedo', effectiveDashScale, 'left bottom')}
            >
              <Speedometer hud={hud} />
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0b1118]/92 px-3 py-1.5 sm:hidden">
              <span className="font-mono-num text-xl font-bold text-white">{hud.speedKmh}</span>
              <span className="text-[10px] text-slate-400">km/j</span>
              <span className="font-display text-lg font-bold text-amber-400">{hud.gearLabel}</span>
              <span className="font-mono-num text-[10px] text-amber-200">{hud.driverStress}%</span>
            </div>

            <div
              {...makeLayoutDragHandlers('pedals')}
              className={`pointer-events-auto ${dragHighlightCls}`}
              style={clusterStyle('pedals', effectivePedalScale, 'right bottom')}
            >
              <PedalCluster
                gasPress={hud.gasPedal}
                brakePress={hud.brakePedal}
                airBrakeLocked={hud.airBrake}
                compact={hudPrefs.preset === 'minimal'}
                brakeHandlers={makeTouchHandlers('brake')}
                gasHandlers={makeTouchHandlers('gas')}
              />
            </div>
          </div>
        ) : (
        <div className="flex items-end justify-between gap-3">
          {/* Analog Speedometer Cluster (Desktop PC / Gamepad) */}
          <div
            className="pointer-events-auto hidden sm:block"
            style={{
              opacity: hudPrefs.opacity,
              transform: `scale(${effectiveDashScale})`,
              transformOrigin: 'left bottom',
            }}
          >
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

          {/* Unified Always-Available Realistic Desktop Control Console (independent of camera view!) */}
          <div
            className="pointer-events-auto flex max-w-[78vw] flex-col items-end gap-1.5"
            style={{
              opacity: hudPrefs.opacity,
              transform: `scale(${effectiveDashScale})`,
              transformOrigin: 'right bottom',
            }}
          >
            {/* Switchboard (Lampu, DIM, Kabin, Wiper 4-tahap, Sein, Klakson, Pintu, Starter, Kamera) */}
            <div className="flex items-center gap-1.5">
              {dockOpen && (
                <DashboardSwitchboard
                  hud={hud}
                  hornLabel={hornLabel}
                  onToggleStarter={onToggleStarter}
                  onToggleDoors={onToggleDoors}
                  onSetBlinker={onSetBlinker}
                  onCycleLightMode={onToggleHeadlights}
                  onSetHighBeamFlash={onSetHighBeamFlash}
                  onToggleCabinLight={onToggleCabinLight}
                  onCycleWiperMode={onToggleWipers}
                  onToggleTv={onToggleTv}
                  onToggleMusic={onToggleMusic}
                  onSetHorn={onSetHorn}
                  onCycleCamera={onCycleCamera}
                  onToggleSteerMode={onToggleSteerMode}
                  onResetRoad={onResetRoad}
                />
              )}
              <button
                type="button"
                onClick={() => setDockOpen((o) => !o)}
                title={dockOpen ? 'Sembunyikan Saklar' : 'Tampilkan Saklar'}
                className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-[#0b1118]/92 px-2 py-2 text-[10px] font-semibold text-slate-300 hover:text-white"
              >
                {dockOpen ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
              </button>
            </div>

            {/* Bottom Row: Rem Angin ON/OFF + Persneling + Rem Tangan (P) + Interactive REM & GAS Pedals */}
            <div className="flex items-end gap-2">
              <RetarderLever level={hud.retarderLevel} onSetLevel={onSetRetarderLevel} onToggle={onToggleRetarder} />

              {/* Tactile Persneling Gigi */}
              <div className="flex shrink-0 flex-col justify-between gap-1.5 rounded-xl border border-white/15 bg-[#0b1118]/92 px-2.5 py-2 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-semibold text-slate-400">Persneling</span>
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
                    type="button"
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
                          type="button"
                          onClick={() => onSetAutoDrive(mode)}
                          title={`Gigi ${labelSub} (${mode})`}
                          className={`flex min-w-[44px] cursor-pointer flex-col items-center justify-center rounded-lg border px-2 py-1 transition-colors ${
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
                      type="button"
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
                      type="button"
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
                        type="button"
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
                        type="button"
                        onClick={() => onShiftGear(1)}
                        title="Naik Gigi (E)"
                        className="flex h-[15px] w-6 cursor-pointer items-center justify-center rounded border border-white/15 bg-white/[0.06] text-[10px] font-bold leading-none text-slate-200 hover:bg-white/15"
                      >
                        +
                      </button>
                      <button
                        type="button"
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

              {/* Vertical Pneumatic Tuas Rem Angin (Parking Brake) */}
              <AirBrakeLever
                engaged={hud.airBrake}
                airBar={hud.airBar}
                airPressure={hud.airPressure}
                onToggle={onToggleAirBrake}
              />

              {/* Real Animated & Clickable REM ANGIN & GAS Pedals (visible on Desktop too!) */}
              <PedalCluster
                gasPress={hud.gasPedal}
                brakePress={hud.brakePedal}
                airBrakeLocked={hud.airBrake}
                brakeHandlers={makeTouchHandlers('brake')}
                gasHandlers={makeTouchHandlers('gas')}
              />
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
