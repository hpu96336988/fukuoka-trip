import {
  Check,
  Clock,
  ExternalLink,
  EyeOff,
  Link2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useUi } from '../contexts/UiContext';
import { useFirestoreCollection } from '../hooks/useFirestoreCollection';
import {
  CHECKLIST_CATEGORIES,
  STARTER_PERSONAL_CHECKLIST,
  STARTER_SHARED_CHECKLIST,
  isSafeExternalUrl,
  normalizeExternalUrl,
  type ChecklistItem,
  type ChecklistLink,
  type ChecklistScope,
  type StarterChecklistEntry,
} from '../types';
import { PageHeader } from './PageHeader';

function normalizeChecklistKey(title: string): string {
  // Strip parenthetical suffix variance so minor starter wording refinements still match existing items
  return title.trim().toLowerCase().replace(/[（(][^）)]*[）)]/g, '').trim();
}

function defaultLinkLabel(url: string): string {
  try {
    const host = new URL(url.trim()).hostname.replace(/^www\./i, '');
    return host || '開啟網頁';
  } catch {
    return '開啟網頁';
  }
}

export function ChecklistTab() {
  const { user, members } = useAuth();
  const { showToast } = useUi();

  const {
    items: allItems,
    addItem,
    batchAddItems,
    batchUpdateItems,
    updateItem,
    deleteItem,
  } = useFirestoreCollection<ChecklistItem>('checklists', (a, b) => {
    if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  const [scope, setScope] = useState<ChecklistScope>('shared');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [hideCompleted, setHideCompleted] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>('證件');
  const [newDueHint, setNewDueHint] = useState<string>('');
  const [showAddLink, setShowAddLink] = useState(false);
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');
  const [editingDueHint, setEditingDueHint] = useState<string>('');
  const [editingLinks, setEditingLinks] = useState<ChecklistLink[]>([]);
  const [editNewLinkLabel, setEditNewLinkLabel] = useState<string>('');
  const [editNewLinkUrl, setEditNewLinkUrl] = useState<string>('');
  const [savingEdit, setSavingEdit] = useState(false);

  const currentMember = members.find((m) => m.uid === user?.uid);
  const currentUserName =
    currentMember?.displayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    '旅伴';

  const scopedItems = useMemo(() => {
    return allItems.filter((item) => {
      if (scope === 'shared') return item.scope === 'shared';
      return item.scope === 'personal' && item.ownerUid === user?.uid;
    });
  }, [allItems, scope, user?.uid]);

  const filteredItems = useMemo(() => {
    return scopedItems.filter((item) => {
      if (hideCompleted && item.isDone) return false;
      if (selectedCategory !== '全部' && item.category !== selectedCategory) return false;
      return true;
    });
  }, [scopedItems, selectedCategory, hideCompleted]);

  const totalCount = scopedItems.length;
  const doneCount = scopedItems.filter((i) => i.isDone).length;
  const progressPct = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  const { missingStarters, enrichableUpdates } = useMemo(() => {
    const starterList =
      scope === 'shared' ? STARTER_SHARED_CHECKLIST : STARTER_PERSONAL_CHECKLIST;

    const existingByExact = new Map<string, ChecklistItem>();
    const existingByNormalized = new Map<string, ChecklistItem>();
    for (const item of scopedItems) {
      existingByExact.set(item.title.trim().toLowerCase(), item);
      existingByNormalized.set(normalizeChecklistKey(item.title), item);
    }

    const missing: StarterChecklistEntry[] = [];
    const updates: { id: string; data: Partial<Omit<ChecklistItem, 'id'>> }[] = [];

    for (const starter of starterList) {
      const matched =
        existingByExact.get(starter.title.trim().toLowerCase()) ??
        existingByNormalized.get(normalizeChecklistKey(starter.title));

      if (!matched) {
        missing.push(starter);
        continue;
      }

      const patch: Partial<Omit<ChecklistItem, 'id'>> = {};
      if (starter.links && starter.links.length > 0 && (!matched.links || matched.links.length === 0)) {
        patch.links = starter.links;
      }
      if (!matched.dueHint && starter.dueHint) {
        patch.dueHint = starter.dueHint;
      }
      if (!matched.effortHint && starter.effortHint) {
        patch.effortHint = starter.effortHint;
      }
      if (Object.keys(patch).length > 0) {
        updates.push({ id: matched.id, data: patch });
      }
    }

    return { missingStarters: missing, enrichableUpdates: updates };
  }, [scope, scopedItems]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !newTitle.trim() || !user) return;

    let links: ChecklistLink[] | undefined;
    if (showAddLink && newLinkUrl.trim()) {
      const normalized = normalizeExternalUrl(newLinkUrl);
      if (normalized.error || !normalized.url) {
        showToast({ message: normalized.error ?? '網址格式不正確', tone: 'error' });
        return;
      }
      links = [
        {
          label: newLinkLabel.trim() || defaultLinkLabel(normalized.url),
          url: normalized.url,
        },
      ];
    }

    setSubmitting(true);
    try {
      await addItem({
        title: newTitle.trim(),
        scope,
        ownerUid: scope === 'personal' ? user.uid : undefined,
        category: newCategory,
        dueHint: newDueHint.trim() || undefined,
        links,
        isDone: false,
        createdAt: Date.now(),
      });
      setNewTitle('');
      setNewDueHint('');
      setNewLinkLabel('');
      setNewLinkUrl('');
      setShowAddLink(false);
    } catch {
      showToast({ message: '新增項目失敗，請稍後再試', tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (item: ChecklistItem) => {
    const nextDone = !item.isDone;
    try {
      await updateItem(item.id, {
        isDone: nextDone,
        completedBy: nextDone ? currentUserName : undefined,
      });
    } catch {
      showToast({ message: '更新狀態失敗', tone: 'error' });
    }
  };

  const startEditing = (item: ChecklistItem) => {
    setEditingId(item.id);
    setEditingText(item.title);
    setEditingDueHint(item.dueHint ?? '');
    setEditingLinks(item.links ? [...item.links] : []);
    setEditNewLinkLabel('');
    setEditNewLinkUrl('');
  };

  const handleAddEditingLink = () => {
    if (!editNewLinkUrl.trim()) return;
    const normalized = normalizeExternalUrl(editNewLinkUrl);
    if (normalized.error || !normalized.url) {
      showToast({ message: normalized.error ?? '網址格式不正確', tone: 'error' });
      return;
    }
    setEditingLinks((prev) => [
      ...prev,
      {
        label: editNewLinkLabel.trim() || defaultLinkLabel(normalized.url!),
        url: normalized.url!,
      },
    ]);
    setEditNewLinkLabel('');
    setEditNewLinkUrl('');
  };

  const handleSaveEdit = async (item: ChecklistItem) => {
    const trimmed = editingText.trim();
    if (!trimmed || savingEdit) return;

    const finalLinks = [...editingLinks];
    if (editNewLinkUrl.trim()) {
      const normalized = normalizeExternalUrl(editNewLinkUrl);
      if (normalized.error || !normalized.url) {
        showToast({ message: normalized.error ?? '網址格式不正確', tone: 'error' });
        return;
      }
      finalLinks.push({
        label: editNewLinkLabel.trim() || defaultLinkLabel(normalized.url),
        url: normalized.url,
      });
    }

    setSavingEdit(true);
    try {
      await updateItem(item.id, {
        title: trimmed,
        dueHint: editingDueHint.trim() || undefined,
        links: finalLinks.length > 0 ? finalLinks : undefined,
      });
      setEditingId(null);
      setEditingText('');
      setEditingDueHint('');
      setEditingLinks([]);
      setEditNewLinkLabel('');
      setEditNewLinkUrl('');
    } catch {
      showToast({ message: '更新項目失敗', tone: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteWithUndo = async (item: ChecklistItem) => {
    const snapshot: Omit<ChecklistItem, 'id'> = {
      title: item.title,
      scope: item.scope,
      ownerUid: item.ownerUid,
      category: item.category,
      dueHint: item.dueHint,
      effortHint: item.effortHint,
      links: item.links,
      isDone: item.isDone,
      completedBy: item.completedBy,
      createdAt: item.createdAt,
    };
    try {
      await deleteItem(item.id);
      showToast({
        message: `已刪除「${item.title}」`,
        tone: 'info',
        actionLabel: '復原',
        onAction: async () => {
          await addItem(snapshot);
        },
      });
    } catch {
      showToast({ message: '刪除失敗，請稍後再試', tone: 'error' });
    }
  };

  const handleSeedAndEnrich = async () => {
    if (!user || (missingStarters.length === 0 && enrichableUpdates.length === 0)) return;
    setSubmitting(true);
    try {
      let added = 0;
      let enriched = 0;

      if (missingStarters.length > 0) {
        const now = Date.now();
        added = await batchAddItems(
          missingStarters.map((entry, idx) => ({
            title: entry.title,
            scope,
            ownerUid: scope === 'personal' ? user.uid : undefined,
            category: entry.category,
            dueHint: entry.dueHint,
            effortHint: entry.effortHint,
            links: entry.links,
            isDone: false,
            // Subtract idx so earlier/more urgent items sort to the top (descending createdAt)
            createdAt: now - idx,
          }))
        );
      }

      if (enrichableUpdates.length > 0) {
        enriched = await batchUpdateItems(enrichableUpdates);
      }

      const parts: string[] = [];
      if (added > 0) parts.push(`新增 ${added} 項範本`);
      if (enriched > 0) parts.push(`補上 ${enriched} 項官方連結與時程`);
      showToast({
        message: `已完成：${parts.join('、')}`,
        tone: 'success',
      });
    } catch {
      showToast({ message: '同步範本失敗，請稍後再試', tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const syncActionLabel = useMemo(() => {
    if (missingStarters.length > 0 && enrichableUpdates.length > 0) {
      return `補齊範本與連結 (+${missingStarters.length} / 補 ${enrichableUpdates.length})`;
    }
    if (missingStarters.length > 0) {
      return `補齊完整範本 (+${missingStarters.length})`;
    }
    if (enrichableUpdates.length > 0) {
      return `補齊官方連結 (${enrichableUpdates.length} 筆)`;
    }
    return null;
  }, [missingStarters.length, enrichableUpdates.length]);

  return (
    <div className="min-h-[100dvh] bg-canvas pb-nav-safe">
      <PageHeader title="行前準備" subtitle="出發前一起核對證件、預約、連結與行李" />

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Progress Summary Card */}
        <section className="bg-white rounded-3xl p-4 shadow-card border border-sea-foam/60">
          <div className="flex items-end justify-between gap-2 mb-2.5 flex-wrap">
            <div>
              <span className="text-xs font-medium text-sand-ink">
                {scope === 'shared' ? '共同待辦完成進度' : '我的個人行李進度'}
              </span>
              <div className="flex items-baseline gap-2 mt-0.5 tabular-nums">
                <span className="text-2xl font-bold text-net-blue">
                  {doneCount} / {totalCount}
                </span>
                <span className="text-xs font-semibold text-sea-ink">{progressPct}%</span>
              </div>
            </div>
            {totalCount > 0 && doneCount === totalCount && !syncActionLabel ? (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sea-foam text-net-blue inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                全部準備完成
              </span>
            ) : totalCount > 0 && syncActionLabel ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSeedAndEnrich()}
                className="text-[11px] font-semibold px-3 py-1.5 rounded-full bg-sea-foam/80 text-net-blue hover:bg-sea-foam transition inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                {syncActionLabel}
              </button>
            ) : null}
          </div>
          <div className="h-2.5 w-full rounded-full bg-sea-foam overflow-hidden">
            <div
              className="h-full rounded-full bg-sea-blue transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </section>

        {/* Scope Sub-tabs */}
        <div className="grid grid-cols-2 gap-1.5 bg-white p-1.5 rounded-2xl border border-sea-foam/60 shadow-sm">
          <button
            type="button"
            onClick={() => {
              setScope('shared');
              setSelectedCategory('全部');
            }}
            className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              scope === 'shared'
                ? 'bg-net-blue text-white shadow-sm'
                : 'text-sand-ink hover:text-rock-dark'
            }`}
          >
            <Users className="w-4 h-4" />
            共同待辦
          </button>
          <button
            type="button"
            onClick={() => {
              setScope('personal');
              setSelectedCategory('全部');
            }}
            className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
              scope === 'personal'
                ? 'bg-net-blue text-white shadow-sm'
                : 'text-sand-ink hover:text-rock-dark'
            }`}
          >
            <User className="w-4 h-4" />
            個人清單（僅自己可見）
          </button>
        </div>

        {/* Quick Add Form */}
        <form
          onSubmit={handleAdd}
          className="bg-white rounded-2xl p-3 shadow-card border border-sea-foam/60 space-y-2.5"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={
                scope === 'shared'
                  ? '新增共同待辦（例：預約餐廳、買 eSIM）'
                  : '新增個人行李或待辦（例：護照、行動電源）'
              }
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark placeholder:text-sand-ink/80 outline-none focus:border-net-blue"
            />
            <button
              type="submit"
              disabled={submitting || !newTitle.trim()}
              className="px-4 py-2.5 rounded-xl bg-net-blue text-white text-sm font-semibold flex items-center gap-1 shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              新增
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[11px] text-sand-ink shrink-0 mr-1">分類：</span>
            {CHECKLIST_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNewCategory(cat)}
                className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium transition ${
                  newCategory === cat
                    ? 'bg-sea-foam text-net-blue font-semibold'
                    : 'bg-canvas text-sand-ink'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[11px] text-sand-ink shrink-0 mr-1">時程：</span>
            {['', '現在立刻', '出發前 2–4 週', '出發前 1 週', '出發前 2–3 天', '前一天'].map(
              (hint) => (
                <button
                  key={hint || 'none'}
                  type="button"
                  onClick={() => setNewDueHint(hint)}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium transition ${
                    newDueHint === hint
                      ? 'bg-shell-purple/45 text-rock-dark font-semibold'
                      : 'bg-canvas text-sand-ink'
                  }`}
                >
                  {hint || '不指定'}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() =>
                setShowAddLink((prev) => {
                  if (prev) {
                    setNewLinkLabel('');
                    setNewLinkUrl('');
                  }
                  return !prev;
                })
              }
              className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition ml-auto ${
                showAddLink
                  ? 'bg-sea-foam text-net-blue'
                  : 'bg-canvas text-sand-ink hover:text-net-blue'
              }`}
            >
              <Link2 className="w-3 h-3" />
              {showAddLink ? '收起網址' : '附網頁連結'}
            </button>
          </div>
          {showAddLink && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-sea-foam/50">
              <input
                type="text"
                value={newLinkLabel}
                onChange={(e) => setNewLinkLabel(e.target.value)}
                placeholder="按鈕名稱（例：官網訂位）"
                className="px-3 py-2 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark placeholder:text-sand-ink/80 outline-none focus:border-net-blue"
              />
              <input
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                placeholder="貼上網址（例：tabelog.com/...，自動補 https://）"
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark placeholder:text-sand-ink/80 outline-none focus:border-net-blue"
              />
            </div>
          )}
        </form>

        {/* Category Filter Pills + Hide Completed Toggle */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {['全部', ...CHECKLIST_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                selectedCategory === cat
                  ? 'bg-sea-foam text-net-blue border-net-blue/30 font-semibold'
                  : 'bg-white text-sand-ink border-sea-foam/60'
              }`}
            >
              {cat}
            </button>
          ))}
          {doneCount > 0 && (
            <button
              type="button"
              onClick={() => setHideCompleted((prev) => !prev)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border inline-flex items-center gap-1 transition ml-auto ${
                hideCompleted
                  ? 'bg-net-blue text-white border-net-blue font-semibold'
                  : 'bg-white text-sand-ink border-sea-foam/60'
              }`}
            >
              <EyeOff className="w-3 h-3" />
              只看未完成
            </button>
          )}
        </div>

        {/* Checklist Items */}
        {scopedItems.length === 0 ? (
          <div className="bg-white rounded-3xl p-7 text-center shadow-card border border-sea-foam/60">
            <Sparkles className="w-8 h-8 text-sea-blue mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-rock-dark mb-1">
              {scope === 'shared' ? '共同待辦清單目前是空的' : '個人行李清單目前是空的'}
            </p>
            <p className="text-xs text-sand-ink mb-4">
              可以手動新增項目，或一鍵匯入附官方連結與時程的行前完整範本！
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSeedAndEnrich()}
              className="px-4 py-2.5 rounded-xl bg-sea-foam text-net-blue text-xs font-semibold hover:bg-sea-foam/80 transition"
            >
              一鍵匯入行前完整清單（含官方網頁連結）
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center text-xs text-sand-ink border border-sea-foam/60">
            {hideCompleted
              ? '目前篩選條件下的項目都已經完成了！'
              : `「${selectedCategory}」分類下暫無待辦項目。`}
          </div>
        ) : (
          <ul className="space-y-2">
            {filteredItems.map((item) => {
              const isEditing = editingId === item.id;
              const safeLinks = (item.links ?? []).filter((l) => isSafeExternalUrl(l.url));
              return (
                <li
                  key={item.id}
                  className={`bg-white rounded-2xl p-3.5 shadow-card border transition flex items-start gap-3 ${
                    item.isDone ? 'border-sea-foam/40 opacity-75' : 'border-sea-foam/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void handleToggle(item)}
                    aria-label={item.isDone ? '取消完成' : '標記完成'}
                    className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                      item.isDone
                        ? 'bg-net-blue border-net-blue text-white'
                        : 'border-sea-blue/70 bg-white'
                    }`}
                  >
                    {item.isDone && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </button>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleSaveEdit(item);
                      }}
                      className="flex-1 min-w-0 space-y-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-canvas border border-net-blue text-base sm:text-sm text-rock-dark outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="儲存修改"
                          className="p-2 rounded-xl bg-net-blue text-white shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditingText('');
                          }}
                          aria-label="取消編輯"
                          className="p-2 rounded-xl bg-canvas text-sand-ink shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <input
                        type="text"
                        value={editingDueHint}
                        onChange={(e) => setEditingDueHint(e.target.value)}
                        placeholder="建議時程（例：出發前 1 週）"
                        className="w-full px-2.5 py-1.5 rounded-xl bg-canvas border border-sea-foam/80 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
                      />

                      {editingLinks.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {editingLinks.map((link, idx) => (
                            <span
                              key={`${link.url}-${idx}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sea-foam/65 text-net-blue text-[11px] font-medium"
                            >
                              <span className="truncate max-w-[160px]">{link.label}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingLinks((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="移除連結"
                                className="text-net-blue/70 hover:text-terracotta-ink"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-1.5">
                        <input
                          type="text"
                          value={editNewLinkLabel}
                          onChange={(e) => setEditNewLinkLabel(e.target.value)}
                          placeholder="新增連結名稱（選填）"
                          className="sm:w-32 px-2.5 py-1.5 rounded-xl bg-canvas border border-sea-foam/80 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
                        />
                        <div className="flex-1 flex gap-1.5">
                          <input
                            type="text"
                            inputMode="url"
                            autoCapitalize="none"
                            autoCorrect="off"
                            value={editNewLinkUrl}
                            onChange={(e) => setEditNewLinkUrl(e.target.value)}
                            placeholder="新增網址（自動補 https://）"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-canvas border border-sea-foam/80 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
                          />
                          <button
                            type="button"
                            onClick={handleAddEditingLink}
                            disabled={!editNewLinkUrl.trim()}
                            className="px-2.5 py-1.5 rounded-xl bg-sea-foam text-net-blue text-xs font-semibold shrink-0 disabled:opacity-40"
                          >
                            + 連結
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div
                        onClick={() => void handleToggle(item)}
                        className="flex-1 min-w-0 cursor-pointer"
                      >
                        <p
                          className={`text-sm font-medium leading-snug ${
                            item.isDone ? 'line-through text-sand-ink' : 'text-rock-dark'
                          }`}
                        >
                          {item.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sea-foam/75 text-net-blue">
                            {item.category}
                          </span>
                          {item.dueHint && (
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                item.dueHint.includes('立刻')
                                  ? 'bg-terracotta/18 text-terracotta-ink'
                                  : 'bg-shell-purple/35 text-rock-dark'
                              }`}
                            >
                              <Clock className="w-2.5 h-2.5" />
                              {item.dueHint}
                            </span>
                          )}
                          {item.effortHint && (
                            <span className="text-[10px] text-sand-ink">
                              {item.effortHint}
                            </span>
                          )}
                          {scope === 'shared' && item.isDone && item.completedBy && (
                            <span className="text-[11px] text-sea-ink font-medium">
                              ✓ {item.completedBy} 已完成
                            </span>
                          )}
                        </div>

                        {safeLinks.length > 0 && (
                          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                            {safeLinks.map((link, idx) => (
                              <a
                                key={`${link.url}-${idx}`}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-canvas hover:bg-sea-foam/70 border border-sea-foam text-[11px] font-semibold text-net-blue transition"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span>{link.label}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditing(item)}
                          className="p-2 rounded-xl text-sand-ink hover:text-net-blue hover:bg-sea-foam/40 transition"
                          aria-label="編輯項目"
                          title="編輯項目"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteWithUndo(item)}
                          className="p-2 rounded-xl text-sand-ink hover:text-terracotta-ink hover:bg-terracotta/10 transition"
                          aria-label="刪除項目"
                          title="刪除項目"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
