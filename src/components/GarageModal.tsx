import { useState } from 'react';
import {
  ArrowLeft,
  Bus,
  Check,
  Fan,
  Fuel,
  Lock,
  Music2,
  Palette,
  Play,
  Sparkles,
  Tv,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  BUS_SPECS,
  INTERIOR_COLORS,
  LIVERY_OPTIONS,
  MOD_PRICES,
  RIM_COLORS,
  createDefaultMod,
  formatRp,
  formatSaldo,
  type BusModState,
  type HornMode,
  type SaveData,
} from '../game/types';

interface GarageModalProps {
  save: SaveData;
  onPreviewBus: (busId: string) => void;
  onSelectOrBuy: (busId: string) => { ok: boolean; message: string };
  onModPatch: (busId: string, patch: Partial<BusModState>, cost: number, label: string) => { ok: boolean; message: string };
  onUpgradeTv: (busId: string) => { ok: boolean; message: string };
  onUpgradeAc: (busId: string) => { ok: boolean; message: string };
  onUpgradeEngine: (busId: string) => { ok: boolean; message: string };
  onSetHornMode: (busId: string, mode: HornMode) => { ok: boolean; message: string };
  onRefuel: () => void;
  onRepair: () => void;
  onClose: () => void;
}

type GarageTab = 'armada' | 'interior' | 'eksterior';

