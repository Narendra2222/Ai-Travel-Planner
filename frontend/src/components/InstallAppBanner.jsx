import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

const DISMISS_KEY = 'voyageai_pwa_dismissed_v1';

function isStandaloneMode() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function isIosSafari() {
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isWebKit = /WebKit/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isWebKit;
}

export default function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isStandaloneMode()) return;

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setShowIosTip(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    if (isIosSafari()) {
      setShowIosTip(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (dismissed || isStandaloneMode() || (!deferredPrompt && !showIosTip)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {}
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } catch {}
    setDeferredPrompt(null);
  };

  return (
    <div className="fixed bottom-[64px] left-2.5 right-2.5 z-40 mx-auto max-w-md lg:bottom-5 lg:left-auto lg:right-5">
      <div className="flex items-center gap-2.5 rounded-2xl border border-[#D2E7E3] bg-white/95 p-2.5 shadow-editorial backdrop-blur-md lg:gap-3 lg:p-3">
        <img
          src="/icons/icon-192.png"
          alt="TravelAI"
          className="h-9 w-9 shrink-0 rounded-xl shadow-sm lg:h-10 lg:w-10"
        />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[13px] font-bold text-[#0F172A]">Install TravelAI App</p>
          {deferredPrompt ? (
            <p className="text-[11px] leading-snug text-[#57534E]">
              Add to your home screen for quick launch &amp; offline saved trips.
            </p>
          ) : (
            <p className="text-[11px] leading-snug text-[#57534E]">
              Tap <Share className="inline h-3 w-3 text-[#0D5C54]" /> then{' '}
              <span className="font-semibold text-[#0F172A]">Add to Home Screen</span>.
            </p>
          )}
        </div>
        {deferredPrompt && (
          <button
            type="button"
            onClick={handleInstall}
            className="btn-primary h-8 shrink-0 px-3 text-[12px]"
          >
            <Download className="h-3.5 w-3.5" /> Install
          </button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install prompt"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#57534E] hover:bg-[#FAF9F6] hover:text-[#0F172A]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
