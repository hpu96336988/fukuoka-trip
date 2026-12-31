import type { ActiveTab } from '../types';

export type QuickNotesSubTab = 'info' | 'shopping' | 'general';

export interface QuickShoppingDraft {
  itemName: string;
  storeName?: string;
  estimatedJpy?: number;
  quantity?: number;
  forWhom?: string;
}

export interface QuickLinkAction {
  tab?: ActiveTab;
  notesSubTab?: QuickNotesSubTab;
  shoppingDraft?: QuickShoppingDraft;
}

interface StoredQuickLink {
  action: QuickLinkAction;
  savedAt: number;
}

const STORAGE_KEY = 'fukuoka_trip_pending_quick_link_v2';
const TTL_MS = 15 * 60 * 1000; // 15 minutes

const QUICK_PARAM_KEYS = [
  'tab',
  'sub',
  'addShopping',
  'item',
  'itemName',
  'store',
  'storeName',
  'price',
  'estimatedJpy',
  'qty',
  'quantity',
  'for',
  'forWhom',
] as const;

const VALID_TABS: readonly ActiveTab[] = ['map', 'checklist', 'expenses', 'notes'];
const VALID_SUBS: readonly QuickNotesSubTab[] = ['info', 'shopping', 'general'];

let memoryPending: QuickLinkAction | null = null;

function parseParams(params: URLSearchParams): QuickLinkAction | null {
  const rawTab = params.get('tab')?.trim().toLowerCase();
  const tab = VALID_TABS.find((t) => t === rawTab);

  const rawSub = params.get('sub')?.trim().toLowerCase();
  const notesSubTab = VALID_SUBS.find((s) => s === rawSub);

  const hasAddFlag = params.get('addShopping') === '1' || params.get('addShopping') === 'true';
  const rawItem = (params.get('item') ?? params.get('itemName') ?? '').trim().slice(0, 120);
  const rawStore = (params.get('store') ?? params.get('storeName') ?? '').trim().slice(0, 80);
  const rawFor = (params.get('for') ?? params.get('forWhom') ?? '').trim().slice(0, 40);
  const rawPrice = params.get('price') ?? params.get('estimatedJpy');
  const rawQty = params.get('qty') ?? params.get('quantity');

  let shoppingDraft: QuickShoppingDraft | undefined;
  if (hasAddFlag || rawItem) {
    const parsedPrice = rawPrice !== null && rawPrice !== '' ? Number(rawPrice) : NaN;
    const parsedQty = rawQty !== null && rawQty !== '' ? Number(rawQty) : NaN;

    shoppingDraft = {
      itemName: rawItem,
      storeName: rawStore || undefined,
      estimatedJpy: Number.isFinite(parsedPrice) ? Math.max(0, Math.round(parsedPrice)) : undefined,
      quantity: Number.isFinite(parsedQty)
        ? Math.min(99, Math.max(1, Math.round(parsedQty)))
        : 1,
      forWhom: rawFor || undefined,
    };
  }

  if (!tab && !notesSubTab && !shoppingDraft) {
    return null;
  }

  return {
    tab: shoppingDraft || notesSubTab ? 'notes' : tab,
    notesSubTab: shoppingDraft ? 'shopping' : notesSubTab,
    shoppingDraft,
  };
}

export function parseQuickLinkFromUrl(search: string, hash = ''): QuickLinkAction | null {
  if (search && search !== '?') {
    const fromSearch = parseParams(new URLSearchParams(search));
    if (fromSearch) return fromSearch;
  }
  if (hash && hash.length > 1) {
    const cleanedHash = hash.replace(/^#\/?\??/, '');
    if (cleanedHash.includes('=')) {
      const fromHash = parseParams(new URLSearchParams(cleanedHash));
      if (fromHash) return fromHash;
    }
  }
  return null;
}

function stripQuickParamsFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    let mutated = false;
    for (const key of QUICK_PARAM_KEYS) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        mutated = true;
      }
    }
    if (url.hash && QUICK_PARAM_KEYS.some((k) => url.hash.includes(`${k}=`))) {
      url.hash = '';
      mutated = true;
    }
    if (mutated) {
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch {
    // Ignore history API errors in restricted environments
  }
}

function readStoredQuickLink(): QuickLinkAction | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredQuickLink;
    if (!parsed?.action || typeof parsed.savedAt !== 'number') {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (Date.now() - parsed.savedAt > TTL_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed.action;
  } catch {
    return null;
  }
}

function writeStoredQuickLink(action: QuickLinkAction): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: StoredQuickLink = { action, savedAt: Date.now() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function clearStoredQuickLink(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Captures quick-link query/hash parameters into memory + localStorage (15 min TTL) so they survive
 * Google OAuth redirects, PWA update reloads, and React StrictMode double-renders.
 */
export function captureQuickLinkFromLocation(): QuickLinkAction | null {
  if (typeof window === 'undefined') return null;
  const parsed = parseQuickLinkFromUrl(window.location.search, window.location.hash);
  if (!parsed) return null;

  memoryPending = parsed;
  writeStoredQuickLink(parsed);
  stripQuickParamsFromUrl();
  return parsed;
}

/**
 * Peeks the currently pending quick-link action without clearing it (safe in React render / initializers).
 */
export function peekPendingQuickLink(): QuickLinkAction | null {
  const fresh = captureQuickLinkFromLocation();
  if (fresh) return fresh;
  if (memoryPending) return memoryPending;
  const stored = readStoredQuickLink();
  if (stored) {
    memoryPending = stored;
    return stored;
  }
  return null;
}

/**
 * Clears any pending quick-link action after the UI has actually applied it.
 */
export function clearPendingQuickLink(): void {
  memoryPending = null;
  clearStoredQuickLink();
}

// Capture synchronously at module load before AuthGate / Firebase redirects can run
if (typeof window !== 'undefined') {
  captureQuickLinkFromLocation();
}
