import { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Gauge, Play, Ticket, Trophy, X } from 'lucide-react';
import { formatRp } from '../game/types';

interface MiniGameModalProps {
  missionMode: 'kota' | 'akap';
  onReward: (bonusRp: number, bonusXp: number, stressRelief: number, label: string) => void;
  onClose: () => void;
}

type ActiveGame = 'menu' | 'ticket' | 'air';

interface TicketRound {
  fare: number;
  paid: number;
  correctChange: number;
  options: number[];
  paxLabel: string;
}

const PAX_NAMES = ['Budi (Pekerja)', 'Siti (Mahasiswi)', 'Hendra (Pedagang)', 'Rina (Ibu RT)', 'Andi (Pelajar)', 'Pak Ahmad'];

function makeTicketRound(isAkap: boolean): TicketRound {
  const farePool = isAkap ? [55000, 65000, 75000, 85000] : [12000, 15000, 18000, 22000];
  const fare = farePool[Math.floor(Math.random() * farePool.length)];
  const paidPool = isAkap ? [100000, 150000] : [20000, 50000, 100000];
  const validPaid = paidPool.filter((p) => p >= fare);
  const paid = validPaid[Math.floor(Math.random() * validPaid.length)] ?? 100000;
  const correctChange = paid - fare;
  const distractors = new Set<number>([correctChange]);
  const step = isAkap ? 5000 : 1000;
  while (distractors.size < 4) {
    const delta = (Math.floor(Math.random() * 5) - 2) * step * (Math.random() > 0.5 ? 2 : 1);
    const val = Math.max(0, correctChange + delta);
    distractors.add(val);
  }
  const options = Array.from(distractors).sort(() => Math.random() - 0.5);
  return {
    fare,
    paid,
    correctChange,
    options,
    paxLabel: PAX_NAMES[Math.floor(Math.random() * PAX_NAMES.length)],
  };
}

