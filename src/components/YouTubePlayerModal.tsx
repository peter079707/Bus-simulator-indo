import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ExternalLink,
  Maximize2,
  Minimize2,
  Music,
  Play,
  Search,
  Square,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';

export interface YouTubeTrack {
  id: string;
  title: string;
  subtitle?: string;
  embedUrl: string;
  watchUrl: string;
  kind: 'video' | 'playlist' | 'search';
}

const YT_FAV_KEY = 'trayek_riau_yt_favorites_v1';

const PRESET_CATEGORIES: { label: string; query: string; desc: string }[] = [
  { label: 'Lagu Melayu Riau', query: 'lagu melayu riau terbaru enak di dengar', desc: 'Nuansa Pekanbaru & Siak' },
  { label: 'Pop Indonesia Jalanan', query: 'lagu pop indonesia enak untuk perjalanan bus', desc: 'Santai sepanjang lintas' },
  { label: 'Dangdut Koplo Santai', query: 'dangdut koplo santai enak buat nyetir', desc: 'Semangat lintas Sumatera' },
  { label: 'Lagu Minang & Sumatera', query: 'lagu minang viral enak didengar', desc: 'Jalur Pekanbaru–Kampar–Sumbar' },
  { label: 'Tembang Kenangan 90an', query: 'tembang kenangan indonesia 90an nonstop', desc: 'Klasik sepanjang malam' },
  { label: 'Lo-Fi Malam Santai', query: 'lofi hip hop night drive relaxing music', desc: 'Adem saat hujan & malam' },
];

