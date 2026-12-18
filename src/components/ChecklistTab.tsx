import {
  Check,
  Clock,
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
  type ChecklistItem,
  type ChecklistScope,
} from '../types';
import { PageHeader } from './PageHeader';

export function ChecklistTab() {
  const { user, members } = useAuth();
  const { showToast } = useUi();

  const {
    items: allItems,
    addItem,
    batchAddItems,
    updateItem,
    deleteItem,
  } = useFirestoreCollection<ChecklistItem>('checklists', (a, b) => {
    if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  const [scope, setScope] = useState<ChecklistScope>('shared');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<string>('證件');
  const [newDueHint, setNewDueHint] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');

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
    if (selectedCategory === '全部') return scopedItems;
    return scopedItems.filter((item) => item.category === selectedCategory);
  }, [scopedItems, selectedCategory]);

  const totalCount = scopedItems.length;
  const doneCount = scopedItems.filter((i) => i.isDone).length;
  const progressPct = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  const missingStarters = useMemo(() => {
    const starterList =
      scope === 'shared' ? STARTER_SHARED_CHECKLIST : STARTER_PERSONAL_CHECKLIST;
    const existingTitles = new Set(scopedItems.map((i) => i.title.trim().toLowerCase()));
    return starterList.filter((s) => !existingTitles.has(s.title.trim().toLowerCase()));
  }, [scope, scopedItems]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !user) return;
    setSubmitting(true);
    try {
      await addItem({
        title: newTitle.trim(),
        scope,
        ownerUid: scope === 'personal' ? user.uid : undefined,
        category: newCategory,
        dueHint: newDueHint.trim() || undefined,
        isDone: false,
        createdAt: Date.now(),
      });
      setNewTitle('');
      setNewDueHint('');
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

  const handleSaveEdit = async (item: ChecklistItem) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    try {
      await updateItem(item.id, { title: trimmed });
      setEditingId(null);
      setEditingText('');
    } catch {
      showToast({ message: '更新項目失敗', tone: 'error' });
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

  const handleSeedStarters = async () => {
    if (!user || missingStarters.length === 0) return;
    setSubmitting(true);
    try {
      const now = Date.now();
      await batchAddItems(
        missingStarters.map((entry, idx) => ({
          title: entry.title,
          scope,
          ownerUid: scope === 'personal' ? user.uid : undefined,
          category: entry.category,
          dueHint: entry.dueHint,
          effortHint: entry.effortHint,
          isDone: false,
          // Subtract idx so earlier/more urgent items sort to the top (descending createdAt)
          createdAt: now - idx,
        }))
      );
      showToast({
        message: `已補齊 ${missingStarters.length} 項福岡冬季行前範本（自動跳過重複）`,
        tone: 'success',
      });
    } catch {
      showToast({ message: '匯入失敗，請稍後再試', tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-canvas pb-nav-safe">
      <PageHeader title="行前準備" subtitle="出發前一起核對證件、預約與行李" />

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Progress Summary Card */}
        <section className="bg-white rounded-3xl p-4 shadow-card border border-sea-foam/60">
          <div className="flex items-end justify-between mb-2.5">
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
            {totalCount > 0 && doneCount === totalCount ? (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-sea-foam text-net-blue inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                全部準備完成
              </span>
            ) : totalCount > 0 && missingStarters.length > 0 ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSeedStarters()}
                className="text-[11px] font-semibold px-3 py-1.5 rounded-full bg-sea-foam/80 text-net-blue hover:bg-sea-foam transition inline-flex items-center gap-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                補齊完整範本 (+{missingStarters.length})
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
                  ? '新增共同待辦（例：Visit Japan Web、eSIM）'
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
          </div>
        </form>

        {/* Category Filter Pills */}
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
        </div>

        {/* Checklist Items */}
        {scopedItems.length === 0 ? (
          <div className="bg-white rounded-3xl p-7 text-center shadow-card border border-sea-foam/60">
            <Sparkles className="w-8 h-8 text-sea-blue mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-rock-dark mb-1">
              {scope === 'shared' ? '共同待辦清單目前是空的' : '個人行李清單目前是空的'}
            </p>
            <p className="text-xs text-sand-ink mb-4">
              可以手動新增項目，或一鍵匯入福岡行前常用範本！
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSeedStarters()}
              className="px-4 py-2.5 rounded-xl bg-sea-foam text-net-blue text-xs font-semibold hover:bg-sea-foam/80 transition"
            >
              一鍵匯入福岡行前常用清單
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center text-xs text-sand-ink border border-sea-foam/60">
            「{selectedCategory}」分類下暫無待辦項目。
          </div>
        ) : (
          <ul className="space-y-2">
            {filteredItems.map((item) => {
              const isEditing = editingId === item.id;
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
                      className="flex-1 flex items-center gap-1.5 min-w-0"
                    >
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
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(item.id);
                            setEditingText(item.title);
                          }}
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
