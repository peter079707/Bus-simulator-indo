import {
  ArrowLeft,
  ArrowRight,
  CloudRain,
  Coffee,
  DoorOpen,
  Flame,
  Fuel,
  Lightbulb,
  Navigation,
  Thermometer,
  TriangleAlert,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface SpeedometerProps {
  hud: HudSnapshot;
}

export function Speedometer({ hud }: SpeedometerProps) {
  const maxSpeed = 110;
  const speedClamped = Math.min(maxSpeed, Math.max(0, hud.speedKmh));
  const speedDeg = -130 + (speedClamped / maxSpeed) * 260;
  const rpmClamped = Math.min(1, Math.max(0, hud.rpmRatio));
  const rpmCircumference = 2 * Math.PI * 56;
  const rpmArcLen = rpmCircumference * 0.62;
  const rpmOffset = rpmArcLen * (1 - rpmClamped);

  const leftSignalOn = (hud.blinker === 'left' || hud.blinker === 'hazard') && hud.blinkerOn;
  const rightSignalOn = (hud.blinker === 'right' || hud.blinker === 'hazard') && hud.blinkerOn;
  const lowAir = hud.airPressure <= 28;
  const lowFuel = hud.fuelPct <= 18;
  const lowEnergy = hud.driverEnergy <= 25;
  const highStress = hud.driverStress >= 68;
  const repairBearingDeg = (-hud.nearestRepairBearingRad * 180) / Math.PI;
  const ticks = [0, 20, 40, 60, 80, 100];

  return (
    <div className="flex w-[262px] flex-col gap-1.5 rounded-xl border border-white/15 bg-[#0b1118]/92 px-3 py-2.5 shadow-2xl">
      {/* Damage warning redirecting player to nearest SPBU/Bengkel! */}
      {hud.damageAlert && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-400/50 bg-red-950/90 px-2.5 py-1 text-[10px] font-semibold text-red-200">
          <div className="flex items-center gap-1 truncate">
            <Wrench size={12} className="shrink-0 text-red-300" />
            <span className="truncate">Rusak: {hud.damageSummary}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1 font-mono-num text-amber-300">
            <Navigation size={11} style={{ transform: `rotate(${repairBearingDeg}deg)` }} />
            <span>{hud.nearestRepairDist}m</span>
          </div>
        </div>
      )}

      {/* Top indicators */}
      <div className="flex items-center justify-between px-1">
        <ArrowLeft size={15} strokeWidth={2.5} className={leftSignalOn ? 'text-amber-400' : 'text-white/20'} />
        <div className="flex items-center gap-1.5 text-[10px] font-medium">
          <span
            className={`flex items-center gap-0.5 ${
              hud.highBeamFlash || hud.lightMode === 'high'
                ? 'font-bold text-white'
                : hud.lightMode === 'low'
                ? 'text-sky-300'
                : hud.lightMode === 'parking'
                ? 'text-amber-300'
                : 'text-white/20'
            }`}
            title="Mode Lampu"
          >
            <Lightbulb size={12} />
            {(hud.highBeamFlash || hud.lightMode === 'high') && <span className="text-[8px]">HI</span>}
            {!hud.highBeamFlash && hud.lightMode === 'parking' && <span className="text-[8px]">KT</span>}
          </span>
          <span
            className={`flex items-center gap-0.5 ${hud.wiperMode !== 'off' ? 'text-sky-300' : 'text-white/20'}`}
            title="Mode Wiper"
          >
            <CloudRain size={12} />
            {hud.wiperMode !== 'off' && (
              <span className="text-[8px] font-bold">
                {hud.wiperMode === 'int' ? 'I' : hud.wiperMode === 'low' ? 'L' : 'H'}
              </span>
            )}
          </span>
          <DoorOpen size={12} className={hud.doorsOpen ? 'text-amber-400' : 'text-white/20'} />
          <TriangleAlert size={12} className={hud.blinker === 'hazard' && hud.blinkerOn ? 'text-amber-400' : 'text-white/20'} />
          <span
            className={hud.airBrake ? 'rounded bg-red-600/80 px-1 text-[9px] font-black text-white' : 'text-white/20 font-bold'}
            title="Rem Angin Parkir"
          >
            P
          </span>
          <span
            className={hud.retarderLevel > 0 ? 'rounded bg-orange-500/30 px-1 text-[9px] font-bold text-amber-300' : 'text-white/20'}
            title="Retarder"
          >
            {hud.retarderLevel > 0 ? `R${hud.retarderLevel}` : 'RET'}
          </span>
          {hud.reverseAlert && (
            <span className="animate-pulse rounded bg-amber-500 px-1 text-[8px] font-black text-slate-950">REV</span>
          )}
        </div>
        <ArrowRight size={15} strokeWidth={2.5} className={rightSignalOn ? 'text-amber-400' : 'text-white/20'} />
      </div>

      {/* Main gauge + health telemetry */}
      <div className="flex items-center gap-2.5">
        <div className="relative h-[126px] w-[126px] shrink-0">
          <svg viewBox="0 0 160 160" className="h-full w-full">
            <circle cx="80" cy="80" r="74" fill="#0d141d" stroke="rgba(255,255,255,0.14)" strokeWidth="2" />
            <circle
              cx="80"
              cy="80"
              r="56"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="5"
              strokeDasharray={`${rpmArcLen} ${rpmCircumference}`}
              transform="rotate(158 80 80)"
              strokeLinecap="round"
            />
            <circle
              cx="80"
              cy="80"
              r="56"
              fill="none"
              stroke={
                hud.isRegen ? '#22c55e' : hud.fuelType === 'electric' ? '#38bdf8' : rpmClamped > 0.85 ? '#ef4444' : '#f59e0b'
              }
              strokeWidth="5"
              strokeDasharray={`${rpmArcLen} ${rpmCircumference}`}
              strokeDashoffset={rpmOffset}
              transform="rotate(158 80 80)"
              strokeLinecap="round"
            />
            {ticks.map((t) => {
              const deg = -130 + (t / maxSpeed) * 260;
              const rad = ((deg - 90) * Math.PI) / 180;
              return (
                <g key={t}>
                  <line
                    x1={80 + Math.cos(rad) * 62}
                    y1={80 + Math.sin(rad) * 62}
                    x2={80 + Math.cos(rad) * 70}
                    y2={80 + Math.sin(rad) * 70}
                    stroke={t >= 80 ? '#ef4444' : 'rgba(248,250,252,0.8)'}
                    strokeWidth={2.2}
                  />
                  <text
                    x={80 + Math.cos(rad) * 47}
                    y={80 + Math.sin(rad) * 47 + 3}
                    textAnchor="middle"
                    fill={t >= 80 ? '#fca5a5' : 'rgba(248,250,252,0.78)'}
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {t}
                  </text>
                </g>
              );
            })}
            <g transform={`rotate(${speedDeg} 80 80)`}>
              <polygon points="78.2,86 81.8,86 80.5,22 79.5,22" fill="#f59e0b" />
            </g>
            <circle cx="80" cy="80" r="8" fill="#1e293b" stroke="#f59e0b" strokeWidth="2" />
          </svg>
          <div className="pointer-events-none absolute inset-x-0 bottom-[18px] flex flex-col items-center leading-none">
            <span className="font-mono-num text-[20px] font-bold text-white">{hud.speedKmh}</span>
            <span className="text-[9px] text-slate-400">km/j</span>
          </div>
        </div>

        {/* Right telemetry bars */}
        <div className="flex flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between border-b border-white/10 pb-1">
            <span className="text-[10px] font-medium text-slate-400">
              {hud.manualGear ? 'Manual' : 'Matik'}
            </span>
            <span className="font-display text-[26px] font-bold leading-none text-amber-400">
              {hud.gearLabel}
            </span>
          </div>

          <GaugeBar
            icon={<Wind size={10} className={lowAir ? 'text-red-400' : 'text-sky-300'} />}
            label="Angin"
            valueText={`${hud.airBar.toFixed(1)} bar`}
            pct={hud.airPressure}
            barClass={lowAir ? 'bg-red-500' : 'bg-sky-400'}
          />

          <GaugeBar
            icon={
              hud.fuelType === 'electric' ? (
                <Zap size={10} className="text-emerald-400" />
              ) : (
                <Fuel size={10} className={lowFuel ? 'text-red-400' : 'text-amber-400'} />
              )
            }
            label={hud.fuelType === 'electric' ? 'Baterai' : 'BBM'}
            valueText={`${hud.fuelPct}%`}
            pct={hud.fuelPct}
            barClass={lowFuel ? 'bg-red-500' : hud.fuelType === 'electric' ? 'bg-emerald-400' : 'bg-amber-400'}
          />

          <GaugeBar
            icon={<Thermometer size={10} className={hud.engineTempC > 102 ? 'text-red-400' : 'text-slate-400'} />}
            label={`Mesin ${hud.engineTempC}°`}
            valueText={`${hud.engineHealth}%`}
            pct={hud.engineHealth}
            barClass={hud.engineHealth < 50 ? 'bg-red-500' : 'bg-emerald-400'}
          />

          <GaugeBar
            icon={<Coffee size={10} className={lowEnergy ? 'text-red-400' : 'text-orange-300'} />}
            label="Energi"
            valueText={`${hud.driverEnergy}%`}
            pct={hud.driverEnergy}
            barClass={lowEnergy ? 'bg-red-500' : 'bg-orange-400'}
          />

          <GaugeBar
            icon={<Flame size={10} className={highStress ? 'text-rose-400' : hud.driverStress < 28 ? 'text-emerald-400' : 'text-amber-300'} />}
            label="Stres"
            valueText={`${hud.driverStress}%`}
            pct={hud.driverStress}
            barClass={highStress ? 'bg-rose-500' : hud.driverStress < 28 ? 'bg-emerald-400' : 'bg-amber-400'}
          />
        </div>
      </div>

      {/* Compact health summary footer */}
      <div className="flex items-center justify-between border-t border-white/10 pt-1 text-[10px] font-mono-num text-slate-300">
        <span>Rem <strong className={hud.brakeHealth < 50 ? 'text-red-400' : 'text-white'}>{hud.brakeHealth}%</strong></span>
        <span>Bodi <strong className={hud.bodyHealth < 50 ? 'text-red-400' : 'text-white'}>{hud.bodyHealth}%</strong></span>
        <span>Elev {hud.elevationM}m</span>
      </div>
    </div>
  );
}

function GaugeBar({
  icon,
  label,
  valueText,
  pct,
  barClass,
}: {
  icon: React.ReactNode;
  label: string;
  valueText: string;
  pct: number;
  barClass: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between text-[9px]">
        <span className="flex items-center gap-1 text-slate-300">{icon}{label}</span>
        <span className="font-mono-num font-semibold text-slate-100">{valueText}</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div className={`h-full transition-all duration-150 ${barClass}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}
