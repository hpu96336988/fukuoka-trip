import { RefreshCw, Sparkles, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

export type UpdateCheckResult = 'update_available' | 'up_to_date' | 'unsupported';

interface PwaUpdateContextValue {
  appVersion: string;
  appBuildTime: string;
  needRefresh: boolean;
  offlineReady: boolean;
  checking: boolean;
  updating: boolean;
  isStandaloneApp: boolean;
  checkForUpdates: () => Promise<UpdateCheckResult>;
  applyUpdate: () => Promise<void>;
  dismissBanner: () => void;
}

const PwaUpdateContext = createContext<PwaUpdateContextValue | null>(null);

const AUTO_CHECK_THROTTLE_MS = 30_000;
const PERIODIC_CHECK_MS = 30 * 60 * 1000;

function detectStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const iosStandalone = Boolean(nav.standalone);
  const twaReferrer = document.referrer?.startsWith('android-app://') ?? false;
  return mediaMatch || iosStandalone || twaReferrer;
}

export function PwaUpdateProvider({ children }: { children: ReactNode }) {
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const lastAutoCheckRef = useRef<number>(0);

  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [isStandaloneApp, setIsStandaloneApp] = useState<boolean>(() => detectStandaloneApp());

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registrationRef.current = registration;
        if (navigator.onLine) {
          void registration.update().catch(() => {});
        }
      }
    },
    onNeedRefresh() {
      setBannerDismissed(false);
    },
  });

  useEffect(() => {
    setIsStandaloneApp(detectStandaloneApp());
  }, []);

  const triggerSilentCheck = useCallback(() => {
    const reg = registrationRef.current;
    if (!reg || !navigator.onLine) return;
    const now = Date.now();
    if (now - lastAutoCheckRef.current < AUTO_CHECK_THROTTLE_MS) return;
    lastAutoCheckRef.current = now;
    void reg.update().catch(() => {});
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentCheck();
      }
    };
    const onFocus = () => triggerSilentCheck();

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    const interval = window.setInterval(triggerSilentCheck, PERIODIC_CHECK_MS);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(interval);
    };
  }, [triggerSilentCheck]);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    if (!('serviceWorker' in navigator)) return 'unsupported';

    setChecking(true);
    try {
      const reg =
        registrationRef.current ?? (await navigator.serviceWorker.getRegistration()) ?? null;
      if (!reg) return 'unsupported';
      registrationRef.current = reg;

      if (reg.waiting) {
        setNeedRefresh(true);
        setBannerDismissed(false);
        return 'update_available';
      }

      await reg.update();

      // Wait briefly if a new SW just started installing
      const installing = reg.installing;
      if (installing && installing.state !== 'installed' && installing.state !== 'redundant') {
        await new Promise<void>((resolve) => {
          const onStateChange = () => {
            if (installing.state === 'installed' || installing.state === 'redundant') {
              window.clearTimeout(timeout);
              installing.removeEventListener('statechange', onStateChange);
              resolve();
            }
          };
          const timeout = window.setTimeout(() => {
            installing.removeEventListener('statechange', onStateChange);
            resolve();
          }, 8000);
          installing.addEventListener('statechange', onStateChange);
        });
      }

      if (reg.waiting) {
        setNeedRefresh(true);
        setBannerDismissed(false);
        return 'update_available';
      }

      return needRefresh ? 'update_available' : 'up_to_date';
    } catch {
      return 'up_to_date';
    } finally {
      setChecking(false);
    }
  }, [needRefresh, setNeedRefresh]);

  const applyUpdate = useCallback(async () => {
    setUpdating(true);
    let reloaded = false;
    const triggerReload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    const fallbackTimer = window.setTimeout(triggerReload, 1800);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', triggerReload, { once: true });
    }
    try {
      await updateServiceWorker(true);
    } catch {
      window.clearTimeout(fallbackTimer);
      triggerReload();
    }
  }, [updateServiceWorker]);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
  }, []);

  const value = useMemo<PwaUpdateContextValue>(
    () => ({
      appVersion: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev',
      appBuildTime: typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '',
      needRefresh,
      offlineReady,
      checking,
      updating,
      isStandaloneApp,
      checkForUpdates,
      applyUpdate,
      dismissBanner,
    }),
    [
      needRefresh,
      offlineReady,
      checking,
      updating,
      isStandaloneApp,
      checkForUpdates,
      applyUpdate,
      dismissBanner,
    ]
  );

  return (
    <PwaUpdateContext.Provider value={value}>
      {children}

      {/* Floating In-App Update Banner */}
      {needRefresh && !bannerDismissed && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-3 right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] z-[65] max-w-md mx-auto animate-sheet-up"
        >
          <div className="bg-rock-dark text-white rounded-2xl p-3.5 shadow-sheet border border-white/10 flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-sea-foam/20 text-sea-foam flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold leading-tight">發現新版本！</p>
              <p className="text-[11px] text-white/75 mt-0.5 leading-snug">
                點一下立即在 App 內套用最新功能
              </p>
            </div>
            <button
              type="button"
              disabled={updating}
              onClick={() => void applyUpdate()}
              className="px-3 py-2 rounded-xl bg-sea-foam text-net-blue text-xs font-bold inline-flex items-center gap-1 shrink-0 hover:bg-white transition disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${updating ? 'animate-spin' : ''}`} />
              {updating ? '更新中' : '立即更新'}
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="稍後提醒"
              className="p-1.5 rounded-lg text-white/60 hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </PwaUpdateContext.Provider>
  );
}

export function usePwaUpdate() {
  const ctx = useContext(PwaUpdateContext);
  if (!ctx) {
    throw new Error('usePwaUpdate must be used within PwaUpdateProvider');
  }
  return ctx;
}
