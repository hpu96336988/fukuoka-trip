import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

const STORAGE_KEY = 'fukuoka_trip_exchange_rate_v1';
const EXCHANGE_API_URL = 'https://open.er-api.com/v6/latest/JPY';
const FALLBACK_RATE = 0.215;

interface StoredRateState {
  liveRate: number;
  lastUpdated: number | null;
  isLocked: boolean;
  customRate: string;
}

interface CurrencyContextValue {
  liveRate: number;
  activeRate: number;
  lastUpdated: number | null;
  isLocked: boolean;
  customRate: string;
  isLoading: boolean;
  isOfflineCache: boolean;
  isDrawerOpen: boolean;
  setLocked: (locked: boolean) => void;
  setCustomRate: (val: string) => void;
  refreshRate: () => Promise<void>;
  openDrawer: () => void;
  closeDrawer: () => void;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

function loadStoredState(): StoredRateState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredRateState>;
      const rawCustom = typeof parsed.customRate === 'string' ? parsed.customRate : '';
      const parsedCustom = parseFloat(rawCustom);
      const hasValidCustom = !Number.isNaN(parsedCustom) && parsedCustom > 0;
      return {
        liveRate: typeof parsed.liveRate === 'number' && parsed.liveRate > 0 ? parsed.liveRate : FALLBACK_RATE,
        lastUpdated: typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : null,
        isLocked: Boolean(parsed.isLocked) && hasValidCustom,
        customRate: hasValidCustom ? rawCustom : '0.212',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    liveRate: FALLBACK_RATE,
    lastUpdated: null,
    isLocked: false,
    customRate: '0.212',
  };
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => loadStoredState(), []);
  const [liveRate, setLiveRate] = useState<number>(initial.liveRate);
  const [lastUpdated, setLastUpdated] = useState<number | null>(initial.lastUpdated);
  const [isLocked, setIsLockedState] = useState<boolean>(initial.isLocked);
  const [customRate, setCustomRateState] = useState<string>(initial.customRate);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isOfflineCache, setIsOfflineCache] = useState<boolean>(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Single canonical effect to sync rate state to localStorage (eliminates race condition)
  useEffect(() => {
    try {
      const payload: StoredRateState = { liveRate, lastUpdated, isLocked, customRate };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [liveRate, lastUpdated, isLocked, customRate]);

  const refreshRate = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(EXCHANGE_API_URL);
      if (!res.ok) throw new Error('HTTP error');
      const data = (await res.json()) as { rates?: { TWD?: number } };
      const twd = data.rates?.TWD;
      if (typeof twd === 'number' && twd > 0) {
        setLiveRate(twd);
        setLastUpdated(Date.now());
        setIsOfflineCache(false);
      }
    } catch {
      setIsOfflineCache(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const twoHours = 2 * 60 * 60 * 1000;
    if (!initial.lastUpdated || Date.now() - initial.lastUpdated > twoHours) {
      void refreshRate();
    }
  }, [initial.lastUpdated, refreshRate]);

  const setLocked = useCallback((locked: boolean) => {
    setIsLockedState(locked);
  }, []);

  const setCustomRate = useCallback((val: string) => {
    setCustomRateState(val);
  }, []);

  const activeRate = useMemo(() => {
    if (isLocked) {
      const parsed = parseFloat(customRate);
      if (!Number.isNaN(parsed) && parsed > 0) return parsed;
    }
    return liveRate;
  }, [isLocked, customRate, liveRate]);

  const value = useMemo<CurrencyContextValue>(
    () => ({
      liveRate,
      activeRate,
      lastUpdated,
      isLocked,
      customRate,
      isLoading,
      isOfflineCache,
      isDrawerOpen,
      setLocked,
      setCustomRate,
      refreshRate,
      openDrawer: () => setIsDrawerOpen(true),
      closeDrawer: () => setIsDrawerOpen(false),
    }),
    [
      liveRate,
      activeRate,
      lastUpdated,
      isLocked,
      customRate,
      isLoading,
      isOfflineCache,
      isDrawerOpen,
      setLocked,
      setCustomRate,
      refreshRate,
    ]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used inside CurrencyProvider');
  return ctx;
}
