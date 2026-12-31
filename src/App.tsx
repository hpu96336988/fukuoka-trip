import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { ChecklistTab } from './components/ChecklistTab';
import { CurrencyDrawer, CurrencyFloatingButton } from './components/CurrencyDrawer';
import { ExpensesTab } from './components/ExpensesTab';
import { MapTab } from './components/map/MapTab';
import { NotesTab } from './components/NotesTab';
import { SettingsModal } from './components/SettingsModal';
import { AuthProvider } from './contexts/AuthContext';
import { CurrencyProvider } from './contexts/CurrencyContext';
import { PwaUpdateProvider } from './contexts/PwaUpdateContext';
import { UiProvider } from './contexts/UiContext';
import {
  captureQuickLinkFromLocation,
  clearPendingQuickLink,
  peekPendingQuickLink,
  type QuickNotesSubTab,
  type QuickShoppingDraft,
} from './lib/quickLink';
import type { ActiveTab } from './types';

function MainShell() {
  const initialAction = peekPendingQuickLink();

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialAction?.tab ?? 'map');
  const [visitedTabs, setVisitedTabs] = useState<Set<ActiveTab>>(() => {
    const initial = new Set<ActiveTab>(['map']);
    if (initialAction?.tab) initial.add(initialAction.tab);
    return initial;
  });
  const [pendingNotesSubTab, setPendingNotesSubTab] = useState<QuickNotesSubTab | null>(
    initialAction?.notesSubTab ?? null
  );
  const [pendingShoppingDraft, setPendingShoppingDraft] = useState<QuickShoppingDraft | null>(
    initialAction?.shoppingDraft ?? null
  );

  const handleSelectTab = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, []);

  const applyIncomingQuickLink = useCallback(() => {
    const action = peekPendingQuickLink();
    if (!action) return;

    if (action.tab) {
      setActiveTab(action.tab);
      setVisitedTabs((prev) => {
        if (prev.has(action.tab!)) return prev;
        const next = new Set(prev);
        next.add(action.tab!);
        return next;
      });
    }
    if (action.notesSubTab) {
      setPendingNotesSubTab(action.notesSubTab);
    }
    if (action.shoppingDraft) {
      setPendingShoppingDraft(action.shoppingDraft);
    }
    // Clear storage if the quick link only switches top-level tabs without handing off to NotesTab
    if (!action.notesSubTab && !action.shoppingDraft) {
      clearPendingQuickLink();
    }
  }, []);

  useEffect(() => {
    applyIncomingQuickLink();
    const onUrlOrFocus = () => {
      if (captureQuickLinkFromLocation()) {
        applyIncomingQuickLink();
      }
    };
    window.addEventListener('popstate', onUrlOrFocus);
    window.addEventListener('hashchange', onUrlOrFocus);
    window.addEventListener('focus', onUrlOrFocus);
    return () => {
      window.removeEventListener('popstate', onUrlOrFocus);
      window.removeEventListener('hashchange', onUrlOrFocus);
      window.removeEventListener('focus', onUrlOrFocus);
    };
  }, [applyIncomingQuickLink]);

  const handleConsumeNotesQuickAction = useCallback(() => {
    clearPendingQuickLink();
    setPendingNotesSubTab(null);
    setPendingShoppingDraft(null);
  }, []);

  return (
    <div className="min-h-[100dvh] bg-canvas text-rock-dark relative">
      {/* Global Floating Exchange Rate Button aligned to max-w-2xl */}
      <CurrencyFloatingButton />

      {/* Keep MapTab persistently mounted so Google Maps never reloads or re-bills on tab switch */}
      <div className={activeTab === 'map' ? 'block' : 'hidden'}>
        <MapTab />
      </div>

      {/* Lazily mount other tabs on first visit, then keep mounted to preserve scroll & listeners */}
      {visitedTabs.has('checklist') && (
        <div className={activeTab === 'checklist' ? 'block' : 'hidden'}>
          <ChecklistTab />
        </div>
      )}
      {visitedTabs.has('expenses') && (
        <div className={activeTab === 'expenses' ? 'block' : 'hidden'}>
          <ExpensesTab />
        </div>
      )}
      {visitedTabs.has('notes') && (
        <div className={activeTab === 'notes' ? 'block' : 'hidden'}>
          <NotesTab
            pendingSubTab={pendingNotesSubTab}
            pendingShoppingDraft={pendingShoppingDraft}
            onConsumeQuickAction={handleConsumeNotesQuickAction}
          />
        </div>
      )}

      {/* Bottom 4-Tab Navigation Bar */}
      <BottomNav activeTab={activeTab} onSelect={handleSelectTab} />

      {/* Global Exchange Rate Converter Bottom Sheet */}
      <CurrencyDrawer />

      {/* Unified Settings & Companion Management Modal */}
      <SettingsModal />
    </div>
  );
}

export default function App() {
  useEffect(() => {
    captureQuickLinkFromLocation();
  }, []);

  return (
    <PwaUpdateProvider>
      <UiProvider>
        <AuthProvider>
          <CurrencyProvider>
            <AuthGate>
              <MainShell />
            </AuthGate>
          </CurrencyProvider>
        </AuthProvider>
      </UiProvider>
    </PwaUpdateProvider>
  );
}