function parseYouTubeInput(raw: string): YouTubeTrack | null {
  const input = raw.trim();
  if (!input) return null;

  // Bare 11-character YouTube Video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) {
    return {
      id: `v:${input}`,
      title: `Video YouTube (${input})`,
      embedUrl: `https://www.youtube.com/embed/${input}?autoplay=1&rel=0&playsinline=1`,
      watchUrl: `https://www.youtube.com/watch?v=${input}`,
      kind: 'video',
    };
  }

  try {
    const normalized = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    const isYt =
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com';

    if (isYt) {
      const listId = url.searchParams.get('list');
      let videoId = url.searchParams.get('v');
      if (!videoId && host === 'youtu.be') {
        videoId = url.pathname.replace(/^\//, '').split('/')[0] || null;
      }
      if (!videoId && url.pathname.startsWith('/shorts/')) {
        videoId = url.pathname.split('/shorts/')[1]?.split('/')[0] || null;
      }
      if (!videoId && url.pathname.startsWith('/embed/')) {
        videoId = url.pathname.split('/embed/')[1]?.split('/')[0] || null;
      }
      if (!videoId && url.pathname.startsWith('/live/')) {
        videoId = url.pathname.split('/live/')[1]?.split('/')[0] || null;
      }

      if (videoId && /^[a-zA-Z0-9_-]{6,}$/.test(videoId)) {
        const listParam = listId ? `&list=${encodeURIComponent(listId)}` : '';
        return {
          id: `v:${videoId}`,
          title: listId ? 'Playlist YouTube' : `Video YouTube (${videoId})`,
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1${listParam}`,
          watchUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}${listParam}`,
          kind: listId ? 'playlist' : 'video',
        };
      }
      if (listId) {
        return {
          id: `p:${listId}`,
          title: 'Playlist YouTube',
          embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&autoplay=1&rel=0&playsinline=1`,
          watchUrl: `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}`,
          kind: 'playlist',
        };
      }
    }
  } catch {
    // Fall through to song-title search mode
  }

  return null;
}

function loadFavorites(): YouTubeTrack[] {
  try {
    const raw = localStorage.getItem(YT_FAV_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is YouTubeTrack =>
        !!x &&
        typeof x === 'object' &&
        typeof (x as YouTubeTrack).id === 'string' &&
        typeof (x as YouTubeTrack).title === 'string' &&
        typeof (x as YouTubeTrack).embedUrl === 'string' &&
        typeof (x as YouTubeTrack).watchUrl === 'string',
    );
  } catch {
    return [];
  }
}

function saveFavorites(list: YouTubeTrack[]): void {
  try {
    localStorage.setItem(YT_FAV_KEY, JSON.stringify(list.slice(0, 24)));
  } catch {
    // ignore quota errors
  }
}

interface YouTubePlayerModalProps {
  open: boolean;
  minimized: boolean;
  currentTrack: YouTubeTrack | null;
  onSelectTrack: (track: YouTubeTrack | null) => void;
  onMinimize: (mini: boolean) => void;
  onCloseModal: () => void;
}

export function YouTubePlayerModal({
  open,
  minimized,
  currentTrack,
  onSelectTrack,
  onMinimize,
  onCloseModal,
}: YouTubePlayerModalProps) {
  const [input, setInput] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [favorites, setFavorites] = useState<YouTubeTrack[]>(() => loadFavorites());

  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);

  const trimmed = input.trim();
  const directSearchUrl = useMemo(() => {
    const q = trimmed || 'lagu melayu riau enak buat nyetir';
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  }, [trimmed]);

  const youtubeMusicSearchUrl = useMemo(() => {
    const q = trimmed || 'lagu perjalanan bus indonesia';
    return `https://music.youtube.com/search?q=${encodeURIComponent(q)}`;
  }, [trimmed]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!trimmed) {
      setErrorMsg('Tempel link video YouTube atau ketik judul lagu yang ingin dicari.');
      return;
    }

    const parsed = parseYouTubeInput(trimmed);
    if (parsed) {
      const next: YouTubeTrack = {
        ...parsed,
        title: customTitle.trim() || parsed.title,
      };
      onSelectTrack(next);
      setInput('');
      setCustomTitle('');
      return;
    }

    // If it's plain text (song title / artist), launch YouTube search embed + direct link!
    const searchTrack: YouTubeTrack = {
      id: `q:${trimmed.toLowerCase()}`,
      title: customTitle.trim() || trimmed,
      subtitle: 'Pencarian YouTube',
      embedUrl: `https://www.youtube.com/embed?listType=search&list=${encodeURIComponent(trimmed)}&autoplay=1&rel=0&playsinline=1`,
      watchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed)}`,
      kind: 'search',
    };
    onSelectTrack(searchTrack);
  };

  const handlePlayPreset = (label: string, query: string) => {
    setErrorMsg('');
    onSelectTrack({
      id: `q:${query}`,
      title: label,
      subtitle: query,
      embedUrl: `https://www.youtube.com/embed?listType=search&list=${encodeURIComponent(query)}&autoplay=1&rel=0&playsinline=1`,
      watchUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      kind: 'search',
    });
  };

  const handleSaveFavorite = () => {
    if (!currentTrack) return;
    setFavorites((prev) => {
      if (prev.some((t) => t.id === currentTrack.id)) return prev;
      return [{ ...currentTrack, title: customTitle.trim() || currentTrack.title }, ...prev];
    });
  };

  const handleRemoveFavorite = (id: string) => {
    setFavorites((prev) => prev.filter((t) => t.id !== id));
  };

  const isSaved = !!currentTrack && favorites.some((t) => t.id === currentTrack.id);

  // Keep nothing rendered if modal is closed and no track is actively minimized
  if (!open && !(minimized && currentTrack)) return null;

  // Compact Floating Mini Player while driving!
  if (!open && minimized && currentTrack) {
    return (
      <div className="pointer-events-auto fixed left-3 top-[4.6rem] z-30 flex w-[236px] flex-col overflow-hidden rounded-xl border border-red-400/50 bg-[#0b1118]/98 shadow-2xl sm:left-4">
        <div className="flex items-center justify-between gap-1.5 bg-red-600/20 px-2.5 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <Youtube size={14} className="shrink-0 text-red-400" />
            <span className="truncate text-[10px] font-bold text-white">{currentTrack.title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onMinimize(false)}
              title="Perbesar Pemutar YouTube"
              className="cursor-pointer rounded p-1 text-slate-200 hover:bg-white/15"
            >
              <Maximize2 size={11} />
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectTrack(null);
                onMinimize(false);
              }}
              title="Stop & Tutup Lagu"
              className="cursor-pointer rounded p-1 text-red-300 hover:bg-red-500/25"
            >
              <Square size={10} fill="currentColor" />
            </button>
          </div>
        </div>
        <div className="relative h-[88px] w-full bg-black">
          <iframe
            key={currentTrack.embedUrl}
            src={currentTrack.embedUrl}
            title={currentTrack.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            className="h-full w-full border-0"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4">
      <div className="hud-scroll flex max-h-[92vh] w-full max-w-2xl flex-col gap-4 overflow-y-auto rounded-2xl border border-red-400/35 bg-[#0d141e] p-4 shadow-2xl sm:p-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-600/25 text-red-400">
              <Youtube size={20} />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold leading-tight text-white sm:text-xl">
                Pilih Lagu YouTube
              </h2>
              <p className="text-[11px] text-slate-400">
                Putar langsung di dalam bus atau buka YouTube untuk pilih lagu bebas
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {currentTrack && (
              <button
                type="button"
                onClick={() => onMinimize(true)}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-sky-400/45 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                <Minimize2 size={12} />
                <span>Mini Player</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCloseModal}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/10"
              aria-label="Tutup"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Direct Search / Paste YouTube URL Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <label className="text-[11px] font-semibold text-slate-200">
            Tempel Link YouTube / Playlist / atau Ketik Judul Lagu
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Contoh: https://youtu.be/... atau 'Lagu Melayu Riau'"
              className="flex-1 rounded-lg border border-white/15 bg-[#080d14] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-red-400 focus:outline-none"
            />
            <button
              type="submit"
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500"
            >
              <Play size={13} fill="currentColor" />
              <span>Putar</span>
            </button>
          </div>
          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Nama lagu (opsional, untuk disimpan ke favorit)"
            className="rounded-lg border border-white/10 bg-[#080d14]/80 px-3 py-1.5 text-[11px] text-slate-200 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
          />
          {errorMsg && <p className="text-[11px] font-medium text-amber-300">{errorMsg}</p>}

          {/* Direct External Links to YouTube (no window.open!) */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={directSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-[11px] font-semibold text-red-200 hover:bg-red-500/25"
            >
              <Search size={12} />
              <span>Buka Pencarian YouTube</span>
              <ExternalLink size={11} />
            </a>
            <a
              href={youtubeMusicSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              <Music size={12} />
              <span>Buka YouTube Music</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </form>

        {/* Embedded Player */}
        {currentTrack && (
          <div className="flex flex-col overflow-hidden rounded-xl border border-red-400/35 bg-black">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#141b26] px-3 py-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-white">{currentTrack.title}</div>
                <div className="text-[10px] text-emerald-300">
                  Musik bawaan otomatis dijeda saat YouTube aktif
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveFavorite}
                  disabled={isSaved}
                  className={`flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold ${
                    isSaved
                      ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  }`}
                >
                  <Bookmark size={11} />
                  <span>{isSaved ? 'Tersimpan' : 'Simpan'}</span>
                </button>
                <a
                  href={currentTrack.watchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/10"
                >
                  <ExternalLink size={11} />
                  <span>YouTube</span>
                </a>
                <button
                  type="button"
                  onClick={() => onSelectTrack(null)}
                  className="flex cursor-pointer items-center gap-1 rounded-md border border-red-400/45 bg-red-500/20 px-2 py-1 text-[10px] font-semibold text-red-200 hover:bg-red-500/30"
                >
                  <Square size={10} fill="currentColor" />
                  <span>Stop</span>
                </button>
              </div>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                key={currentTrack.embedUrl}
                src={currentTrack.embedUrl}
                title={currentTrack.title}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
            <div className="bg-[#111822] px-3 py-1.5 text-[10px] text-slate-400">
              Tips: Jika lagu pencarian tidak langsung terputar karena pembatasan embed YouTube, klik tombol <strong className="text-slate-200">YouTube</strong> di atas, salin link videonya, lalu tempel di kolom input untuk diputar mulus.
            </div>
          </div>
        )}

        {/* Saved Favorites */}
        {favorites.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Bookmark size={13} />
              <span>Daftar Lagu Favorit Anda ({favorites.length})</span>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {favorites.map((fav) => {
                const active = currentTrack?.id === fav.id;
                return (
                  <div
                    key={fav.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                      active
                        ? 'border-red-400/60 bg-red-500/15'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTrack(fav)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                    >
                      <Play size={12} className="shrink-0 text-red-400" fill="currentColor" />
                      <span className="truncate text-xs font-semibold text-white">{fav.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveFavorite(fav.id)}
                      className="cursor-pointer rounded p-1 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                      title="Hapus"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Curated Quick-Pick Presets */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
            <Music size={13} className="text-red-400" />
            <span>Pilihan Cepat Lagu Lintas Riau</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PRESET_CATEGORIES.map((cat) => (
              <div
                key={cat.label}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 hover:border-red-400/40"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-white">{cat.label}</div>
                  <div className="truncate text-[10px] text-slate-400">{cat.desc}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handlePlayPreset(cat.label, cat.query)}
                    className="flex cursor-pointer items-center gap-1 rounded-lg bg-red-600/85 px-2 py-1 text-[10px] font-bold text-white hover:bg-red-500"
                  >
                    <Play size={10} fill="currentColor" />
                    <span>Putar</span>
                  </button>
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(cat.query)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Cari ${cat.label} di YouTube`}
                    className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
                  >
                    <ExternalLink size={11} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
