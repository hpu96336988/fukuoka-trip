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

const STORAGE_KEY = 'fukuoka_trip_pending_quick_link';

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

export function parseQuickLinkSearch(search: string): QuickLinkAction | null {
  if (!search || search === '?') return null;
  const params = new URLSearchParams(search);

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
    if (mutated) {
      const nextUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  } catch {
    // Ignore history API errors in restricted environments
  }
}

/**
 * Captures quick-link query parameters into sessionStorage right at boot so they survive
 * Google OAuth sign-in redirects, then strips them from the address bar cleanly.
 */
export function captureQuickLinkFromLocation(): QuickLinkAction | null {
  if (typeof window === 'undefined') return null;
  const parsed = parseQuickLinkSearch(window.location.search);
  if (!parsed) return null;

  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  stripQuickParamsFromUrl();
  return parsed;
}

/**
 * Consumes any pending quick-link action once the user is signed in and MainShell mounts.
 */
export function consumePendingQuickLink(): QuickLinkAction | null {
  if (typeof window === 'undefined') return null;

  // Fallback: if URL still has quick params (e.g. direct navigation while signed in), capture now
  const fromUrl = parseQuickLinkSearch(window.location.search);
  if (fromUrl) {
    stripQuickParamsFromUrl();
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    return fromUrl;
  }

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(STORAGE_KEY);
    return JSON.parse(raw) as QuickLinkAction;
  } catch {
    return null;
  }
}
