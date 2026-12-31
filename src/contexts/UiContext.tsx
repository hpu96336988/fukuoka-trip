import { AlertTriangle, CheckCircle2, Info, WifiOff, X } from 'lucide-react';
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

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

export interface ToastOptions {
  message: string;
  tone?: 'info' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  durationMs?: number;
}

interface ActiveToast extends ToastOptions {
  id: number;
}

interface UiContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  showToast: (options: ToastOptions | string) => void;
  isOffline: boolean;
  isSettingsOpen: boolean;
  openSettings: (section?: 'account' | 'companions' | 'preferences' | 'admin') => void;
  closeSettings: () => void;
  settingsFocusSection: 'account' | 'companions' | 'preferences' | 'admin' | null;
  priceIncludesTax: boolean;
  setPriceIncludesTax: (val: boolean) => void;
}

const UiContext = createContext<UiContextValue | null>(null);

const TAX_PREF_STORAGE_KEY = 'fukuoka_trip_tax_included_pref_v1';

export function UiProvider({ children }: { children: ReactNode }) {
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [settingsFocusSection, setSettingsFocusSection] = useState<
    'account' | 'companions' | 'preferences' | 'admin' | null
  >(null);
  const [priceIncludesTax, setPriceIncludesTaxState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(TAX_PREF_STORAGE_KEY);
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return true;
  });
  const toastTimerRef = useRef<number | null>(null);

  const openSettings = useCallback(
    (section?: 'account' | 'companions' | 'preferences' | 'admin') => {
      setSettingsFocusSection(section ?? null);
      setIsSettingsOpen(true);
    },
    []
  );

  const closeSettings = useCallback(() => {
    setIsSettingsOpen(false);
  }, []);

  const setPriceIncludesTax = useCallback((val: boolean) => {
    setPriceIncludesTaxState(val);
    try {
      localStorage.setItem(TAX_PREF_STORAGE_KEY, String(val));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setConfirmState((prev) => {
        prev?.resolve(false);
        return { options, resolve };
      });
    });
  }, []);

  const handleConfirmChoice = (accepted: boolean) => {
    if (!confirmState) return;
    const { resolve } = confirmState;
    setConfirmState(null);
    resolve(accepted);
  };

  const showToast = useCallback((input: ToastOptions | string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const opts: ToastOptions = typeof input === 'string' ? { message: input } : input;
    const id = Date.now();
    setToast({ ...opts, id });
    const duration = opts.durationMs ?? (opts.actionLabel ? 4000 : 2600);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, duration);
  }, []);

  const value = useMemo<UiContextValue>(
    () => ({
      confirm,
      showToast,
      isOffline,
      isSettingsOpen,
      openSettings,
      closeSettings,
      settingsFocusSection,
      priceIncludesTax,
      setPriceIncludesTax,
    }),
    [
      confirm,
      showToast,
      isOffline,
      isSettingsOpen,
      openSettings,
      closeSettings,
      settingsFocusSection,
      priceIncludesTax,
      setPriceIncludesTax,
    ]
  );

  return (
    <UiContext.Provider value={value}>
      {/* Global Subtle Offline Banner */}
      {isOffline && (
        <div
          role="status"
          className="fixed inset-x-0 top-safe-3 z-50 pointer-events-none flex justify-center px-4"
        >
          <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-rock-dark/92 text-white text-xs font-medium shadow-float animate-pop-in">
            <WifiOff className="w-3.5 h-3.5 text-sea-foam shrink-0" />
            <span>目前離線中・已切換本機快取，連線後自動同步</span>
          </div>
        </div>
      )}

      {children}

      {/* Global Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-[70] pointer-events-none flex justify-center px-4"
        >
          <div className="pointer-events-auto max-w-md w-full sm:w-auto bg-rock-dark text-white px-4 py-3 rounded-2xl shadow-float flex items-center gap-2.5 text-xs font-medium animate-pop-in">
            {toast.tone === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-terracotta shrink-0" />
            ) : toast.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-sea-foam shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-sea-foam shrink-0" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  const fn = toast.onAction;
                  setToast(null);
                  void fn?.();
                }}
                className="px-2.5 py-1 rounded-lg bg-sea-foam text-net-blue font-semibold shrink-0 hover:opacity-90"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="關閉提示"
              className="p-0.5 text-white/60 hover:text-white shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Global Beachcombing Confirm Modal */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-center justify-center px-5"
        >
          <button
            type="button"
            aria-label="取消確認"
            onClick={() => handleConfirmChoice(false)}
            className="absolute inset-0 bg-rock-dark/40 backdrop-blur-[2px] animate-fade-in"
          />
          <div className="relative w-full max-w-sm bg-white rounded-[28px] p-6 shadow-float border border-sea-foam/60 animate-pop-in">
            <h3 className="text-base font-bold text-rock-dark mb-2">
              {confirmState.options.title}
            </h3>
            {confirmState.options.description && (
              <p className="text-sm text-sand-ink leading-relaxed whitespace-pre-line">
                {confirmState.options.description}
              </p>
            )}
            <div className="flex gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="flex-1 py-2.5 px-4 rounded-2xl bg-canvas text-sand-ink text-sm font-medium hover:bg-sea-foam/40 transition"
              >
                {confirmState.options.cancelLabel ?? '取消'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`flex-1 py-2.5 px-4 rounded-2xl text-white text-sm font-semibold shadow-sm transition ${
                  confirmState.options.destructive
                    ? 'bg-terracotta hover:bg-terracotta-ink'
                    : 'bg-net-blue hover:bg-net-blue/95'
                }`}
              >
                {confirmState.options.confirmLabel ?? '確定'}
              </button>
            </div>
          </div>
        </div>
      )}
    </UiContext.Provider>
  );
}

export function useUi() {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUi must be used inside UiProvider');
  return ctx;
}
