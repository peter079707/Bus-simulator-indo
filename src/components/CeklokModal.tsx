import {
  BadgeCheck,
  Briefcase,
  Bus,
  CheckCircle2,
  Clock,
  Home,
  MapPin,
  ShieldCheck,
  Star,
  Sunset,
  Users,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react';
import { formatRp, type DailyPiketInfo, type HudSnapshot } from '../game/types';

interface CeklokModalProps {
  mode: 'in' | 'out' | 'close17';
  piket: DailyPiketInfo;
  hud: HudSnapshot;
  driverName: string;
  onConfirmIn: () => void;
  onConfirmOut: (dest?: 'title' | 'room' | 'garage') => void;
  onAcceptOvertime?: () => void;
  onClose: () => void;
}

function formatShiftHour(hour: number): string {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function CeklokModal({
  mode,
  piket,
  hud,
  driverName,
  onConfirmIn,
  onConfirmOut,
  onAcceptOvertime,
  onClose,
}: CeklokModalProps) {
  const safetyBonus = Math.round((hud.safetyScore / 100) * 65000);
  const totalPay = piket.baseSalaryRp + safetyBonus;
  const netToday = hud.sessionEarnings + totalPay - hud.sessionFines;
  const clockStr = formatShiftHour(hud.clockHour);
  const isClosing = mode === 'close17' || mode === 'out';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1118]/98 shadow-2xl">
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b border-white/10 px-5 py-4 ${
            mode === 'in'
              ? 'bg-amber-500/12'
              : mode === 'close17'
              ? 'bg-orange-500/14'
              : 'bg-emerald-500/12'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                mode === 'in'
                  ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                  : mode === 'close17'
                  ? 'border-orange-400/50 bg-orange-500/20 text-orange-300'
                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {mode === 'in' ? <Clock size={20} /> : mode === 'close17' ? <Sunset size={20} /> : <Wallet size={20} />}
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {mode === 'in'
                  ? 'Mesin Ceklok Kantor Pool'
                  : mode === 'close17'
                  ? 'Tutup Shift 17:00 WIB'
                  : 'Ceklok Out & Slip Gaji'}
              </h2>
              <p className="text-xs text-slate-300">
                Hari Kerja ke-{piket.day} · {piket.shiftLabel} · {driverName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="hud-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {mode === 'in' ? (
            <>
              {/* Clock Stamp */}
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                <div className="flex flex-col">
                  <span className="text-[11px] font-medium text-slate-400">Jam Mesin Absen</span>
                  <span className="font-mono-num text-2xl font-bold text-amber-300">{clockStr} WIB</span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-medium text-slate-400">Jam Tutup Shift</span>
                  <div className="font-mono-num text-sm font-semibold text-white">17:00 WIB</div>
                </div>
              </div>

              {/* Assigned Daily Route Card */}
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/[0.07] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
                    <Briefcase size={13} />
                    Penugasan Rute Hari Ini
                  </span>
                  <span className="rounded border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                    {piket.mode === 'akap' ? 'AKAP Lintas Riau' : 'Bus Kota Pekanbaru'}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-xl font-bold text-white">{piket.routeTitle}</h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  {piket.routeRegion} · {piket.routeSubtitle}
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
                  <div>
                    <div className="text-[10px] text-slate-400">Target Halte</div>
                    <div className="font-mono-num text-sm font-bold text-white">
                      {piket.stopsGoal} halte
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Jarak Rute</div>
                    <div className="font-mono-num text-sm font-bold text-sky-300">
                      {piket.realKm.toFixed(1)} km
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Gaji Pokok</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-300">
                      {formatRp(piket.baseSalaryRp)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Active NPC Colleagues Roster */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <Users size={14} className="text-sky-300" />
                    Rekan Piket di Jalan Hari Ini ({piket.colleagues.length} Bus NPC)
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {piket.colleagues.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                    >
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/20"
                        style={{ backgroundColor: `${c.accentHex}26`, color: c.accentHex }}
                      >
                        <Bus size={15} />
                      </div>
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="truncate text-xs font-bold text-white">{c.driverName}</div>
                        <div className="truncate text-[10px] text-slate-300">{c.poName}</div>
                        <div className="truncate text-[10px] text-slate-400">{c.routeTitle}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Shift Completed / 17:00 Closing Banner */}
              <div
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
                  mode === 'close17'
                    ? 'border-orange-400/45 bg-orange-500/12'
                    : 'border-emerald-400/40 bg-emerald-500/12'
                }`}
              >
                {mode === 'close17' ? (
                  <Sunset size={24} className="shrink-0 text-orange-300" />
                ) : (
                  <CheckCircle2 size={24} className="shrink-0 text-emerald-400" />
                )}
                <div>
                  <div className={`text-sm font-bold ${mode === 'close17' ? 'text-orange-200' : 'text-emerald-200'}`}>
                    {mode === 'close17'
                      ? `Jam ${clockStr} WIB — Waktunya Tutup Operasional!`
                      : `Target Piket Hari ke-${piket.day} Tercapai!`}
                  </div>
                  <div className="text-xs text-slate-300">
                    Rute: {piket.routeTitle} · Ceklok In {hud.ceklokTime || '06:30'} → Pulang {clockStr}
                  </div>
                </div>
              </div>

              {/* Daily Metrics */}
              <div className="grid grid-cols-4 gap-2">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-center">
                  <MapPin size={14} className="mx-auto text-amber-300" />
                  <div className="mt-1 font-mono-num text-sm font-bold text-white">
                    {hud.piketStopsDone}/{hud.piketStopsGoal}
                  </div>
                  <div className="text-[9.5px] text-slate-400">Halte</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-center">
                  <ShieldCheck size={14} className="mx-auto text-emerald-300" />
                  <div className="mt-1 font-mono-num text-sm font-bold text-emerald-300">
                    {hud.safetyScore}%
                  </div>
                  <div className="text-[9.5px] text-slate-400">Aman</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-center">
                  <Star size={14} className="mx-auto fill-amber-400 text-amber-400" />
                  <div className="mt-1 font-mono-num text-sm font-bold text-amber-300">
                    {hud.poRating.toFixed(1)}
                  </div>
                  <div className="text-[9.5px] text-slate-400">Rating</div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-center">
                  <Wallet size={14} className="mx-auto text-sky-300" />
                  <div className="mt-1 font-mono-num text-[11px] font-bold text-sky-300">
                    {formatRp(hud.sessionEarnings)}
                  </div>
                  <div className="text-[9.5px] text-slate-400">Tiket</div>
                </div>
              </div>

              {/* Warung-Simulator-Style Daily Closing Financial Recap */}
              <div className="space-y-2 rounded-xl border border-white/12 bg-white/[0.03] p-4 text-sm">
                <div className="flex justify-between text-slate-300">
                  <span>Ongkos Tiket Hari Ini</span>
                  <span className="font-mono-num font-semibold text-sky-300">
                    +{formatRp(hud.sessionEarnings)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Gaji Pokok Shift</span>
                  <span className="font-mono-num font-semibold text-white">
                    +{formatRp(piket.baseSalaryRp)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Bonus Keselamatan ({hud.safetyScore}%)</span>
                  <span className="font-mono-num font-semibold text-emerald-300">
                    +{formatRp(safetyBonus)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>Total Denda</span>
                  <span className="font-mono-num font-semibold text-red-400">
                    −{formatRp(hud.sessionFines)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold">
                  <span className="text-white">Gaji + Bonus Diterima</span>
                  <span className="font-mono-num text-amber-300">{formatRp(totalPay)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-400">
                  <span>Total Bersih Hari Ini</span>
                  <span className={`font-mono-num font-semibold ${netToday >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                    {formatRp(netToday)}
                  </span>
                </div>
                <div className="pt-1 text-[11px] text-slate-400">
                  +120 XP Karier · Stres sopir berkurang −18% · Besok mulai pukul 06:30 WIB.
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer CTAs */}
        <div className="border-t border-white/10 bg-black/25 px-5 py-3.5">
          {mode === 'in' ? (
            <button
              type="button"
              onClick={onConfirmIn}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg transition-all hover:bg-amber-400 active:scale-[0.99]"
            >
              <BadgeCheck size={18} />
              <span>Ceklok In &amp; Mulai Tugas Piket</span>
            </button>
          ) : isClosing ? (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onConfirmOut('room')}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg transition-all hover:bg-emerald-400 active:scale-[0.99]"
              >
                <Home size={17} />
                <span>Ceklok Pulang &amp; ke Mes PO (Hari ke-{piket.day + 1})</span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onConfirmOut('garage')}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2.5 text-xs font-bold text-sky-200 transition-colors hover:bg-sky-500/25"
                >
                  <Warehouse size={14} />
                  <span>Pulang &amp; ke Garasi</span>
                </button>
                {onAcceptOvertime ? (
                  <button
                    type="button"
                    onClick={onAcceptOvertime}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2.5 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-500/25"
                  >
                    <Clock size={14} />
                    <span>Lanjut Lembur</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onConfirmOut('title')}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-xs font-bold text-slate-200 transition-colors hover:bg-white/10"
                  >
                    <span>Selesai Hari</span>
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
