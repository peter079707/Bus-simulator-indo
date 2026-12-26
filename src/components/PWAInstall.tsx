import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    install,
  };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const btnClass = compact
    ? 'flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-600/25 px-3 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-600/40'
    : 'flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-400/55 bg-emerald-600/90 px-4 py-3 text-sm font-semibold text-white shadow-xl transition-colors hover:bg-emerald-500 active:scale-95';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={btnClass}>
        <Download size={compact ? 14 : 17} />
        <span>{compact ? 'Install App' : 'Install di Android'}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          compact
            ? 'flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25'
            : 'flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-400/40 bg-[#0b1118]/88 px-4 py-3 text-sm font-semibold text-emerald-200 shadow-xl transition-colors hover:border-emerald-300 hover:bg-[#10201b]'
        }
      >
        <Smartphone size={compact ? 14 : 17} />
        <span>{isIOS ? 'Install iOS' : compact ? 'Install App' : 'Install di Android'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#0d141e] p-5 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-2xl font-bold text-white">
                {isIOS ? 'Install di iPhone / iPad' : 'Install di HP / Tablet Android'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>
            {isIOS ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                1. Ketuk tombol <strong className="text-white">Share</strong> di bilah Safari.<br />
                2. Gulir ke bawah lalu pilih <strong className="text-white">Add to Home Screen</strong>.<br />
                3. Ketuk <strong className="text-white">Add</strong> untuk memasang ikon <strong className="text-amber-300">Trayek Riau</strong>.
              </p>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-slate-300">
                1. Buka tautan aplikasi ini di <strong className="text-white">Google Chrome</strong> (Android).<br />
                2. Ketuk ikon <strong className="text-white">titik tiga (⋮)</strong> di pojok kanan atas.<br />
                3. Pilih <strong className="text-white">Install app</strong> / <strong className="text-white">Tambahkan ke layar utama</strong>.<br />
                4. Game akan tampil layar penuh seperti aplikasi Android asli dan bisa dimainkan offline.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full cursor-pointer rounded-lg bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-50 flex items-center gap-1.5 rounded-lg border border-amber-300/60 bg-amber-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xl">
      <WifiOff size={13} />
      <span>Mode Offline — Data tersimpan digunakan</span>
    </div>
  );
}
