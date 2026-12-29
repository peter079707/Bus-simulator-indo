import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CeklokModal } from './components/CeklokModal';
import { DriverRoomModal } from './components/DriverRoomModal';
import { GarageModal } from './components/GarageModal';
import { GpsMapModal } from './components/GpsMapModal';
import { HUD } from './components/HUD';
import { MiniGameModal } from './components/MiniGameModal';
import { MissionModal } from './components/MissionModal';
import { PauseModal } from './components/PauseModal';
import { OfflineIndicator } from './components/PWAInstall';
import { TitleScreen } from './components/TitleScreen';
import { TrayekEropaEngine } from './game/engine';
import { buildDailyPiket } from './game/piket';
import { createDefaultSave } from './game/storage';
import type { GameMode, GpsMapData, HudSnapshot, MissionMode, SaveData, TimePreset, WeatherType } from './game/types';

const TIME_ORDER: TimePreset[] = ['auto', 'morning', 'noon', 'sunset', 'night'];
const WEATHER_ORDER: WeatherType[] = ['clear', 'overcast', 'fog', 'rain', 'storm'];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TrayekEropaEngine | null>(null);

  const [mode, setMode] = useState<GameMode>('title');
  const prevModeRef = useRef<GameMode>('title');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [save, setSave] = useState<SaveData>(() => createDefaultSave());
  const [mapOpen, setMapOpen] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const [miniGameOpen, setMiniGameOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [ceklokMode, setCeklokMode] = useState<null | 'in' | 'out'>(null);
  const [mapData, setMapData] = useState<GpsMapData | null>(null);

  const dailyPiket = useMemo(
    () => buildDailyPiket(save.shiftDay, save.level, save.lastPiketRouteId),
    [save.shiftDay, save.level, save.lastPiketRouteId],
  );

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new TrayekEropaEngine(
      el,
      (snap) => setHud(snap),
      (nextSave) => setSave(nextSave),
      (nextMode) => setMode(nextMode),
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleMiniMapRef = useCallback((el: HTMLCanvasElement | null) => {
    engineRef.current?.setMiniMapCanvas(el);
  }, []);

  const refreshMapData = useCallback(() => {
    const d = engineRef.current?.getGpsMapData();
    if (d) setMapData(d);
  }, []);

  const openMap = useCallback(() => {
    refreshMapData();
    setMapOpen(true);
  }, [refreshMapData]);

  const closeMap = useCallback(() => {
    setMapOpen(false);
  }, []);

  useEffect(() => {
    if (!mapOpen || mode !== 'playing') return;
    const id = window.setInterval(refreshMapData, 400);
    return () => window.clearInterval(id);
  }, [mapOpen, mode, refreshMapData]);

  const openMode = useCallback((next: GameMode, mission?: MissionMode, routeId?: string) => {
    if (next !== 'playing') {
      setMapOpen(false);
      setCeklokMode(null);
    }
    setMode((cur) => {
      if (next === 'garage' && cur !== 'garage') {
        prevModeRef.current = cur;
      }
      return next;
    });
    if (next === 'playing') engineRef.current?.startPlaying(mission, routeId);
    else engineRef.current?.setMode(next);
  }, []);

  const handleStartCommute = useCallback(() => {
    setMapOpen(false);
    setRoomOpen(false);
    setCeklokMode(null);
    setMode('playing');
    engineRef.current?.startCommuteToPool();
  }, []);

  const handleCycleTime = useCallback(() => {
    const cur = hud?.timePreset ?? 'morning';
    const next = TIME_ORDER[(TIME_ORDER.indexOf(cur) + 1) % TIME_ORDER.length];
    engineRef.current?.setTimePreset(next);
  }, [hud?.timePreset]);

  const handleCycleWeather = useCallback(() => {
    const cur = hud?.weather ?? 'clear';
    const next = WEATHER_ORDER[(WEATHER_ORDER.indexOf(cur) + 1) % WEATHER_ORDER.length];
    engineRef.current?.setWeather(next);
  }, [hud?.weather]);

  const handleCycleTraffic = useCallback(() => {
    engineRef.current?.cycleTrafficMode();
  }, []);

  const handleToggleSteerMode = useCallback(() => {
    const next = (hud?.steerMode ?? save.preferences.steerMode) === 'wheel' ? 'arrow' : 'wheel';
    engineRef.current?.setSteerMode(next);
  }, [hud?.steerMode, save.preferences.steerMode]);

  const handleWheelSteer = useCallback((val: number) => {
    engineRef.current?.setWheelSteer(val);
  }, []);

  const handleTouchControl = useCallback((c: 'left' | 'right' | 'gas' | 'brake', a: boolean) => {
    engineRef.current?.setTouchControl(c, a);
  }, []);

  // Keep keyboard shortcuts synced with React UI mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (missionsOpen) {
          setMissionsOpen(false);
          return;
        }
        if (ceklokMode) {
          setCeklokMode(null);
          return;
        }
        if (miniGameOpen) {
          setMiniGameOpen(false);
          return;
        }
        if (roomOpen) {
          setRoomOpen(false);
          return;
        }
        if (mapOpen) {
          closeMap();
          return;
        }
        if (mode === 'playing') openMode('paused');
        else if (mode === 'paused') openMode('playing');
        else if (mode === 'garage') openMode(prevModeRef.current);
      } else if (e.key.toLowerCase() === 'g' && mode === 'playing') {
        openMode('garage');
      } else if (e.key.toLowerCase() === 'p' && mode === 'playing') {
        if (mapOpen) closeMap();
        else openMap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, mapOpen, roomOpen, miniGameOpen, ceklokMode, missionsOpen, openMode, openMap, closeMap]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1118]">
      {/* Isolated full-viewport WebGL Canvas Mount */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* Title Overlay (Home / Berangkat Kerja) */}
      {mode === 'title' && (
        <TitleScreen
          save={save}
          piket={dailyPiket}
          claimableMissions={hud?.claimableMissions ?? 0}
          gamepadConnected={!!hud?.gamepadConnected}
          onStartCommute={handleStartCommute}
          onStart={(mission, routeId) => openMode('playing', mission, routeId)}
          onOpenGarage={() => openMode('garage')}
          onOpenRoom={() => setRoomOpen(true)}
          onOpenMissions={() => setMissionsOpen(true)}
        />
      )}

      {/* Active Driving HUD */}
      {mode === 'playing' && hud && (
        <HUD
          hud={hud}
          muted={save.preferences.muted}
          onMiniMapRef={handleMiniMapRef}
          onToggleDoors={() => engineRef.current?.toggleDoors()}
          onToggleRetarder={() => engineRef.current?.toggleRetarder()}
          onSetRetarderLevel={(lvl) => engineRef.current?.setRetarderLevel(lvl)}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onSetBlinker={(s) => engineRef.current?.setBlinker(s)}
          onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
          onSetLightMode={(m) => engineRef.current?.setLightMode(m)}
          onSetHighBeamFlash={(a) => engineRef.current?.setHighBeamFlash(a)}
          onToggleCabinLight={() => engineRef.current?.toggleCabinLight()}
          onToggleWipers={() => engineRef.current?.toggleWipers()}
          onSetWiperMode={(m) => engineRef.current?.setWiperMode(m)}
          onSetHorn={(a) => engineRef.current?.setHorn(a)}
          onToggleManualGear={() => engineRef.current?.toggleManualGear()}
          onShiftGear={(d) => engineRef.current?.shiftGear(d)}
          onSetGear={(g) => engineRef.current?.setGear(g)}
          onSetAutoDrive={(m) => engineRef.current?.setAutoDrive(m)}
          onToggleAirBrake={() => engineRef.current?.toggleAirBrake()}
          onToggleNavVoice={() => engineRef.current?.toggleNavVoice()}
          onCycleTime={handleCycleTime}
          onCycleWeather={handleCycleWeather}
          onCycleTraffic={handleCycleTraffic}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onOpenMap={openMap}
          onOpenGarage={() => openMode('garage')}
          onOpenRoom={() => setRoomOpen(true)}
          onOpenMiniGame={() => setMiniGameOpen(true)}
          onOpenMissions={() => setMissionsOpen(true)}
          onOpenCeklokIn={() => setCeklokMode('in')}
          onOpenCeklokOut={() => setCeklokMode('out')}
          onOpenPause={() => openMode('paused')}
          onResetRoad={() => engineRef.current?.resetBusOnRoad()}
          onToggleStarter={() => engineRef.current?.toggleEngineStarter()}
          onRefuel={() => engineRef.current?.refuelActiveBusFull()}
          onRepair={() => engineRef.current?.repairActiveBus()}
          onRest={(isRm) => engineRef.current?.restAndSleep(isRm)}
          onWheelSteer={handleWheelSteer}
          onToggleSteerMode={handleToggleSteerMode}
          onTouchControl={handleTouchControl}
        />
      )}

      {/* Interactive GPS Map Overlay */}
      {mode === 'playing' && mapOpen && mapData && (
        <GpsMapModal
          data={mapData}
          onSelectPoi={(idx) => {
            engineRef.current?.setGpsTarget(idx);
            refreshMapData();
            closeMap();
          }}
          onSwitchMission={(mission) => {
            engineRef.current?.switchMissionMode(mission);
            refreshMapData();
          }}
          onSwitchRoute={(routeId) => {
            engineRef.current?.switchRoute(routeId);
            refreshMapData();
          }}
          onClose={closeMap}
        />
      )}

      {/* Kantor Pool Ceklok In / Slip Gaji Modal */}
      {mode === 'playing' && ceklokMode && hud && (
        <CeklokModal
          mode={ceklokMode}
          piket={dailyPiket}
          hud={hud}
          driverName={save.driverName || 'Sopir Riau'}
          onConfirmIn={() => {
            engineRef.current?.ceklokInToday();
            setCeklokMode(null);
          }}
          onConfirmOut={() => {
            engineRef.current?.completeShiftAndNextDay();
            setCeklokMode(null);
          }}
          onClose={() => setCeklokMode(null)}
        />
      )}

      {/* Warung-style HP Misi & Rating PO Modal */}
      {(mode === 'playing' || mode === 'title') && missionsOpen && hud && (
        <MissionModal
          save={save}
          hud={hud}
          onClaim={(id) => engineRef.current?.claimMission(id) ?? { ok: false, message: 'Belum siap' }}
          onClose={() => setMissionsOpen(false)}
        />
      )}

      {/* Customizable Driver Room (Mes PO) inspired by KRL War */}
      {(mode === 'playing' || mode === 'title') && roomOpen && hud && (
        <DriverRoomModal
          hud={hud}
          save={save}
          onBuyItem={(id) => engineRef.current?.buyRoomItem(id) ?? { ok: false, message: 'Belum siap' }}
          onActivity={(a) => engineRef.current?.useRoomActivity(a) ?? { ok: false, message: 'Belum siap' }}
          onOpenMiniGame={() => {
            setRoomOpen(false);
            setMiniGameOpen(true);
          }}
          onClose={() => setRoomOpen(false)}
        />
      )}

      {/* Short Crew Mini-Games (Kembalian Tiket & Cek Angin) */}
      {(mode === 'playing' || mode === 'title') && miniGameOpen && hud && (
        <MiniGameModal
          missionMode={hud.missionMode}
          onReward={(rp, xp, relief, label) => engineRef.current?.rewardMiniGame(rp, xp, relief, label)}
          onClose={() => setMiniGameOpen(false)}
        />
      )}

      {/* 3D Garage & Modification Showcase */}
      {mode === 'garage' && (
        <GarageModal
          save={save}
          onPreviewBus={(id) => engineRef.current?.previewGarageBus(id)}
          onSelectOrBuy={(id) => engineRef.current?.selectOrBuyBus(id) ?? { ok: false, message: 'Belum siap' }}
          onModPatch={(id, patch, cost, label) =>
            engineRef.current?.applyBusModPatch(id, patch, cost, label) ?? { ok: false, message: 'Belum siap' }
          }
          onUpgradeTv={(id) => engineRef.current?.upgradeTv(id) ?? { ok: false, message: 'Belum siap' }}
          onUpgradeAc={(id) => engineRef.current?.upgradeAc(id) ?? { ok: false, message: 'Belum siap' }}
          onUpgradeEngine={(id) => engineRef.current?.upgradeEngine(id) ?? { ok: false, message: 'Belum siap' }}
          onSetHornMode={(id, hornMode) =>
            engineRef.current?.setHornMode(id, hornMode) ?? { ok: false, message: 'Belum siap' }
          }
          onRefuel={() => engineRef.current?.refuelActiveBusFull()}
          onRepair={() => engineRef.current?.repairActiveBus()}
          onClose={() => openMode(prevModeRef.current === 'garage' ? 'title' : prevModeRef.current)}
        />
      )}

      {/* Pause & Settings Overlay */}
      {mode === 'paused' && hud && (
        <PauseModal
          hud={hud}
          save={save}
          muted={save.preferences.muted}
          onResume={() => openMode('playing')}
          onOpenGarage={() => openMode('garage')}
          onSwitchMission={(mission) => {
            engineRef.current?.switchMissionMode(mission);
          }}
          onSwitchRoute={(routeId) => {
            engineRef.current?.switchRoute(routeId);
          }}
          onSteerMode={(steerMode) => engineRef.current?.setSteerMode(steerMode)}
          onTimePreset={(p) => engineRef.current?.setTimePreset(p)}
          onWeather={(w) => engineRef.current?.setWeather(w)}
          onTrafficMode={(t) => engineRef.current?.setTrafficMode(t)}
          onToggleManual={() => engineRef.current?.toggleManualGear()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onResetRoad={() => engineRef.current?.resetBusOnRoad()}
          onResetProgress={() => engineRef.current?.resetProgress()}
        />
      )}
      <OfflineIndicator />
    </div>
  );
}
