import { collection, getDocs } from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  GitMerge,
  Lock,
  LogOut,
  Pencil,
  Percent,
  RefreshCw,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { usePwaUpdate } from '../contexts/PwaUpdateContext';
import { useUi } from '../contexts/UiContext';
import { useFirestoreCollection } from '../hooks/useFirestoreCollection';
import { db } from '../lib/firebase';
import { computeShoppingPhotoUsage, formatStorageBytes } from '../lib/imageCompress';
import type { ExpenseItem, ShoppingItem, TripMember } from '../types';

function buildAdminLinks(): { label: string; desc: string; url: string }[] {
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim();
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const pathSeg =
    typeof window !== 'undefined' ? window.location.pathname.split('/').filter(Boolean)[0] : '';
  const ghUser = host.endsWith('.github.io') ? host.replace(/\.github\.io$/, '') : '';
  const ghRepoBase = ghUser && pathSeg ? `https://github.com/${ghUser}/${pathSeg}` : '';

  const links: { label: string; desc: string; url: string }[] = [];
  if (projectId) {
    links.push(
      {
        label: '旅伴 Email 白名單（Firestore 規則）',
        desc: '新增或移除允許存取此行程的 Gmail',
        url: `https://console.firebase.google.com/project/${projectId}/firestore/rules`,
      },
      {
        label: 'Firebase 登入授權網域',
        desc: '管理 Google 登入允許的網域清單',
        url: `https://console.firebase.google.com/project/${projectId}/authentication/settings`,
      },
      {
        label: 'Google Cloud API 金鑰與網站限制',
        desc: '管理 Firebase 與 Google Maps API Key',
        url: `https://console.cloud.google.com/apis/credentials?project=${projectId}`,
      },
      {
        label: 'Google Cloud API 用量監控',
        desc: '檢視每日 Maps / Places 呼叫次數',
        url: `https://console.cloud.google.com/apis/dashboard?project=${projectId}`,
      }
    );
  }
  if (ghRepoBase) {
    links.push(
      {
        label: 'GitHub Repository Secrets',
        desc: '管理自動部署用的 VITE_* 環境變數金鑰',
        url: `${ghRepoBase}/settings/secrets/actions`,
      },
      {
        label: 'GitHub Actions 部署紀錄',
        desc: '查看發佈狀態或手動觸發重新部署',
        url: `${ghRepoBase}/actions`,
      }
    );
  }
  return links;
}

const ADMIN_LINKS = buildAdminLinks();

