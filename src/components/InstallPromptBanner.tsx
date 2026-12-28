import React, { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_KEY = 'nowiwon_install_banner_dismissed';

export default function InstallPromptBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);

    if (standalone) return;

    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') {
        setDismissed(true);
      }
    } catch {
      // Ignore storage access errors
    }

    const ua = window.navigator.userAgent || '';
    const iosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(iosDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isStandalone || dismissed) return null;
  if (!deferredPrompt && !isIOS) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIOS) {
      setShowIOSGuide((prev) => !prev);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
  };

  const iconUrl = `${import.meta.env.BASE_URL}icons/icon-192.png`;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[1300] w-[calc(100%-24px)] max-w-[400px]"
      role="region"
      aria-label="앱 설치 안내"
    >
      <div className="bg-[#161B26]/95 backdrop-blur-md border border-[var(--primary-color)]/40 rounded-2xl p-3.5 shadow-[0_8px_30px_rgba(0,0,0,0.45)] flex flex-col gap-2.5">
        <div className="flex items-center gap-3">
          <img
            src={iconUrl}
            alt="NOWIWON 앱 아이콘"
            className="w-10 h-10 rounded-xl shrink-0 border border-white/10"
          />
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-bold text-white leading-tight truncate">
              NOWIWON 앱 설치
            </div>
            <div className="text-[11px] text-gray-300 leading-snug mt-0.5">
              {deferredPrompt
                ? '홈 화면에 추가하여 앱처럼 빠르게 이용하세요.'
                : 'Safari 공유 메뉴에서 홈 화면에 추가할 수 있습니다.'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-[var(--primary-color)] text-[#050608] text-[12px] font-extrabold hover:opacity-90 transition-opacity cursor-pointer"
          >
            {deferredPrompt ? '설치' : '방법'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="닫기"
            className="shrink-0 p-1 text-gray-400 hover:text-white transition-colors cursor-pointer"
          >
            <span className="material-icons-round text-[18px] block">close</span>
          </button>
        </div>

        {isIOS && showIOSGuide && (
          <div className="bg-black/35 border border-white/10 rounded-xl p-2.5 text-[11px] text-gray-200 leading-relaxed space-y-1">
            <p className="m-0">
              1. 브라우저 하단의 <strong className="text-[var(--primary-color)]">공유 버튼(↑)</strong>을 누릅니다.
            </p>
            <p className="m-0">
              2. 메뉴에서 <strong className="text-[var(--primary-color)]">&apos;홈 화면에 추가&apos;</strong>를 선택해 설치합니다.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
