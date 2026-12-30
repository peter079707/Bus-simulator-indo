import { useState } from 'react';
import {
  BedDouble,
  Check,
  Coffee,
  Flame,
  Gamepad2,
  Home,
  ShoppingBag,
  Tv,
  Wind,
  X,
} from 'lucide-react';
import { formatRp, formatSaldo, ROOM_ITEMS, type HudSnapshot, type RoomItemId, type SaveData } from '../game/types';

interface DriverRoomModalProps {
  hud: HudSnapshot;
  save: SaveData;
  onBuyItem: (id: RoomItemId) => { ok: boolean; message: string };
  onActivity: (action: 'coffee' | 'sleep' | 'tv') => { ok: boolean; message: string };
  onOpenMiniGame: () => void;
  onClose: () => void;
}

export function DriverRoomModal({
  hud,
  save,
  onBuyItem,
  onActivity,
  onOpenMiniGame,
  onClose,
}: DriverRoomModalProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const owned = save.roomItems ?? [];
  const has = (id: RoomItemId) => owned.includes(id);

  const handleAct = (action: 'coffee' | 'sleep' | 'tv') => {
    const res = onActivity(action);
    setFeedback(res.message);
  };

  const handleBuy = (id: RoomItemId) => {
    const res = onBuyItem(id);
    setFeedback(res.message);
  };

  const stressColor =
    hud.driverStress >= 68
      ? 'text-rose-400'
      : hud.driverStress < 28
      ? 'text-emerald-400'
      : 'text-amber-300';

  const stressBar =
    hud.driverStress >= 68
      ? 'bg-rose-500'
      : hud.driverStress < 28
      ? 'bg-emerald-400'
      : 'bg-amber-400';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-4">
      <div className="hud-scroll flex max-h-[92vh] w-full max-w-3xl flex-col gap-4 overflow-y-auto rounded-2xl border border-amber-400/25 bg-[#10151d] p-4 shadow-2xl sm:p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
              <Home size={20} />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold leading-none text-white sm:text-3xl">
                Kamar Sopir (Mes PO)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400 font-mono-num">
                Saldo:{' '}
                <span className={`font-bold ${save.cheatUnlimitedMoney ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {formatSaldo(save.money, save.cheatUnlimitedMoney)}
                </span>{' '}
                ·{' '}
                {owned.length}/{ROOM_ITEMS.length} Fasilitas Terpasang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Kamar Sopir"
            className="cursor-pointer rounded-lg border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Live Driver Condition + Cozy Room Visual Preview */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          {/* Illustrated cozy room diorama reacting to owned upgrades */}
          <div className="relative overflow-hidden rounded-xl border border-amber-200/15 bg-[#1a1512] md:col-span-3">
            <svg viewBox="0 0 420 205" className="block h-full w-full">
              {/* Warm wall & floor */}
              <rect x="0" y="0" width="420" height="145" fill="#2c2420" />
              <rect x="0" y="145" width="420" height="60" fill="#1b1411" />
              <line x1="0" y1="145" x2="420" y2="145" stroke="#47372c" strokeWidth="3" />

              {/* Window showing time of day */}
              <rect x="20" y="22" width="84" height="68" rx="4" fill="#152336" stroke="#5b4636" strokeWidth="4" />
              <rect x="26" y="28" width="72" height="56" fill={hud.clockHour >= 6 && hud.clockHour < 18 ? '#3b7ea1' : '#0f172a'} />
              <circle cx="76" cy="46" r="9" fill={hud.clockHour >= 6 && hud.clockHour < 18 ? '#fbbf24' : '#e2e8f0'} opacity="0.9" />
              <line x1="62" y1="22" x2="62" y2="90" stroke="#5b4636" strokeWidth="2.5" />
              <line x1="20" y1="56" x2="104" y2="56" stroke="#5b4636" strokeWidth="2.5" />

              {/* Poster Lintas Riau */}
              {has('poster_riau') ? (
                <g>
                  <rect x="128" y="26" width="66" height="48" rx="3" fill="#0f291e" stroke="#f59e0b" strokeWidth="2" />
                  <path d="M138 62 Q158 34 184 52" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="138" cy="62" r="3" fill="#fbbf24" />
                  <circle cx="184" cy="52" r="3" fill="#38bdf8" />
                  <text x="161" y="42" textAnchor="middle" fill="#fef3c7" fontSize="6.5" fontWeight="700">RIAU</text>
                </g>
              ) : (
                <rect x="132" y="30" width="58" height="40" rx="2" fill="none" stroke="#463830" strokeDasharray="3 3" strokeWidth="1.5" />
              )}

              {/* AC Inverter vs simple fan */}
              {has('ac_room') ? (
                <g>
                  <rect x="260" y="16" width="96" height="28" rx="5" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.5" />
                  <line x1="268" y1="36" x2="348" y2="36" stroke="#38bdf8" strokeWidth="2" />
                  <circle cx="344" cy="24" r="2.2" fill="#22c55e" />
                  <path d="M278 48 Q272 60 280 70" fill="none" stroke="#7dd3fc" strokeWidth="1.5" opacity="0.7" />
                  <path d="M308 48 Q302 62 310 72" fill="none" stroke="#7dd3fc" strokeWidth="1.5" opacity="0.7" />
                  <path d="M336 48 Q330 60 338 70" fill="none" stroke="#7dd3fc" strokeWidth="1.5" opacity="0.7" />
                </g>
              ) : (
                <g>
                  <rect x="292" y="96" width="16" height="50" fill="#475569" />
                  <circle cx="300" cy="84" r="18" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
                  <circle cx="300" cy="84" r="4" fill="#94a3b8" />
                </g>
              )}

              {/* Bed (Basic foam vs Springbed) */}
              <rect x="24" y="128" width="182" height="36" rx="4" fill="#5c3d2e" />
              <rect
                x="28"
                y="112"
                width="174"
                height="26"
                rx="5"
                fill={has('springbed') ? '#1e3a5f' : '#4b5563'}
                stroke={has('springbed') ? '#60a5fa' : '#6b7280'}
                strokeWidth="1.5"
              />
              <rect x="34" y="102" width="44" height="16" rx="6" fill={has('springbed') ? '#f8fafc' : '#cbd5e1'} />
              <rect x="86" y="114" width="110" height="22" rx="4" fill={has('springbed') ? '#f59e0b' : '#334155'} opacity={has('springbed') ? 0.85 : 0.7} />

              {/* Side Desk + TV + Coffee + Bus Miniature */}
              <rect x="238" y="116" width="162" height="12" rx="2" fill="#6d4c3d" />
              <rect x="248" y="128" width="10" height="44" fill="#4e342e" />
              <rect x="380" y="128" width="10" height="44" fill="#4e342e" />

              {has('smart_tv') && (
                <g>
                  <rect x="272" y="64" width="84" height="46" rx="4" fill="#0f172a" stroke="#334155" strokeWidth="2.5" />
                  <rect x="277" y="69" width="74" height="36" fill="#0ea5e9" opacity="0.28" />
                  <rect x="308" y="110" width="12" height="6" fill="#475569" />
                  <text x="314" y="90" textAnchor="middle" fill="#e0f2fe" fontSize="8" fontWeight="700">RIAU TV</text>
                </g>
              )}

              {has('coffee_bar') && (
                <g>
                  <rect x="248" y="94" width="16" height="22" rx="3" fill="#dc2626" />
                  <rect x="246" y="90" width="20" height="5" rx="2" fill="#991b1b" />
                  <rect x="366" y="102" width="12" height="14" rx="2" fill="#f8fafc" />
                  <path d="M370 98 Q372 93 370 89" fill="none" stroke="#e2e8f0" strokeWidth="1.2" opacity="0.7" />
                </g>
              )}

              {has('miniature') && (
                <g>
                  <rect x="330" y="104" width="28" height="11" rx="2" fill="#f59e0b" />
                  <rect x="333" y="106" width="22" height="4" fill="#1e293b" />
                  <circle cx="336" cy="116" r="2.2" fill="#0f172a" />
                  <circle cx="352" cy="116" r="2.2" fill="#0f172a" />
                </g>
              )}
            </svg>
            <div className="flex items-center justify-between border-t border-white/10 bg-black/40 px-3 py-1.5 text-[10px] text-slate-300">
              <span>{has('ac_room') ? 'Kamar Sejuk Ber-AC' : 'Kamar Standar PO'}</span>
              <span>{has('springbed') ? 'Springbed' : 'Kasur Busa'}</span>
            </div>
          </div>

          {/* Driver Condition & Quick Rest Actions */}
          <div className="flex flex-col justify-between gap-2.5 md:col-span-2">
            <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-slate-300">
                    <Coffee size={13} className="text-orange-300" />
                    Energi Fisik
                  </span>
                  <span className="font-mono-num font-bold text-white">{hud.driverEnergy}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all ${hud.driverEnergy <= 25 ? 'bg-red-500' : 'bg-orange-400'}`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.driverEnergy))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-slate-300">
                    <Flame size={13} className={stressColor} />
                    Stres / Burnout
                  </span>
                  <span className={`font-mono-num font-bold ${stressColor}`}>{hud.driverStress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all ${stressBar}`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.driverStress))}%` }}
                  />
                </div>
                <p className="mt-1 text-[10px] text-slate-400">
                  {hud.driverStress < 28
                    ? 'Tenang! Bonus Sopir Tenang aktif di halte.'
                    : hud.driverStress >= 68
                    ? 'Burnout tinggi! Segera ngopi atau tidur.'
                    : 'Jaga tempo & AC agar stres tetap rendah.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => handleAct('coffee')}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/25"
              >
                <span className="flex items-center gap-1.5">
                  <Coffee size={14} className="text-amber-300" />
                  Ngopi & Santai
                </span>
                <span className="font-mono-num text-[10px] text-amber-300">
                  {has('coffee_bar') ? 'GRATIS' : 'Rp 12.000'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleAct('sleep')}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-100 hover:bg-sky-500/25"
              >
                <span className="flex items-center gap-1.5">
                  <BedDouble size={14} className="text-sky-300" />
                  Tidur & Pulih Total
                </span>
                <span className="font-mono-num text-[10px] text-sky-300">+{has('springbed') ? '3.5' : '4.5'} jam</span>
              </button>

              <button
                type="button"
                onClick={() => handleAct('tv')}
                className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold ${
                  has('smart_tv')
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100 hover:bg-emerald-500/25'
                    : 'border-white/10 bg-white/[0.03] text-slate-400'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Tv size={14} className={has('smart_tv') ? 'text-emerald-300' : 'text-slate-500'} />
                  Santai Nonton TV
                </span>
                <span className="font-mono-num text-[10px]">
                  {has('smart_tv') ? '−45% Stres' : 'Terkunci'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenMiniGame}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-violet-400/45 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/25"
              >
                <span className="flex items-center gap-1.5">
                  <Gamepad2 size={14} className="text-violet-300" />
                  Main Mini-Game Sopir
                </span>
                <span className="font-mono-num text-[10px] text-violet-200">+Rp & −Stres</span>
              </button>
            </div>
          </div>
        </div>

        {feedback && (
          <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/70 px-3 py-1.5 text-center text-xs font-semibold text-emerald-200">
            {feedback}
          </div>
        )}

        {/* Room Shop / Customization */}
        <div className="border-t border-white/10 pt-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <ShoppingBag size={13} className="text-amber-400" />
            <span>Kustomisasi & Belanja Fasilitas Kamar</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ROOM_ITEMS.map((item) => {
              const isOwned = has(item.id);
              const affordable = save.cheatUnlimitedMoney === true || save.money >= item.cost;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-2 rounded-xl border p-2.5 ${
                    isOwned
                      ? 'border-emerald-400/40 bg-emerald-500/10'
                      : 'border-white/10 bg-white/[0.03]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{item.name}</span>
                      {item.id === 'ac_room' && <Wind size={13} className="text-sky-300" />}
                    </div>
                    <p className="mt-0.5 text-[10px] leading-snug text-slate-400">{item.desc}</p>
                    <p className="mt-1 text-[10px] font-semibold text-amber-300">{item.effectLabel}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isOwned}
                    onClick={() => handleBuy(item.id)}
                    className={`flex w-full items-center justify-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      isOwned
                        ? 'cursor-default border-emerald-400/30 bg-emerald-500/20 text-emerald-200'
                        : affordable
                        ? 'cursor-pointer border-amber-400/60 bg-amber-500/25 text-amber-100 hover:bg-amber-500/40'
                        : 'cursor-pointer border-white/10 bg-white/[0.04] text-slate-400'
                    }`}
                  >
                    {isOwned ? (
                      <>
                        <Check size={12} />
                        <span>Terpasang</span>
                      </>
                    ) : (
                      <span className="font-mono-num">{formatRp(item.cost)}</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