export function MiniGameModal({ missionMode, onReward, onClose }: MiniGameModalProps) {
  const [game, setGame] = useState<ActiveGame>('menu');
  const [roundIdx, setRoundIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [ticket, setTicket] = useState<TicketRound>(() => makeTicketRound(missionMode === 'akap'));
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  // Air-pressure gauge pre-trip mini-game (hit green zone 7.5..9.0 bar)
  const [airPos, setAirPos] = useState(12); // 0..100
  const [airDir, setAirDir] = useState(1);
  const [airRunning, setAirRunning] = useState(false);
  const [airTries, setAirTries] = useState(0);

  useEffect(() => {
    if (game !== 'air' || !airRunning || done) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setAirPos((p) => {
        let next = p + airDir * dt * 88;
        if (next >= 100) {
          next = 100;
          setAirDir(-1);
        } else if (next <= 0) {
          next = 0;
          setAirDir(1);
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [game, airRunning, airDir, done]);

  const startTicket = () => {
    setGame('ticket');
    setRoundIdx(0);
    setScore(0);
    setDone(false);
    setResultMsg(null);
    setTicket(makeTicketRound(missionMode === 'akap'));
  };

  const answerTicket = (val: number) => {
    const correct = val === ticket.correctChange;
    const nextScore = score + (correct ? 1 : 0);
    setScore(nextScore);
    if (roundIdx + 1 >= 3) {
      setDone(true);
      const reward = nextScore * (missionMode === 'akap' ? 35000 : 18000) + (nextScore === 3 ? 20000 : 0);
      const relief = nextScore * 5;
      setResultMsg(`Skor ${nextScore}/3 · Bonus ${formatRp(reward)}`);
      if (reward > 0) {
        onReward(reward, 25 + nextScore * 15, relief, 'Mini-Game Kembalian');
      }
    } else {
      setRoundIdx((r) => r + 1);
      setTicket(makeTicketRound(missionMode === 'akap'));
    }
  };

  const startAir = () => {
    setGame('air');
    setAirTries(0);
    setScore(0);
    setDone(false);
    setResultMsg(null);
    setAirPos(12);
    setAirDir(1);
    setAirRunning(true);
  };

  const lockAirNeedle = () => {
    if (!airRunning) return;
    const bar = (airPos / 100) * 10;
    const hitGreen = bar >= 7.2 && bar <= 9.0;
    const nextScore = score + (hitGreen ? 1 : 0);
    const nextTries = airTries + 1;
    setScore(nextScore);
    setAirTries(nextTries);
    if (nextTries >= 3) {
      setAirRunning(false);
      setDone(true);
      const reward = nextScore * 22000 + (nextScore === 3 ? 25000 : 0);
      const relief = nextScore * 4 + 2;
      setResultMsg(`${nextScore}/3 Tepat di Zona Hijau (7.2–9.0 bar) · Bonus ${formatRp(reward)}`);
      if (reward > 0) {
        onReward(reward, 20 + nextScore * 12, relief, 'Cek Angin Sempurna');
      }
    } else {
      setAirPos(10 + Math.random() * 20);
      setAirDir(1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-violet-400/35 bg-[#0f1520] p-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Ticket size={18} className="text-violet-300" />
            <h3 className="font-display text-2xl font-bold leading-none text-white">Mini-Game Sopir Riau</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Mini-Game"
            className="cursor-pointer rounded-lg border border-white/15 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10"
          >
            <X size={16} />
          </button>
        </div>

        {game === 'menu' && (
          <div className="flex flex-col gap-2.5">
            <p className="text-xs text-slate-300">
              Selesaikan tantangan singkat khas kru bus untuk mendapat tambahan Rupiah, XP, dan menurunkan stres.
            </p>
            <button
              type="button"
              onClick={startTicket}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-amber-400/40 bg-amber-500/15 p-3 text-left transition-colors hover:bg-amber-500/25"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/25 text-amber-300">
                <Banknote size={20} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">Hitung Kembalian Tiket</div>
                <div className="text-[11px] text-slate-300">3 penumpang cepat · hadiah hingga Rp 125.000</div>
              </div>
              <Play size={16} className="text-amber-300" />
            </button>

            <button
              type="button"
              onClick={startAir}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-sky-400/40 bg-sky-500/15 p-3 text-left transition-colors hover:bg-sky-500/25"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/25 text-sky-300">
                <Gauge size={20} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold text-white">Cek Tekanan Rem Angin</div>
                <div className="text-[11px] text-slate-300">Hentikan jarum di zona hijau 7.2–9.0 bar</div>
              </div>
              <Play size={16} className="text-sky-300" />
            </button>
          </div>
        )}

        {game === 'ticket' && !done && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
              <span>Penumpang {roundIdx + 1}/3</span>
              <span className="text-amber-300">Skor: {score}</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/35 p-3 text-center">
              <div className="text-xs font-semibold text-sky-300">{ticket.paxLabel}</div>
              <div className="mt-2 flex items-center justify-around font-mono-num">
                <div>
                  <div className="text-[10px] text-slate-400">Tarif</div>
                  <div className="text-base font-bold text-white">{formatRp(ticket.fare)}</div>
                </div>
                <div className="text-slate-500">→</div>
                <div>
                  <div className="text-[10px] text-slate-400">Uang Bayar</div>
                  <div className="text-base font-bold text-emerald-300">{formatRp(ticket.paid)}</div>
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-300">Berapa uang kembaliannya?</div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ticket.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => answerTicket(opt)}
                  className="cursor-pointer rounded-xl border border-white/15 bg-white/[0.06] py-3 font-mono-num text-sm font-bold text-white hover:border-amber-400 hover:bg-amber-500/20"
                >
                  {formatRp(opt)}
                </button>
              ))}
            </div>
          </div>
        )}

        {game === 'air' && !done && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-400">
              <span>Percobaan {airTries + 1}/3</span>
              <span className="text-sky-300">Tepat: {score}</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/35 p-4">
              <div className="mb-2 flex justify-between font-mono-num text-xs text-slate-300">
                <span>0 bar</span>
                <span className="font-bold text-emerald-300">Zona Aman: 7.2–9.0 bar</span>
                <span>10 bar</span>
              </div>
              <div className="relative h-7 w-full overflow-hidden rounded-full border border-white/15 bg-slate-900">
                <div className="absolute inset-y-0 left-[72%] w-[18%] bg-emerald-500/55" />
                <div
                  className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-amber-300 shadow-lg"
                  style={{ left: `${airPos}%` }}
                />
              </div>
              <div className="mt-2 text-center font-mono-num text-lg font-bold text-white">
                {((airPos / 100) * 10).toFixed(1)} bar
              </div>
            </div>
            <button
              type="button"
              onClick={lockAirNeedle}
              className="cursor-pointer rounded-xl bg-sky-500 py-3 text-sm font-extrabold text-slate-950 hover:bg-sky-400 active:scale-[0.99]"
            >
              KUNCI TEKANAN!
            </button>
          </div>
        )}

        {done && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-emerald-400/35 bg-emerald-950/50 p-4 text-center">
            {score >= 2 ? <Trophy size={32} className="text-amber-300" /> : <CheckCircle2 size={32} className="text-emerald-300" />}
            <div className="text-sm font-bold text-white">{resultMsg}</div>
            <div className="flex w-full gap-2">
              <button
                type="button"
                onClick={() => setGame('menu')}
                className="flex-1 cursor-pointer rounded-xl border border-white/15 bg-white/10 py-2 text-xs font-semibold text-white hover:bg-white/20"
              >
                Main Lagi
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 cursor-pointer rounded-xl bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Kembali Menyetir
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
