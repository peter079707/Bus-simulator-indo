import { useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Gift,
  MessageCircle,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { evaluateMissions, getRatingFareMultiplier } from '../game/missions';
import { formatRp, type HudSnapshot, type SaveData } from '../game/types';

interface MissionModalProps {
  save: SaveData;
  hud: HudSnapshot;
  onClaim: (id: string) => { ok: boolean; message: string };
  onClose: () => void;
}

export function MissionModal({ save, hud, onClaim, onClose }: MissionModalProps) {
  const [tab, setTab] = useState<'daily' | 'story'>('daily');
  const [feedback, setFeedback] = useState<string | null>(null);

  const allMissions = evaluateMissions(save, {
    safetyScore: hud.safetyScore,
    bodyHealth: hud.bodyHealth,
    routeTitle: hud.routeTitle,
  });

  const dailyList = allMissions.filter((m) => m.kind === 'daily');
  const storyList = allMissions.filter((m) => m.kind === 'story');
  const shown = tab === 'daily' ? dailyList : storyList;
  const dailyClaimable = dailyList.filter((m) => m.claimable).length;
  const storyClaimable = storyList.filter((m) => m.claimable).length;
  const fareMult = getRatingFareMultiplier(save.poRating);
  const fullStars = Math.round(save.poRating);

  const handleClaim = (id: string) => {
    const res = onClaim(id);
    setFeedback(res.message);
    window.setTimeout(() => setFeedback(null), 2600);
  };

  const formatMetric = (val: number, unit: string) => {
    if (unit === 'Rp') return formatRp(val);
    if (unit === '★') return `${val.toFixed(1)}★`;
    return `${val} ${unit}`;
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1118]/98 shadow-2xl">
        {/* Phone Inbox Header */}
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0d3b2e]/70 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/20 text-emerald-300">
              <MessageCircle size={20} />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-white">HP Misi &amp; Pesan Masuk</h2>
              <p className="text-xs text-emerald-100/80">
                Hari ke-{save.shiftDay} · Reputasi &amp; Target PO Riau
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/25 text-slate-200 hover:bg-black/40"
          >
            <X size={16} />
          </button>
        </div>

        {/* Warung-style Customer Star Rating Card */}
        <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-5 py-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Rating Kepuasan Penumpang
            </div>
            <div className="mt-0.5 flex items-center gap-1.5">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    size={15}
                    className={n <= fullStars ? 'fill-amber-400 text-amber-400' : 'text-slate-600'}
                  />
                ))}
              </div>
              <span className="font-mono-num text-sm font-bold text-amber-300">
                {save.poRating.toFixed(1)}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-slate-400">Bonus Tarif Penumpang</div>
            <div className="font-mono-num text-sm font-bold text-emerald-300">
              ×{fareMult.toFixed(2)} ({fareMult >= 1 ? '+' : ''}
              {Math.round((fareMult - 1) * 100)}%)
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold transition-colors ${
              tab === 'daily'
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
            }`}
          >
            <ClipboardList size={14} />
            <span>Misi Harian</span>
            {dailyClaimable > 0 && (
              <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-slate-950">
                {dailyClaimable}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('story')}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold transition-colors ${
              tab === 'story'
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10'
            }`}
          >
            <Sparkles size={14} />
            <span>Pesan Cerita</span>
            {storyClaimable > 0 && (
              <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 font-mono-num text-[10px] font-black text-slate-950">
                {storyClaimable}
              </span>
            )}
          </button>
        </div>

        {/* Feedback Toast */}
        {feedback && (
          <div className="mx-5 mt-3 rounded-lg border border-emerald-400/50 bg-emerald-950/90 px-3 py-2 text-xs font-semibold text-emerald-200">
            {feedback}
          </div>
        )}

        {/* Mission / Chat Cards */}
        <div className="hud-scroll flex-1 space-y-3 overflow-y-auto p-5">
          {shown.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl border p-3.5 transition-colors ${
                m.claimable
                  ? 'border-emerald-400/70 bg-emerald-500/[0.09]'
                  : m.claimed
                  ? 'border-white/10 bg-white/[0.02] opacity-75'
                  : 'border-white/12 bg-white/[0.04]'
              }`}
            >
              {/* Sender Header (WhatsApp style) */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: m.accentColor }}
                  />
                  <span className="text-xs font-bold text-white">{m.sender}</span>
                  <span className="text-[10px] text-slate-400">· {m.senderRole}</span>
                </div>
                {m.claimed && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                    <CheckCircle2 size={12} /> Selesai
                  </span>
                )}
              </div>

              {/* Message Bubble */}
              <div className="mt-2 rounded-lg rounded-tl-none border border-white/10 bg-black/35 px-3 py-2 text-xs leading-relaxed text-slate-200">
                <div className="mb-0.5 font-bold text-amber-200">{m.title}</div>
                {m.message}
              </div>

              {/* Progress Bar */}
              <div className="mt-2.5">
                <div className="mb-1 flex justify-between font-mono-num text-[11px]">
                  <span className="text-slate-300">
                    {formatMetric(m.current, m.unitLabel)} / {formatMetric(m.target, m.unitLabel)}
                  </span>
                  <span className="font-bold text-amber-300">{m.pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-black/60">
                  <div
                    className={`h-full transition-all duration-200 ${
                      m.claimed || m.claimable ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
              </div>

              {/* Rewards & Claim CTA */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px] font-semibold">
                  <span className="text-emerald-300">+{formatRp(m.rewardRp)}</span>
                  <span className="text-sky-300">+{m.rewardXp} XP</span>
                  <span className="text-amber-300">+{m.rewardRating.toFixed(2)}★</span>
                </div>

                {m.claimable && (
                  <button
                    type="button"
                    onClick={() => handleClaim(m.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-lg hover:bg-emerald-400"
                  >
                    <Gift size={14} />
                    <span>Klaim Hadiah</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