export function GarageModal({
  save,
  onPreviewBus,
  onSelectOrBuy,
  onModPatch,
  onUpgradeTv,
  onUpgradeAc,
  onUpgradeEngine,
  onSetHornMode,
  onRefuel,
  onRepair,
  onClose,
}: GarageModalProps) {
  const [selectedId, setSelectedId] = useState(save.activeBusId);
  const [tab, setTab] = useState<GarageTab>('armada');
  const [feedback, setFeedback] = useState('');

  const spec = BUS_SPECS.find((b) => b.id === selectedId) ?? BUS_SPECS[0];
  const owned = save.ownedBusIds.includes(spec.id);
  const isActive = save.activeBusId === spec.id;
  const mod = save.busMods[spec.id] ?? createDefaultMod(spec);
  const health = save.busHealth[spec.id] ?? { engine: 100, brakes: 100, body: 100, tempC: 84 };
  const fuelPct = Math.round(((save.busFuel[spec.id] ?? spec.fuelCapacity) / spec.fuelCapacity) * 100);

  const handleChoose = (id: string) => {
    setSelectedId(id);
    setFeedback('');
    onPreviewBus(id);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-4 md:p-5">
      {/* Top minimal bar keeping 3D bus center showcase open */}
      <div className="pointer-events-auto flex items-center justify-between gap-3">
        <button
          onClick={onClose}
          className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 bg-[#0b1118]/92 px-4 py-2 text-sm font-medium text-white hover:border-amber-400/60"
        >
          <ArrowLeft size={16} />
          <span>Kembali</span>
        </button>

        <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0b1118]/92 p-1 text-xs">
          <button
            onClick={() => setTab('armada')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${tab === 'armada' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}
          >
            <Bus size={14} /> Armada
          </button>
          <button
            onClick={() => setTab('interior')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${tab === 'interior' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}
          >
            <Tv size={14} /> Interior & TV
          </button>
          <button
            onClick={() => setTab('eksterior')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 font-medium ${tab === 'eksterior' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'}`}
          >
            <Palette size={14} /> Modif & Mesin
          </button>
        </div>

        <div className="rounded-lg border border-white/15 bg-[#0b1118]/92 px-4 py-2 text-sm font-mono-num">
          <span className={`font-bold ${save.cheatUnlimitedMoney ? 'text-emerald-400' : 'text-amber-400'}`}>
            {formatSaldo(save.money, save.cheatUnlimitedMoney)}
          </span>
        </div>
      </div>

      {/* Bottom docked customization studio */}
      <div className="pointer-events-auto mx-auto flex w-full max-w-5xl flex-col gap-3 rounded-xl border border-white/15 bg-[#0b1118]/94 p-4 shadow-2xl">
        {tab === 'armada' && (
          <>
            <div className="hud-scroll flex gap-2 overflow-x-auto pb-1">
              {BUS_SPECS.map((b) => {
                const isOwned = save.ownedBusIds.includes(b.id);
                const isSel = b.id === selectedId;
                return (
                  <button
                    key={b.id}
                    onClick={() => handleChoose(b.id)}
                    className={`flex min-w-[168px] shrink-0 cursor-pointer flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                      isSel
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold leading-tight">{b.name}</span>
                      {isOwned ? (
                        save.activeBusId === b.id ? <Check size={14} className="text-amber-400" /> : null
                      ) : (
                        <Lock size={13} className="text-slate-400" />
                      )}
                    </div>
                    <div className="mt-0.5 flex w-full items-center justify-between text-[11px] text-slate-400">
                      <span>{b.missionTag} · {b.defaultTransmission === 'manual' ? 'Manual' : 'Matik'}</span>
                      <span className="font-mono-num font-semibold text-amber-300">
                        {isOwned ? `${b.capacity} org` : formatRp(b.price)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-3 md:grid-cols-12 md:items-center">
              <div className="md:col-span-5">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>{spec.categoryLabel}</span>
                  <span>·</span>
                  <span>{spec.defaultTransmission === 'manual' ? 'Transmisi Non-Matik (Manual)' : 'Transmisi Matik'}</span>
                </div>
                <h2 className="font-display text-3xl font-bold text-white">{spec.name}</h2>
                <p className="mt-0.5 text-xs text-slate-300">{spec.description}</p>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 md:col-span-3">
                {Object.entries(spec.stats).map(([k, v]) => (
                  <div key={k} className="flex flex-col gap-0.5">
                    <div className="flex justify-between text-[10px] capitalize text-slate-300">
                      <span>{k}</span>
                      <span className="font-mono-num">{v}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full bg-amber-400" style={{ width: `${v}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2 md:col-span-4">
                <button
                  onClick={() => setFeedback(onSelectOrBuy(spec.id).message)}
                  className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Play size={15} fill="currentColor" />
                  <span>{isActive ? 'Siap Jalan' : owned ? 'Gunakan Armada' : `Beli ${formatRp(spec.price)}`}</span>
                </button>
                {isActive && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={onRefuel}
                      className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs font-mono-num hover:bg-white/10"
                    >
                      {spec.fuelType === 'electric' ? <Zap size={13} className="text-emerald-400" /> : <Fuel size={13} className="text-amber-400" />}
                      <span>BBM {fuelPct}%</span>
                    </button>
                    <button
                      onClick={onRepair}
                      className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-2 text-xs font-mono-num hover:bg-white/10"
                    >
                      <Wrench size={13} className={health.engine < 60 ? 'text-red-400' : 'text-sky-300'} />
                      <span>Mesin {Math.round(health.engine)}%</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'interior' && (
          <div className="flex flex-col gap-2">
            {!owned && (
              <div className="rounded-lg border border-amber-400/40 bg-amber-950/60 px-3 py-1.5 text-center text-xs font-medium text-amber-200">
                Beli armada {spec.name} di tab Armada terlebih dahulu untuk memodifikasi interior & multimedia.
              </div>
            )}
            <div className={`grid grid-cols-1 gap-4 md:grid-cols-3 ${!owned ? 'pointer-events-none opacity-55' : ''}`}>
            {/* Multimedia TV */}
            <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="flex items-center gap-1.5"><Tv size={16} className="text-sky-300" /> TV Kabin Multimedia</span>
                <span className="font-mono-num text-xs text-amber-400">Lv {mod.tvLevel}/2</span>
              </div>
              <p className="text-[11px] text-slate-400">Menambah layar LED di dalam kabin dan meningkatkan tarif penumpang.</p>
              <button
                disabled={mod.tvLevel >= 2}
                onClick={() => setFeedback(onUpgradeTv(spec.id).message)}
                className="mt-auto cursor-pointer rounded-lg bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 disabled:cursor-default disabled:opacity-50"
              >
                {mod.tvLevel >= 2 ? 'Maksimal (Dual TV)' : `Upgrade Lv ${mod.tvLevel + 1} · ${formatRp(MOD_PRICES.tv[mod.tvLevel + 1])}`}
              </button>
            </div>

            {/* AC System */}
            <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span className="flex items-center gap-1.5"><Fan size={16} className="text-emerald-300" /> Sistem AC Kabin</span>
                <span className="font-mono-num text-xs text-amber-400">Lv {mod.acLevel}/2</span>
              </div>
              <p className="text-[11px] text-slate-400">Kipas → AC Split → Thermo King. Tambah bonus kepuasan & ongkos.</p>
              <button
                disabled={mod.acLevel >= 2}
                onClick={() => setFeedback(onUpgradeAc(spec.id).message)}
                className="mt-auto cursor-pointer rounded-lg bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-default disabled:opacity-50"
              >
                {mod.acLevel >= 2 ? 'Maksimal (Thermo King)' : `Upgrade Lv ${mod.acLevel + 1} · ${formatRp(MOD_PRICES.ac[mod.acLevel + 1])}`}
              </button>
            </div>

            {/* Seat Interior Color & Horn */}
            <div className="flex flex-col gap-2.5 rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="text-xs font-semibold text-slate-200">Warna Jok & Interior</div>
              <div className="flex items-center gap-2">
                {INTERIOR_COLORS.map((ic) => (
                  <button
                    key={ic.id}
                    title={ic.name}
                    onClick={() => setFeedback(onModPatch(spec.id, { interiorHex: ic.hex }, mod.interiorHex === ic.hex ? 0 : MOD_PRICES.interiorPaint, `Jok ${ic.name}`).message)}
                    className={`h-6 w-6 cursor-pointer rounded-full border transition-transform hover:scale-110 ${mod.interiorHex === ic.hex ? 'border-white ring-2 ring-amber-400' : 'border-white/30'}`}
                    style={{ backgroundColor: ic.hex }}
                  />
                ))}
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Music2 size={14} className="text-amber-400" /> Klakson
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['standard', 'air', 'telolet'] as HornMode[]).map((hm) => (
                  <button
                    key={hm}
                    onClick={() => setFeedback(onSetHornMode(spec.id, hm).message)}
                    className={`cursor-pointer rounded-md border px-2 py-1.5 text-[11px] font-medium ${mod.hornMode === hm ? 'border-amber-400 bg-amber-500/20 text-amber-300' : 'border-white/10 bg-white/5 text-slate-300'}`}
                  >
                    {hm === 'telolet' ? 'Telolet' : hm === 'air' ? 'Air Horn' : 'Standar'}
                  </button>
                ))}
              </div>
            </div>
            </div>
          </div>
        )}

        {tab === 'eksterior' && (
          <div className="flex flex-col gap-2">
            {!owned && (
              <div className="rounded-lg border border-amber-400/40 bg-amber-950/60 px-3 py-1.5 text-center text-xs font-medium text-amber-200">
                Beli armada {spec.name} di tab Armada terlebih dahulu untuk memodifikasi bodi, velg & mesin.
              </div>
            )}
            <div className={`grid grid-cols-1 gap-4 md:grid-cols-3 ${!owned ? 'pointer-events-none opacity-55' : ''}`}>
            {/* Paint & Rims */}
            <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="text-xs font-semibold text-slate-200">Warna Bodi / Livery</div>
              <div className="flex flex-wrap gap-1.5">
                {LIVERY_OPTIONS.map((liv) => (
                  <button
                    key={liv.id}
                    title={liv.name}
                    onClick={() => setFeedback(onModPatch(spec.id, { liveryHex: liv.hex }, 0, `Cat ${liv.name}`).message)}
                    className={`h-6 w-6 cursor-pointer rounded-full border ${mod.liveryHex === liv.hex ? 'border-white ring-2 ring-amber-400' : 'border-white/30'}`}
                    style={{ backgroundColor: liv.hex }}
                  />
                ))}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-200">Warna Velg Racing</div>
              <div className="flex gap-1.5">
                {RIM_COLORS.map((rc) => (
                  <button
                    key={rc.id}
                    title={rc.name}
                    onClick={() => setFeedback(onModPatch(spec.id, { rimHex: rc.hex }, mod.rimHex === rc.hex ? 0 : MOD_PRICES.rimPaint, `Velg ${rc.name}`).message)}
                    className={`h-6 w-6 cursor-pointer rounded-full border ${mod.rimHex === rc.hex ? 'border-white ring-2 ring-amber-400' : 'border-white/30'}`}
                    style={{ backgroundColor: rc.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Accessories */}
            <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Sparkles size={14} className="text-amber-400" /> Aksesori Eksterior
              </div>
              <button
                onClick={() =>
                  setFeedback(
                    onModPatch(spec.id, { roofWing: !mod.roofWing }, mod.roofWing ? 0 : MOD_PRICES.roofWing, mod.roofWing ? 'Spoiler Dilepas' : 'Spoiler Atap').message,
                  )
                }
                className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold ${mod.roofWing ? 'border-amber-400 bg-amber-500/20 text-amber-300' : 'border-white/15 bg-white/5 text-slate-200'}`}
              >
                Spoiler Wing Atap: {mod.roofWing ? 'Terpasang' : `Pasang ${formatRp(MOD_PRICES.roofWing)}`}
              </button>
              <button
                onClick={() =>
                  setFeedback(
                    onModPatch(spec.id, { strobeLed: !mod.strobeLed }, mod.strobeLed ? 0 : MOD_PRICES.strobeLed, mod.strobeLed ? 'Strobo Mati' : 'Lampu Strobo LED').message,
                  )
                }
                className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold ${mod.strobeLed ? 'border-sky-400 bg-sky-500/20 text-sky-300' : 'border-white/15 bg-white/5 text-slate-200'}`}
              >
                Lampu Strobo LED: {mod.strobeLed ? 'Aktif' : `Pasang ${formatRp(MOD_PRICES.strobeLed)}`}
              </button>
            </div>

            {/* Engine Tuning */}
            <div className="flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span className="flex items-center gap-1.5"><Wrench size={14} className="text-amber-400" /> Upgrade Mesin</span>
                <span className="font-mono-num text-amber-400">Lv {mod.engineLevel}/2</span>
              </div>
              <p className="text-[11px] text-slate-400">Meningkatkan akselerasi tanjakan Kampar dan kecepatan puncak.</p>
              <button
                disabled={mod.engineLevel >= 2}
                onClick={() => setFeedback(onUpgradeEngine(spec.id).message)}
                className="mt-auto cursor-pointer rounded-lg bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-50"
              >
                {mod.engineLevel >= 2 ? 'Maksimal (Turbo Heavy-Duty)' : `Upgrade Lv ${mod.engineLevel + 1} · ${formatRp(MOD_PRICES.engine[mod.engineLevel + 1])}`}
              </button>
            </div>
            </div>
          </div>
        )}

        {feedback && <div className="text-center text-xs font-medium text-amber-300">{feedback}</div>}
      </div>
    </div>
  );
}