function PhotoStorageMonitorCard() {
  const { confirm, showToast } = useUi();
  const { items: shopping, batchUpdateItems } = useFirestoreCollection<ShoppingItem>('shopping');
  const [cleaning, setCleaning] = useState(false);

  const usage = useMemo(() => computeShoppingPhotoUsage(shopping), [shopping]);

  const handleCleanBought = async () => {
    const targets = shopping.filter((s) => s.isBought && s.imageDataUrl);
    if (targets.length === 0) return;

    const ok = await confirm({
      title: `清理 ${targets.length} 張已購買商品照片？`,
      description: `將移除已勾選購買項目的參考圖片（釋放約 ${formatStorageBytes(usage.boughtBytes)}），商品文字與金額紀錄會保留。`,
      confirmLabel: '清理釋放空間',
    });
    if (!ok) return;

    setCleaning(true);
    try {
      await batchUpdateItems(
        targets.map((t) => ({
          id: t.id,
          data: { imageDataUrl: undefined, imageSizeBytes: undefined },
        }))
      );
      showToast({
        message: `已清理 ${targets.length} 張照片，釋放 ${formatStorageBytes(usage.boughtBytes)}`,
        tone: 'success',
      });
    } catch {
      showToast({ message: '清理照片失敗，請稍後再試', tone: 'error' });
    } finally {
      setCleaning(false);
    }
  };

  return (
    <section className="bg-canvas rounded-2xl p-4 border border-sea-foam/60 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-4 h-4 text-net-blue shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-rock-dark">商品照片容量控管</p>
            <p className="text-[11px] text-sand-ink tabular-nums">
              已存 {usage.photoCount} 張 · {formatStorageBytes(usage.totalBytes)} / 50 MB 安全上限
            </p>
          </div>
        </div>
        <span
          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
            usage.status === 'full' || usage.status === 'danger'
              ? 'bg-terracotta/20 text-terracotta-ink'
              : usage.status === 'warn'
                ? 'bg-amber-200/70 text-amber-900'
                : 'bg-white border border-sea-foam text-net-blue'
          }`}
        >
          免費 1 GB 的 {usage.freeTierPct}%
        </span>
      </div>

      <div className="h-2 w-full rounded-full bg-white border border-sea-foam/60 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            usage.status === 'full' || usage.status === 'danger'
              ? 'bg-terracotta'
              : usage.status === 'warn'
                ? 'bg-amber-500'
                : 'bg-sea-blue'
          }`}
          style={{ width: `${usage.photoCount > 0 ? Math.max(usage.budgetPct, 2) : 0}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] text-sand-ink leading-relaxed">
          單張自動壓縮至 95 KB 內，達 50 MB（免費額度 5%）自動鎖定上傳，絕不意外爆表。
        </p>
        {usage.boughtPhotoCount > 0 && (
          <button
            type="button"
            disabled={cleaning}
            onClick={() => void handleCleanBought()}
            className="shrink-0 px-2.5 py-1.5 rounded-xl bg-white border border-sea-foam/80 text-[11px] font-semibold text-net-blue hover:bg-sea-foam/40 transition disabled:opacity-50"
          >
            {cleaning ? '清理中...' : `清已買 (${usage.boughtPhotoCount})`}
          </button>
        )}
      </div>
    </section>
  );
}

export function SettingsModal() {
  const {
    user,
    members,
    signOutUser,
    addCompanionPlaceholder,
    renameMember,
    removePlaceholderMember,
    mergePlaceholderMember,
  } = useAuth();
  const {
    liveRate,
    isLocked,
    customRate,
    isLoading: rateLoading,
    setLocked,
    setCustomRate,
    refreshRate,
  } = useCurrency();
  const {
    isSettingsOpen,
    closeSettings,
    settingsFocusSection,
    priceIncludesTax,
    setPriceIncludesTax,
    isOffline,
    confirm,
    showToast,
  } = useUi();
  const {
    appVersion,
    appBuildTime,
    needRefresh,
    checking: checkingUpdate,
    updating: applyingUpdate,
    isStandaloneApp,
    checkForUpdates,
    applyUpdate,
  } = usePwaUpdate();

  const [newCompanionName, setNewCompanionName] = useState('');
  const [renamingUid, setRenamingUid] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [mergeSelections, setMergeSelections] = useState<Record<string, string>>({});
  const [companionBusy, setCompanionBusy] = useState(false);
  const [adminExpanded, setAdminExpanded] = useState(false);

  const companionsRef = useRef<HTMLElement | null>(null);
  const preferencesRef = useRef<HTMLElement | null>(null);
  const adminRef = useRef<HTMLElement | null>(null);

  // Reset transient inline states whenever the modal closes
  useEffect(() => {
    if (!isSettingsOpen) {
      setRenamingUid(null);
      setRenameDraft('');
      setNewCompanionName('');
      setMergeSelections({});
      setCompanionBusy(false);
    }
  }, [isSettingsOpen]);

  useEffect(() => {
    if (!isSettingsOpen || !settingsFocusSection) return;
    if (settingsFocusSection === 'admin') {
      setAdminExpanded(true);
    }
    const timer = window.setTimeout(() => {
      const target =
        settingsFocusSection === 'companions'
          ? companionsRef.current
          : settingsFocusSection === 'preferences'
            ? preferencesRef.current
            : settingsFocusSection === 'admin'
              ? adminRef.current
              : null;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isSettingsOpen, settingsFocusSection]);

  const participants = useMemo<TripMember[]>(() => {
    if (members.length > 0) return members;
    if (!user) return [];
    return [
      {
        uid: user.uid,
        displayName: user.displayName?.trim() || user.email?.split('@')[0] || '我',
        email: user.email ?? '',
        updatedAt: 0,
      },
    ];
  }, [members, user]);

  const currentMember = participants.find((m) => m.uid === user?.uid);
  const myDisplayName =
    currentMember?.displayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    '旅伴';

  const realLoggedMembers = useMemo(
    () => participants.filter((m) => !m.isPlaceholder),
    [participants]
  );

  if (!isSettingsOpen) return null;

  const handleRenameSubmit = async (uid: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed || companionBusy) return;
    setCompanionBusy(true);
    try {
      await renameMember(uid, trimmed);
      setRenamingUid(null);
      setRenameDraft('');
      showToast({ message: `已將暱稱更新為「${trimmed}」`, tone: 'success' });
    } catch {
      showToast({ message: '更新暱稱失敗，請稍後再試', tone: 'error' });
    } finally {
      setCompanionBusy(false);
    }
  };

  const handleMergePlaceholder = async (placeholder: TripMember, target: TripMember) => {
    if (companionBusy) return;
    const ok = await confirm({
      title: `合併「${placeholder.displayName}」至「${target.displayName}」？`,
      description: `將把「${placeholder.displayName}」所有分帳消費與分攤紀錄轉移至已登入帳號「${target.displayName}」，並移除此預先旅伴。`,
      confirmLabel: '合併帳目',
    });
    if (!ok) return;
    setCompanionBusy(true);
    try {
      const moved = await mergePlaceholderMember(
        placeholder.uid,
        target.uid,
        target.displayName
      );
      showToast({
        message:
          moved > 0
            ? `已合併 ${moved} 筆消費至 ${target.displayName}`
            : `已合併並移除「${placeholder.displayName}」`,
        tone: 'success',
      });
    } catch {
      showToast({ message: '合併失敗，請稍後再試', tone: 'error' });
    } finally {
      setCompanionBusy(false);
    }
  };

  const handleRemovePlaceholder = async (placeholder: TripMember) => {
    if (companionBusy) return;
    setCompanionBusy(true);
    try {
      if (db) {
        const snap = await getDocs(collection(db, 'expenses'));
        const refCount = snap.docs.filter((d) => {
          const exp = d.data() as Omit<ExpenseItem, 'id'>;
          return exp.paidByUid === placeholder.uid || Boolean(exp.splits?.[placeholder.uid]);
        }).length;
        if (refCount > 0) {
          showToast({
            message: `「${placeholder.displayName}」已有 ${refCount} 筆消費關聯，請先按「合併」轉移至真實旅伴再移除。`,
            tone: 'error',
            durationMs: 4200,
          });
          return;
        }
      }

      const ok = await confirm({
        title: `移除旅伴「${placeholder.displayName}」？`,
        confirmLabel: '移除',
        destructive: true,
      });
      if (ok) {
        await removePlaceholderMember(placeholder.uid);
        showToast({ message: `已移除「${placeholder.displayName}」`, tone: 'info' });
      }
    } catch {
      showToast({ message: '移除旅伴失敗，請稍後再試', tone: 'error' });
    } finally {
      setCompanionBusy(false);
    }
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: '登出目前帳號？',
      description: `目前登入為 ${myDisplayName}（${user?.email ?? ''}）。登出後需重新使用 Google 帳號驗證。`,
      confirmLabel: '登出',
      destructive: true,
    });
    if (ok) {
      closeSettings();
      await signOutUser();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="系統與行程設定"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
    >
      <button
        type="button"
        onClick={closeSettings}
        aria-label="關閉設定"
        className="absolute inset-0 bg-rock-dark/35 backdrop-blur-[2px] animate-fade-in"
      />

      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-sheet-safe sm:pb-6 max-h-[90dvh] flex flex-col shadow-sheet animate-sheet-up">
        <div className="w-10 h-1 rounded-full bg-sand-shell/30 mx-auto mb-3 sm:hidden shrink-0" />

        {/* Modal Header */}
        <div className="flex items-center justify-between mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-sea-foam text-net-blue flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-rock-dark leading-tight">設定與管理</h2>
              <p className="text-[11px] text-sand-ink">暱稱、旅伴名單、匯率與免稅偏好</p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeSettings}
            aria-label="關閉設定視窗"
            className="p-2 rounded-full bg-canvas text-sand-ink hover:text-rock-dark"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain space-y-4 pr-0.5">
          {/* 1. My Profile & Nickname */}
          <section className="bg-canvas rounded-2xl p-4 border border-sea-foam/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={myDisplayName}
                    className="w-11 h-11 rounded-full object-cover border-2 border-white shadow-sm shrink-0"
                  />
                ) : (
                  <span className="w-11 h-11 rounded-full bg-net-blue text-white font-bold text-base flex items-center justify-center shrink-0">
                    {myDisplayName.slice(0, 1)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-rock-dark truncate">{myDisplayName}</p>
                  <p className="text-xs text-sand-ink truncate">{user?.email}</p>
                </div>
              </div>

              <span
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${
                  isOffline
                    ? 'bg-terracotta/15 text-terracotta-ink'
                    : 'bg-sea-foam text-net-blue'
                }`}
              >
                {isOffline ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
                {isOffline ? '離線快取' : '即時同步'}
              </span>
            </div>

            {user && renamingUid === user.uid ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleRenameSubmit(user.uid);
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  placeholder="輸入你想在行程中顯示的暱稱..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-net-blue text-base sm:text-xs text-rock-dark outline-none"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-net-blue text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  儲存
                </button>
                <button
                  type="button"
                  onClick={() => setRenamingUid(null)}
                  className="p-2 rounded-xl bg-white text-sand-ink border border-sea-foam shrink-0"
                  aria-label="取消修改暱稱"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!user) return;
                  setRenamingUid(user.uid);
                  setRenameDraft(myDisplayName);
                }}
                className="w-full py-2 px-3 rounded-xl bg-white border border-sea-foam/70 text-xs font-semibold text-net-blue hover:bg-sea-foam/35 transition flex items-center justify-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                修改我的顯示暱稱（同步至分帳、清單與記事）
              </button>
            )}
          </section>

          {/* 2. Companions Management */}
          <section
            ref={companionsRef}
            className="bg-canvas rounded-2xl p-4 border border-sea-foam/60 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-rock-dark flex items-center gap-1.5">
                <Users className="w-4 h-4 text-net-blue" />
                旅伴名單管理（{participants.length} 人）
              </h3>
              <span className="text-[11px] text-sand-ink">登入後自動加入</span>
            </div>

            <div className="space-y-1.5">
              {participants.map((m) => {
                const isRenaming = renamingUid === m.uid && m.uid !== user?.uid;
                const mergeTargets = m.isPlaceholder
                  ? realLoggedMembers.filter((rm) => rm.uid !== user?.uid)
                  : [];
                const selectedMergeUid = mergeSelections[m.uid] ?? mergeTargets[0]?.uid ?? '';
                const selectedMergeTarget = mergeTargets.find((rm) => rm.uid === selectedMergeUid) ?? mergeTargets[0];

                return (
                  <div
                    key={m.uid}
                    className="bg-white px-3 py-2 rounded-xl border border-sea-foam/60 text-xs"
                  >
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameSubmit(m.uid);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-canvas border border-net-blue text-base sm:text-xs text-rock-dark outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="儲存名稱"
                          className="p-2 rounded-lg bg-net-blue text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingUid(null)}
                          aria-label="取消改名"
                          className="p-2 rounded-lg bg-canvas text-sand-ink"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-rock-dark truncate">
                          {m.displayName}
                          {m.uid === user?.uid && (
                            <span className="ml-1.5 text-[10px] text-net-blue bg-sea-foam px-1.5 py-0.5 rounded-full">
                              我
                            </span>
                          )}
                          {m.isPlaceholder && (
                            <span className="ml-1.5 text-[10px] text-sand-ink bg-canvas px-1.5 py-0.5 rounded-full">
                              預先新增
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
                          {m.isPlaceholder && selectedMergeTarget && (
                            <div className="flex items-center gap-1">
                              {mergeTargets.length > 1 && (
                                <select
                                  aria-label={`選擇「${m.displayName}」要合併至哪位旅伴`}
                                  value={selectedMergeTarget.uid}
                                  onChange={(e) =>
                                    setMergeSelections((prev) => ({
                                      ...prev,
                                      [m.uid]: e.target.value,
                                    }))
                                  }
                                  className="px-1.5 py-1 rounded-lg bg-canvas border border-sea-foam text-[11px] font-medium text-rock-dark outline-none focus:border-net-blue"
                                >
                                  {mergeTargets.map((target) => (
                                    <option key={target.uid} value={target.uid}>
                                      {target.displayName}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                disabled={companionBusy}
                                onClick={() => void handleMergePlaceholder(m, selectedMergeTarget)}
                                className="px-2 py-1 rounded-lg bg-sea-foam/75 text-net-blue text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                                title={`將帳目合併至 ${selectedMergeTarget.displayName}`}
                              >
                                <GitMerge className="w-3 h-3" />
                                {mergeTargets.length > 1
                                  ? '合併'
                                  : `合併至 ${selectedMergeTarget.displayName}`}
                              </button>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={companionBusy}
                            onClick={() => {
                              setRenamingUid(m.uid);
                              setRenameDraft(m.displayName);
                            }}
                            className="p-1.5 rounded-lg text-sand-ink hover:text-net-blue disabled:opacity-50"
                            aria-label={`修改${m.displayName}暱稱`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {m.isPlaceholder && (
                            <button
                              type="button"
                              disabled={companionBusy}
                              onClick={() => void handleRemovePlaceholder(m)}
                              className="p-1.5 rounded-lg text-sand-ink hover:text-terracotta-ink disabled:opacity-50"
                              aria-label={`移除${m.displayName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newCompanionName.trim() || companionBusy) return;
                setCompanionBusy(true);
                try {
                  await addCompanionPlaceholder(newCompanionName);
                  setNewCompanionName('');
                  showToast({ message: '已新增預先旅伴', tone: 'success' });
                } catch {
                  showToast({ message: '新增預先旅伴失敗，請稍後再試', tone: 'error' });
                } finally {
                  setCompanionBusy(false);
                }
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newCompanionName}
                onChange={(e) => setNewCompanionName(e.target.value)}
                placeholder="旅伴還沒登入？先手動新增名字..."
                className="flex-1 px-3 py-2 rounded-xl bg-white border border-sea-foam/70 text-base sm:text-xs outline-none focus:border-net-blue"
              />
              <button
                type="submit"
                disabled={!newCompanionName.trim() || companionBusy}
                className="px-3 py-2 rounded-xl bg-net-blue text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                新增
              </button>
            </form>
          </section>

          {/* 3. Currency & Tax-Free Preferences */}
          <section
            ref={preferencesRef}
            className="bg-canvas rounded-2xl p-4 border border-sea-foam/60 space-y-3"
          >
            <h3 className="text-xs font-bold text-rock-dark">匯率與免稅偏好設定</h3>

            {/* Exchange Rate Lock */}
            <div className="bg-white rounded-xl p-3 border border-sea-foam/60 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs">
                  <p className="font-semibold text-rock-dark">即時匯率（Open Exchange）</p>
                  <p className="text-[11px] text-sand-ink tabular-nums">
                    1 JPY ≈ {liveRate.toFixed(4)} TWD
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshRate()}
                  disabled={rateLoading}
                  className="px-2.5 py-1.5 rounded-lg bg-canvas text-net-blue text-xs font-semibold inline-flex items-center gap-1"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${rateLoading ? 'animate-spin' : ''}`} />
                  更新
                </button>
              </div>

              <div className="pt-2 border-t border-sea-foam/50 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setLocked(!isLocked)}
                  className="flex items-center gap-2 text-left"
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      isLocked
                        ? 'bg-net-blue text-white'
                        : 'bg-canvas text-sand-ink border border-sea-foam'
                    }`}
                  >
                    {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-rock-dark">鎖定自訂換匯成本</p>
                    <p className="text-[10px] text-sand-ink">同步套用至換算器與分帳</p>
                  </div>
                </button>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.0001"
                  value={customRate}
                  onChange={(e) => {
                    setCustomRate(e.target.value);
                    if (!isLocked) setLocked(true);
                  }}
                  onBlur={() => {
                    const parsed = parseFloat(customRate);
                    if (isLocked && (Number.isNaN(parsed) || parsed <= 0)) {
                      setLocked(false);
                    }
                  }}
                  aria-label="自訂匯率"
                  className={`w-24 text-right text-base sm:text-xs font-semibold tabular-nums px-2.5 py-1.5 rounded-xl border outline-none ${
                    isLocked
                      ? 'bg-white border-net-blue text-net-blue'
                      : 'bg-canvas border-sea-foam text-sand-ink'
                  }`}
                />
              </div>
            </div>

            {/* Tax-free Pricing Mode */}
            <div className="bg-white rounded-xl p-3 border border-sea-foam/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Percent className="w-4 h-4 text-net-blue shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-rock-dark">購物免稅單價基準</p>
                  <p className="text-[10px] text-sand-ink">日本門市標價多為含稅 ¥5,500 門檻</p>
                </div>
              </div>
              <div className="flex items-center gap-1 bg-canvas p-0.5 rounded-lg border border-sea-foam/70 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => setPriceIncludesTax(true)}
                  className={`px-2 py-1 rounded-md font-semibold transition ${
                    priceIncludesTax ? 'bg-net-blue text-white' : 'text-sand-ink'
                  }`}
                >
                  含稅 ¥5,500
                </button>
                <button
                  type="button"
                  onClick={() => setPriceIncludesTax(false)}
                  className={`px-2 py-1 rounded-md font-semibold transition ${
                    !priceIncludesTax ? 'bg-net-blue text-white' : 'text-sand-ink'
                  }`}
                >
                  未稅 ¥5,000
                </button>
              </div>
            </div>
          </section>

          {/* 4. Shopping Photo Storage Quota Monitor */}
          <PhotoStorageMonitorCard />

          {/* 5. App Version & In-App Update */}
          <section className="bg-canvas rounded-2xl p-4 border border-sea-foam/60 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Smartphone className="w-4 h-4 text-net-blue shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-rock-dark">App 版本與即時更新</p>
                  <p className="text-[11px] text-sand-ink truncate tabular-nums">
                    {appVersion}
                    {appBuildTime ? ` · ${appBuildTime}` : ''}
                  </p>
                </div>
              </div>
              <span className="shrink-0 px-2 py-0.5 rounded-full bg-white border border-sea-foam text-[10px] font-semibold text-sea-ink">
                {isStandaloneApp ? 'App 模式' : '網頁模式'}
              </span>
            </div>

            {needRefresh ? (
              <button
                type="button"
                disabled={applyingUpdate}
                onClick={() => void applyUpdate()}
                className="w-full py-2.5 px-3 rounded-xl bg-net-blue text-white text-xs font-semibold hover:bg-net-blue/90 transition flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {applyingUpdate ? '正在套用新版本...' : '發現新版本！點此立即在 App 內更新'}
              </button>
            ) : (
              <button
                type="button"
                disabled={checkingUpdate || isOffline}
                onClick={async () => {
                  const res = await checkForUpdates();
                  if (res === 'update_available') {
                    showToast({ message: '偵測到新版本，請點「立即更新」套用！', tone: 'success' });
                  } else if (res === 'unsupported') {
                    showToast({ message: '目前為開發／預覽環境，請從線上網址檢查更新', tone: 'info' });
                  } else {
                    showToast({ message: `目前已是最新版本（${appVersion}）`, tone: 'success' });
                  }
                }}
                className="w-full py-2 px-3 rounded-xl bg-white border border-sea-foam/70 text-xs font-semibold text-net-blue hover:bg-sea-foam/35 transition flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                {checkingUpdate ? '正在檢查新版本...' : '檢查並更新至最新版'}
              </button>
            )}

            <p className="text-[10px] text-sand-ink leading-relaxed">
              Android 獨立 App 與 iPhone Safari「加入主畫面」皆支援直接於 App 內熱更新，無須重新下載安裝。
            </p>
          </section>

          {/* 5. Collapsible Admin & Whitelist Console Quick Links */}
          <section
            ref={adminRef}
            className="bg-canvas rounded-2xl border border-sea-foam/60 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => setAdminExpanded((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-sea-foam/25 transition"
            >
              <span className="text-xs font-bold text-rock-dark flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-net-blue" />
                後台管理快捷路徑（白名單／API 金鑰／部署）
              </span>
              {adminExpanded ? (
                <ChevronUp className="w-4 h-4 text-sand-ink" />
              ) : (
                <ChevronDown className="w-4 h-4 text-sand-ink" />
              )}
            </button>

            {adminExpanded && (
              <div className="px-3 pb-3 space-y-1.5 border-t border-sea-foam/50 pt-2.5">
                {ADMIN_LINKS.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 bg-white px-3 py-2.5 rounded-xl border border-sea-foam/60 hover:border-net-blue/40 transition"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-net-blue truncate">{link.label}</p>
                      <p className="text-[11px] text-sand-ink truncate">{link.desc}</p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-sea-ink shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </section>

          {/* 5. Logout Button */}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full py-3 px-4 rounded-2xl bg-terracotta/12 text-terracotta-ink text-sm font-semibold flex items-center justify-center gap-2 hover:bg-terracotta/20 transition"
          >
            <LogOut className="w-4 h-4" />
            登出目前 Google 帳號
          </button>
        </div>
      </div>
    </div>
  );
}
