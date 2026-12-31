import {
  Building2,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Maximize2,
  MessageSquareText,
  Pencil,
  Plane,
  Plus,
  ShoppingBag,
  Sparkles,
  Store,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { useUi } from '../contexts/UiContext';
import { useFirestoreCollection } from '../hooks/useFirestoreCollection';
import type { QuickNotesSubTab, QuickShoppingDraft } from '../lib/quickLink';
import {
  DEFAULT_JP_CARDS,
  isSafeExternalUrl,
  type NoteItem,
  type NoteType,
  type ShoppingItem,
} from '../types';
import { PageHeader } from './PageHeader';

type NotesSubTab = 'info' | 'shopping' | 'general';

const TAX_FREE_PRETAX_JPY = 5000;
const TAX_FREE_TAX_INCLUDED_JPY = 5500;

interface BigCardState {
  title: string;
  jpText: string;
  subtitle?: string;
}

interface NoteFormModalProps {
  type: NoteType;
  initial?: Partial<NoteItem> | null;
  isEdit?: boolean;
  onClose: () => void;
  onSave: (data: {
    type: NoteType;
    title: string;
    content: string;
    jpText?: string;
    linkUrl?: string;
    code?: string;
    presetId?: string;
  }) => Promise<void>;
}

function NoteFormModal({
  type,
  initial,
  isEdit = false,
  onClose,
  onSave,
}: NoteFormModalProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [jpText, setJpText] = useState(initial?.jpText ?? '');
  const [code, setCode] = useState(initial?.code ?? '');
  const [linkUrl, setLinkUrl] = useState(initial?.linkUrl ?? '');
  const [saving, setSaving] = useState(false);

  const labels: Record<NoteType, { heading: string; titlePh: string; contentPh: string }> = {
    flight: {
      heading: isEdit ? '編輯航班資訊' : '新增航班資訊',
      titlePh: '例如：去程 JX840 桃園 TPE → 福岡 FUK',
      contentPh: '例如：第 1 航廈｜10:30 起飛 → 13:50 抵達｜訂位代號 ABC123',
    },
    hotel: {
      heading: isEdit ? '編輯飯店資訊' : '新增飯店資訊',
      titlePh: '例如：博多東急 REI 飯店',
      contentPh: '例如：Check-in 15:00 / Check-out 10:00｜博多站博多口步行 3 分鐘',
    },
    voucher: {
      heading: isEdit ? '編輯預約憑證' : '新增預約憑證／快捷連結',
      titlePh: '例如：由布院之森 JR 車票、Visit Japan Web',
      contentPh: '取票地點或注意事項（選填）',
    },
    jp_card: {
      heading: isEdit || initial?.presetId ? '編輯日文大字卡' : '新增日文大字卡',
      titlePh: '例如：不要加蔥、3 位用餐',
      contentPh: '中文意思或使用情境說明',
    },
    general: {
      heading: isEdit ? '編輯記事' : '新增自由記事',
      titlePh: '筆記標題（例：必買伴手禮清單、行程備忘）',
      contentPh: '自由寫下想法、注意事項或想分享給旅伴的資訊...',
    },
  };

  const meta = labels[type];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (type === 'jp_card' && !jpText.trim()) return;
    setSaving(true);
    try {
      await onSave({
        type,
        title: title.trim(),
        content: content.trim(),
        jpText: jpText.trim() || undefined,
        code: code.trim() || undefined,
        linkUrl: linkUrl.trim() || undefined,
        presetId: initial?.presetId,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        onClick={onClose}
        aria-label="關閉視窗"
        className="absolute inset-0 bg-rock-dark/35 backdrop-blur-[2px] animate-fade-in"
      />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-sheet-safe sm:pb-6 max-h-[90dvh] overflow-y-auto shadow-sheet animate-sheet-up"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-rock-dark">{meta.heading}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="p-2 rounded-full bg-canvas text-sand-ink hover:text-rock-dark"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">標題 *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={meta.titlePh}
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          {(type === 'hotel' || type === 'jp_card') && (
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">
                {type === 'hotel' ? '日文地址（供「放大給司機看」使用）' : '日文大字內容 *'}
              </label>
              <textarea
                rows={3}
                lang="ja"
                required={type === 'jp_card'}
                value={jpText}
                onChange={(e) => setJpText(e.target.value)}
                placeholder={
                  type === 'hotel'
                    ? '〒812-0011 福岡県福岡市博多区博多駅前1-2-23'
                    : '例：ネギ抜きでお願いします。'
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm font-jp text-rock-dark outline-none focus:border-net-blue resize-none"
              />
            </div>
          )}

          {(type === 'voucher' || type === 'flight' || type === 'hotel') && (
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">
                訂位編號／取票碼（支援一鍵複製）
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="例如：RES-2026-88412"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm font-mono text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          )}

          {(type === 'voucher' || type === 'hotel' || type === 'flight') && (
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">
                外部連結 URL（選填，需以 https:// 開頭）
              </label>
              <input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">
              {type === 'jp_card' ? '中文說明' : '詳細內容／備註'}
            </label>
            <textarea
              rows={type === 'general' ? 5 : 3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={meta.contentPh}
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue resize-none"
            />
          </div>
        </div>

        <div className="flex gap-2.5 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-2xl bg-canvas text-sand-ink text-sm font-medium"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-[2] py-3 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float disabled:opacity-60"
          >
            {saving ? '儲存中...' : '儲存'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface ShoppingFormModalProps {
  initial?: ShoppingItem | null;
  draft?: QuickShoppingDraft | null;
  onClose: () => void;
  onSave: (data: {
    itemName: string;
    storeName?: string;
    estimatedJpy: number;
    quantity: number;
    forWhom?: string;
  }) => Promise<void>;
}

function ShoppingFormModal({ initial, draft, onClose, onSave }: ShoppingFormModalProps) {
  const [itemName, setItemName] = useState(initial?.itemName ?? draft?.itemName ?? '');
  const [storeName, setStoreName] = useState(initial?.storeName ?? draft?.storeName ?? '');
  const [priceStr, setPriceStr] = useState(
    initial
      ? String(initial.estimatedJpy)
      : draft?.estimatedJpy !== undefined
        ? String(draft.estimatedJpy)
        : ''
  );
  const [qtyStr, setQtyStr] = useState(
    initial ? String(initial.quantity) : String(draft?.quantity ?? 1)
  );
  const [forWhom, setForWhom] = useState(initial?.forWhom ?? draft?.forWhom ?? '自用');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const estimatedJpy = Math.max(0, Math.round(parseFloat(priceStr) || 0));
    const quantity = Math.max(1, Math.round(parseFloat(qtyStr) || 1));
    setSaving(true);
    try {
      await onSave({
        itemName: itemName.trim(),
        storeName: storeName.trim() || undefined,
        estimatedJpy,
        quantity,
        forWhom: forWhom.trim() || '自用',
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        onClick={onClose}
        aria-label="關閉視窗"
        className="absolute inset-0 bg-rock-dark/35 backdrop-blur-[2px] animate-fade-in"
      />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-sheet-safe sm:pb-6 max-h-[90dvh] overflow-y-auto shadow-sheet animate-sheet-up"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-rock-dark flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-net-blue" />
            {initial ? '編輯購物項目' : '新增購物清單項目'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="p-2 rounded-full bg-canvas text-sand-ink hover:text-rock-dark"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          {!initial && draft && (
            <div className="px-3.5 py-2.5 rounded-2xl bg-sea-foam/65 border border-net-blue/20 text-xs text-net-blue font-medium leading-relaxed">
              已從快捷連結自動帶入商品資訊，確認數量與對象後點「加入清單」即可！
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">品項名稱 *</label>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="例如：明太子仙貝、合利他命 EX Plus"
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">店家名稱</label>
              <input
                type="text"
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="大國藥妝、唐吉訶德"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">自用／代購對象</label>
              <input
                type="text"
                value={forWhom}
                onChange={(e) => setForWhom(e.target.value)}
                placeholder="自用 / 媽媽 / 同事"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">
                預估單價（日幣 ¥）
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                placeholder="1500"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base font-semibold tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">數量</label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={qtyStr}
                onChange={(e) => setQtyStr(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base font-semibold tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-2xl bg-canvas text-sand-ink text-sm font-medium"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-[2] py-3 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float disabled:opacity-60"
          >
            {saving ? '儲存中...' : initial ? '更新項目' : '加入清單'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface NotesTabProps {
  pendingSubTab?: QuickNotesSubTab | null;
  pendingShoppingDraft?: QuickShoppingDraft | null;
  onConsumeQuickAction?: () => void;
}

export function NotesTab({
  pendingSubTab,
  pendingShoppingDraft,
  onConsumeQuickAction,
}: NotesTabProps = {}) {
  const { user, members } = useAuth();
  const { activeRate } = useCurrency();
  const { confirm, showToast, priceIncludesTax, setPriceIncludesTax } = useUi();

  const {
    items: notes,
    addItem: addNote,
    updateItem: updateNote,
    deleteItem: deleteNote,
  } = useFirestoreCollection<NoteItem>('notes', (a, b) => b.updatedAt - a.updatedAt);

  const {
    items: shopping,
    addItem: addShopping,
    updateItem: updateShopping,
    deleteItem: deleteShopping,
  } = useFirestoreCollection<ShoppingItem>('shopping', (a, b) => {
    if (a.isBought !== b.isBought) return a.isBought ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  const [subTab, setSubTab] = useState<NotesSubTab>(
    () => (pendingShoppingDraft ? 'shopping' : pendingSubTab ?? 'info')
  );
  const [bigCard, setBigCard] = useState<BigCardState | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [noteModal, setNoteModal] = useState<{
    open: boolean;
    type: NoteType;
    initial?: Partial<NoteItem> | null;
    editId?: string;
  }>({ open: false, type: 'general' });

  const [shoppingModal, setShoppingModal] = useState<{
    open: boolean;
    initial?: ShoppingItem | null;
    draft?: QuickShoppingDraft | null;
  }>(() =>
    pendingShoppingDraft
      ? { open: true, initial: null, draft: pendingShoppingDraft }
      : { open: false }
  );

  useEffect(() => {
    if (!pendingSubTab && !pendingShoppingDraft) return;
    if (pendingSubTab) {
      setSubTab(pendingSubTab);
    }
    if (pendingShoppingDraft) {
      setSubTab('shopping');
      setShoppingModal({ open: true, initial: null, draft: pendingShoppingDraft });
    }
    onConsumeQuickAction?.();
  }, [pendingSubTab, pendingShoppingDraft, onConsumeQuickAction]);

  // Tax-free calculator state (priceIncludesTax synced globally via Settings / UiContext)
  const [includeBoughtInStore, setIncludeBoughtInStore] = useState<boolean>(false);
  const [taxStoreFilter, setTaxStoreFilter] = useState<string>('__all__');
  const [taxSelectedIds, setTaxSelectedIds] = useState<Set<string>>(new Set());

  const currentMember = members.find((m) => m.uid === user?.uid);
  const currentUserName =
    currentMember?.displayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    '旅伴';

  const flights = useMemo(() => notes.filter((n) => n.type === 'flight'), [notes]);
  const hotels = useMemo(() => notes.filter((n) => n.type === 'hotel'), [notes]);
  const vouchers = useMemo(() => notes.filter((n) => n.type === 'voucher'), [notes]);
  const customJpCards = useMemo(() => notes.filter((n) => n.type === 'jp_card'), [notes]);
  const generalNotes = useMemo(() => notes.filter((n) => n.type === 'general'), [notes]);

  // Hide static presets that have already been customized & saved to Firestore
  const customizedPresetIds = useMemo(() => {
    const set = new Set<string>();
    for (const c of customJpCards) {
      if (c.presetId) set.add(c.presetId);
    }
    return set;
  }, [customJpCards]);

  const remainingPresets = useMemo(
    () => DEFAULT_JP_CARDS.filter((p) => !customizedPresetIds.has(p.id)),
    [customizedPresetIds]
  );

  const storeNames = useMemo(() => {
    const set = new Set<string>();
    for (const item of shopping) {
      if (item.storeName?.trim()) set.add(item.storeName.trim());
    }
    return Array.from(set);
  }, [shopping]);

  // Effective store filter (auto-falls back to '__all__' if store was deleted)
  const effectiveStoreFilter =
    taxStoreFilter === '__all__' ||
    taxStoreFilter === '__selected__' ||
    storeNames.includes(taxStoreFilter)
      ? taxStoreFilter
      : '__all__';

  // Count only currently existing shopping IDs in taxSelectedIds
  const activeTaxSelectedCount = useMemo(
    () => shopping.filter((s) => taxSelectedIds.has(s.id)).length,
    [shopping, taxSelectedIds]
  );

  const taxFreeThreshold = priceIncludesTax ? TAX_FREE_TAX_INCLUDED_JPY : TAX_FREE_PRETAX_JPY;

  const taxFreeCalculation = useMemo(() => {
    let targetItems: ShoppingItem[];
    if (effectiveStoreFilter === '__selected__') {
      targetItems = shopping.filter((s) => taxSelectedIds.has(s.id));
    } else if (effectiveStoreFilter === '__all__') {
      targetItems = shopping.filter((s) => !s.isBought);
    } else {
      targetItems = shopping.filter(
        (s) =>
          s.storeName?.trim() === effectiveStoreFilter && (includeBoughtInStore || !s.isBought)
      );
    }

    const totalJpy = targetItems.reduce(
      (sum, item) => sum + item.estimatedJpy * item.quantity,
      0
    );
    const remainingJpy = Math.max(0, taxFreeThreshold - totalJpy);
    const pct = Math.min(100, Math.round((totalJpy / taxFreeThreshold) * 100));
    const reached = totalJpy >= taxFreeThreshold;
    const estRefundJpy = reached
      ? priceIncludesTax
        ? Math.round(totalJpy - totalJpy / 1.1)
        : Math.round(totalJpy * 0.1)
      : 0;

    return {
      count: targetItems.length,
      totalJpy,
      remainingJpy,
      pct,
      reached,
      estRefundJpy,
    };
  }, [shopping, effectiveStoreFilter, taxSelectedIds, includeBoughtInStore, taxFreeThreshold, priceIncludesTax]);

  const displayedShopping = useMemo(() => {
    if (effectiveStoreFilter === '__all__' || effectiveStoreFilter === '__selected__') {
      return shopping;
    }
    return shopping.filter((s) => s.storeName?.trim() === effectiveStoreFilter);
  }, [shopping, effectiveStoreFilter]);

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      showToast({ message: `已複製編號：${code}`, tone: 'success' });
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      showToast({ message: `請手動複製：${code}`, tone: 'info' });
    }
  };

  const handleDeleteNote = async (item: NoteItem) => {
    const ok = await confirm({
      title: `刪除「${item.title}」？`,
      description: item.presetId
        ? '刪除自訂修改後，將自動恢復原本的內建常用語字卡。'
        : '刪除後旅伴同步內容也會一併移除。',
      confirmLabel: '刪除',
      destructive: true,
    });
    if (ok) {
      await deleteNote(item.id);
      showToast({ message: `已刪除「${item.title}」`, tone: 'info' });
    }
  };

  const toggleTaxSelect = (id: string) => {
    setTaxSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (effectiveStoreFilter !== '__selected__') {
      setTaxStoreFilter('__selected__');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-canvas pb-nav-safe">
      <PageHeader title="旅途記事" subtitle="航班飯店、日文大字卡、免稅試算與共編筆記" />

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Sub-tab Switcher */}
        <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-sea-foam/60 shadow-sm">
          {(
            [
              { id: 'info', label: '重要資訊' },
              { id: 'shopping', label: '購物免稅' },
              { id: 'general', label: '自由記事' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`py-2.5 rounded-xl text-xs font-semibold transition ${
                subTab === t.id
                  ? 'bg-net-blue text-white shadow-sm'
                  : 'text-sand-ink hover:text-rock-dark'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* SUB-TAB 1: 重要資訊 */}
        {subTab === 'info' && (
          <div className="space-y-5">
            {/* Pinned Flight Cards */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-bold text-rock-dark flex items-center gap-1.5">
                  <Plane className="w-4 h-4 text-net-blue" />
                  航班資訊
                </h2>
                <button
                  type="button"
                  onClick={() => setNoteModal({ open: true, type: 'flight', initial: null })}
                  className="text-xs font-semibold text-net-blue inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sea-foam/75"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增航班
                </button>
              </div>

              {flights.length === 0 ? (
                <div className="bg-sea-foam/45 rounded-2xl p-4 border border-sea-foam/70 text-xs text-sand-ink flex items-center justify-between">
                  <span>尚未登錄去回程班機號碼、航廈與起降時間</span>
                  <button
                    type="button"
                    onClick={() => setNoteModal({ open: true, type: 'flight', initial: null })}
                    className="text-net-blue font-semibold shrink-0 ml-2"
                  >
                    + 填寫
                  </button>
                </div>
              ) : (
                flights.map((f) => (
                  <div
                    key={f.id}
                    className="bg-sea-foam/65 rounded-2xl p-4 border border-sea-foam shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-rock-dark">{f.title}</h3>
                        {f.content && (
                          <p className="text-xs text-rock-dark/85 mt-1 whitespace-pre-line leading-relaxed">
                            {f.content}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setNoteModal({
                              open: true,
                              type: 'flight',
                              initial: f,
                              editId: f.id,
                            })
                          }
                          aria-label="編輯航班"
                          className="p-2 rounded-xl bg-white/85 text-sand-ink hover:text-net-blue"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(f)}
                          aria-label="刪除航班"
                          className="p-2 rounded-xl bg-white/85 text-sand-ink hover:text-terracotta-ink"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {(f.code || isSafeExternalUrl(f.linkUrl)) && (
                      <div className="flex items-center gap-2 mt-3 flex-wrap">
                        {f.code && (
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(f.id, f.code!)}
                            className="px-2.5 py-1.5 rounded-lg bg-white text-net-blue text-xs font-mono font-semibold inline-flex items-center gap-1.5 shadow-sm"
                          >
                            {copiedId === f.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                已複製 {f.code}
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                {f.code}
                              </>
                            )}
                          </button>
                        )}
                        {isSafeExternalUrl(f.linkUrl) && (
                          <a
                            href={f.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-white text-net-blue text-xs font-semibold inline-flex items-center gap-1 shadow-sm"
                          >
                            開啟連結
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>

            {/* Pinned Hotel Cards */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-bold text-rock-dark flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-net-blue" />
                  飯店住宿資訊
                </h2>
                <button
                  type="button"
                  onClick={() => setNoteModal({ open: true, type: 'hotel', initial: null })}
                  className="text-xs font-semibold text-net-blue inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sea-foam/75"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增飯店
                </button>
              </div>

              {hotels.length === 0 ? (
                <div className="bg-sea-foam/45 rounded-2xl p-4 border border-sea-foam/70 text-xs text-sand-ink flex items-center justify-between">
                  <span>加入飯店日文地址後，搭計程車可一鍵「放大給司機看」</span>
                  <button
                    type="button"
                    onClick={() => setNoteModal({ open: true, type: 'hotel', initial: null })}
                    className="text-net-blue font-semibold shrink-0 ml-2"
                  >
                    + 填寫
                  </button>
                </div>
              ) : (
                hotels.map((h) => (
                  <div
                    key={h.id}
                    className="bg-sea-foam/65 rounded-2xl p-4 border border-sea-foam shadow-card space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-rock-dark">{h.title}</h3>
                        {h.content && (
                          <p className="text-xs text-rock-dark/85 mt-1 whitespace-pre-line">
                            {h.content}
                          </p>
                        )}
                        {h.jpText && (
                          <p
                            lang="ja"
                            className="text-xs font-medium font-jp text-net-blue mt-1.5 bg-white/80 rounded-xl px-3 py-2"
                          >
                            {h.jpText}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setNoteModal({
                              open: true,
                              type: 'hotel',
                              initial: h,
                              editId: h.id,
                            })
                          }
                          aria-label="編輯飯店"
                          className="p-2 rounded-xl bg-white/85 text-sand-ink hover:text-net-blue"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteNote(h)}
                          aria-label="刪除飯店"
                          className="p-2 rounded-xl bg-white/85 text-sand-ink hover:text-terracotta-ink"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          setBigCard({
                            title: h.title,
                            jpText: h.jpText || h.title,
                            subtitle: '請載我們到這間飯店（このホテルまでお願いします）',
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-rock-dark text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm hover:opacity-95"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        放大給司機看
                      </button>

                      {h.code && (
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(h.id, h.code!)}
                          className="px-2.5 py-2 rounded-xl bg-white text-net-blue text-xs font-mono font-semibold inline-flex items-center gap-1"
                        >
                          {copiedId === h.id ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {h.code}
                        </button>
                      )}

                      {isSafeExternalUrl(h.linkUrl) && (
                        <a
                          href={h.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-2 rounded-xl bg-white text-net-blue text-xs font-semibold inline-flex items-center gap-1"
                        >
                          訂房頁
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>

            {/* Vouchers & Quick Links */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-bold text-rock-dark flex items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-net-blue" />
                  預約憑證與快捷連結
                </h2>
                <button
                  type="button"
                  onClick={() => setNoteModal({ open: true, type: 'voucher', initial: null })}
                  className="text-xs font-semibold text-net-blue inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sea-foam/75"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增憑證
                </button>
              </div>

              {vouchers.length === 0 ? (
                <div className="bg-white rounded-2xl p-4 border border-sea-foam/60 text-xs text-sand-ink">
                  可存放 Visit Japan Web、JR Pass 取票碼、餐廳訂位連結等，支援一鍵複製。
                </div>
              ) : (
                <div className="space-y-2">
                  {vouchers.map((v) => (
                    <div
                      key={v.id}
                      className="bg-white rounded-2xl p-3.5 shadow-card border border-sea-foam/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-rock-dark">{v.title}</h3>
                          {v.content && (
                            <p className="text-xs text-sand-ink mt-0.5">{v.content}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setNoteModal({
                                open: true,
                                type: 'voucher',
                                initial: v,
                                editId: v.id,
                              })
                            }
                            aria-label="編輯憑證"
                            className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-net-blue"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(v)}
                            aria-label="刪除憑證"
                            className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-terracotta-ink"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-2.5 flex-wrap">
                        {v.code && (
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(v.id, v.code!)}
                            className="px-3 py-1.5 rounded-xl bg-sea-foam/65 text-net-blue text-xs font-mono font-semibold inline-flex items-center gap-1.5"
                          >
                            {copiedId === v.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                已複製！
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                複製 {v.code}
                              </>
                            )}
                          </button>
                        )}
                        {isSafeExternalUrl(v.linkUrl) && (
                          <a
                            href={v.linkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-net-blue text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            開啟憑證連結
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Practical Japanese Big Cards (Custom + Editable Built-in Presets) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-bold text-rock-dark flex items-center gap-1.5">
                  <MessageSquareText className="w-4 h-4 text-net-blue" />
                  實用日文大字卡（點擊全螢幕出示）
                </h2>
                <button
                  type="button"
                  onClick={() => setNoteModal({ open: true, type: 'jp_card', initial: null })}
                  className="text-xs font-semibold text-net-blue inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sea-foam/75"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增字卡
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {/* Custom & Customized-Preset Firestore JP cards */}
                {customJpCards.map((card) => (
                  <div
                    key={card.id}
                    onClick={() =>
                      setBigCard({
                        title: card.title,
                        jpText: card.jpText || card.title,
                        subtitle: card.content,
                      })
                    }
                    className="bg-white rounded-2xl p-3.5 shadow-card border border-sea-foam/70 hover:border-net-blue/40 transition cursor-pointer flex flex-col justify-between min-h-[120px]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-xs font-bold text-net-blue leading-tight">
                          {card.title}
                        </span>
                        <div
                          className="flex items-center gap-0.5 shrink-0 -mr-1 -mt-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setNoteModal({
                                open: true,
                                type: 'jp_card',
                                initial: card,
                                editId: card.id,
                              })
                            }
                            aria-label={`編輯${card.title}`}
                            className="p-2 rounded-lg text-sand-ink hover:text-net-blue"
                            title="編輯"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(card)}
                            aria-label={`刪除${card.title}`}
                            className="p-2 rounded-lg text-sand-ink hover:text-terracotta-ink"
                            title="刪除"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p
                        lang="ja"
                        className="text-sm font-bold font-jp text-rock-dark mt-1 line-clamp-2 leading-snug"
                      >
                        {card.jpText}
                      </p>
                    </div>
                    <p className="text-[11px] text-sand-ink mt-2 flex items-center justify-between">
                      <span className="truncate">{card.content || '自訂字卡'}</span>
                      <Maximize2 className="w-3.5 h-3.5 shrink-0 ml-1 text-sea-ink" />
                    </p>
                  </div>
                ))}

                {/* Built-in Essential Presets (now editable!) */}
                {remainingPresets.map((preset) => (
                  <div
                    key={preset.id}
                    onClick={() =>
                      setBigCard({
                        title: preset.title,
                        jpText: preset.jpText,
                        subtitle: preset.content,
                      })
                    }
                    className="bg-white rounded-2xl p-3.5 shadow-card border border-sea-foam/60 hover:border-net-blue/40 transition cursor-pointer flex flex-col justify-between min-h-[120px]"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1">
                        <span className="text-xs font-bold text-net-blue leading-tight">
                          {preset.title}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNoteModal({
                              open: true,
                              type: 'jp_card',
                              initial: {
                                title: preset.title,
                                content: preset.content,
                                jpText: preset.jpText,
                                presetId: preset.id,
                              },
                            });
                          }}
                          aria-label={`客製編輯${preset.title}`}
                          title="編輯客製化此字卡"
                          className="p-2 -mr-1 -mt-1 rounded-lg text-sand-ink hover:text-net-blue shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p
                        lang="ja"
                        className="text-sm font-bold font-jp text-rock-dark mt-1 line-clamp-2 leading-snug"
                      >
                        {preset.jpText}
                      </p>
                    </div>
                    <p className="text-[11px] text-sand-ink mt-2 flex items-center justify-between">
                      <span className="truncate">{preset.content}</span>
                      <Maximize2 className="w-3.5 h-3.5 shrink-0 ml-1 text-sea-ink" />
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* SUB-TAB 2: 購物免稅 */}
        {subTab === 'shopping' && (
          <div className="space-y-4">
            {/* Tax-Free Threshold Progress Card */}
            <section className="bg-white rounded-3xl p-4 shadow-card border border-sea-foam/60 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="tabular-nums">
                  <span className="text-xs font-semibold text-net-blue flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    日本免稅門檻試算（{priceIncludesTax ? '含稅 ¥5,500' : '未稅 ¥5,000'}）
                  </span>
                  <p className="text-2xl font-bold text-rock-dark mt-1">
                    ¥{taxFreeCalculation.totalJpy.toLocaleString()}
                    <span className="text-xs font-normal text-sand-ink ml-2">
                      ≈ NT$ {Math.round(taxFreeCalculation.totalJpy * activeRate).toLocaleString()}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShoppingModal({ open: true, initial: null })}
                  className="px-3 py-2 rounded-xl bg-net-blue text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增品項
                </button>
              </div>

              {/* Tax-included vs Pre-tax Toggle */}
              <div className="flex items-center justify-between gap-2 bg-canvas rounded-xl px-3 py-2 border border-sea-foam/60 text-[11px]">
                <span className="text-sand-ink font-medium">單價輸入基準（日本店面多標含稅）</span>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-sea-foam/70 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPriceIncludesTax(true)}
                    className={`px-2 py-0.5 rounded-md font-semibold transition ${
                      priceIncludesTax ? 'bg-net-blue text-white' : 'text-sand-ink'
                    }`}
                  >
                    含稅 ¥5,500
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriceIncludesTax(false)}
                    className={`px-2 py-0.5 rounded-md font-semibold transition ${
                      !priceIncludesTax ? 'bg-net-blue text-white' : 'text-sand-ink'
                    }`}
                  >
                    未稅 ¥5,000
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-2.5 w-full rounded-full bg-sea-foam overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    taxFreeCalculation.reached ? 'bg-net-blue' : 'bg-sea-blue'
                  }`}
                  style={{ width: `${taxFreeCalculation.pct}%` }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                {taxFreeCalculation.reached ? (
                  <span className="font-semibold text-net-blue inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    已達免稅門檻！預估退稅省 ¥{taxFreeCalculation.estRefundJpy.toLocaleString()}
                  </span>
                ) : (
                  <span className="text-sand-ink">
                    距離免稅門檻還差{' '}
                    <strong className="text-terracotta-ink">
                      ¥{taxFreeCalculation.remainingJpy.toLocaleString()}
                    </strong>
                  </span>
                )}
                <span className="text-[11px] text-sand-ink shrink-0">
                  計入 {taxFreeCalculation.count} 項
                </span>
              </div>

              {/* Store / Mode Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                <button
                  type="button"
                  onClick={() => setTaxStoreFilter('__all__')}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                    effectiveStoreFilter === '__all__'
                      ? 'bg-sea-foam text-net-blue border-net-blue/30'
                      : 'bg-canvas text-sand-ink border-sea-foam/60'
                  }`}
                >
                  全部未購買
                </button>
                <button
                  type="button"
                  onClick={() => setTaxStoreFilter('__selected__')}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition tabular-nums ${
                    effectiveStoreFilter === '__selected__'
                      ? 'bg-sea-foam text-net-blue border-net-blue/30'
                      : 'bg-canvas text-sand-ink border-sea-foam/60'
                  }`}
                >
                  勾選試算 ({activeTaxSelectedCount})
                </button>
                {storeNames.map((store) => (
                  <button
                    key={store}
                    type="button"
                    onClick={() => setTaxStoreFilter(store)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium border transition inline-flex items-center gap-1 ${
                      effectiveStoreFilter === store
                        ? 'bg-sea-foam text-net-blue border-net-blue/30 font-semibold'
                        : 'bg-canvas text-rock-dark border-sea-foam/60'
                    }`}
                  >
                    <Store className="w-3 h-3" />
                    {store}
                  </button>
                ))}
              </div>

              {effectiveStoreFilter !== '__all__' && effectiveStoreFilter !== '__selected__' && (
                <label className="flex items-center gap-1.5 text-[11px] text-sand-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeBoughtInStore}
                    onChange={(e) => setIncludeBoughtInStore(e.target.checked)}
                    className="rounded accent-net-blue"
                  />
                  <span>此店家統計包含已購買項目</span>
                </label>
              )}
            </section>

            {/* Shopping Items */}
            {displayedShopping.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center shadow-card border border-sea-foam/60">
                <ShoppingBag className="w-8 h-8 text-sea-blue/70 mx-auto mb-2" />
                <p className="text-sm font-medium text-rock-dark mb-1">尚未建立購物清單</p>
                <p className="text-xs text-sand-ink">
                  記錄藥妝、伴手禮與代購清單，自動試算是否達免稅門檻。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {displayedShopping.map((item) => {
                  const subtotal = item.estimatedJpy * item.quantity;
                  const isTaxSelected = taxSelectedIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`bg-white rounded-2xl p-3.5 shadow-card border transition ${
                        item.isBought ? 'border-sea-foam/40 opacity-70' : 'border-sea-foam/60'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            void updateShopping(item.id, { isBought: !item.isBought })
                          }
                          aria-label={item.isBought ? '標記未購買' : '標記已購買'}
                          className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition ${
                            item.isBought
                              ? 'bg-net-blue border-net-blue text-white'
                              : 'border-sea-blue/70 bg-white'
                          }`}
                        >
                          {item.isBought && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </button>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3
                              className={`text-sm font-semibold ${
                                item.isBought
                                  ? 'line-through text-sand-ink'
                                  : 'text-rock-dark'
                              }`}
                            >
                              {item.itemName}
                            </h3>
                            <span className="text-xs text-sand-ink tabular-nums">
                              × {item.quantity}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            {item.storeName && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sea-foam/75 text-net-blue">
                                {item.storeName}
                              </span>
                            )}
                            {item.forWhom && (
                              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-shell-purple/40 text-rock-dark">
                                {item.forWhom}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleTaxSelect(item.id)}
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition ${
                                isTaxSelected
                                  ? 'bg-net-blue text-white border-net-blue'
                                  : 'bg-canvas text-sand-ink border-sea-foam/70'
                              }`}
                            >
                              {isTaxSelected ? '✓ 已計入免稅' : '+ 免稅試算'}
                            </button>
                          </div>
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-sm font-bold text-rock-dark">
                            ¥{subtotal.toLocaleString()}
                          </p>
                          <p className="text-[10px] text-sea-ink font-medium">
                            ≈ NT$ {Math.round(subtotal * activeRate).toLocaleString()}
                          </p>
                          <div className="flex items-center justify-end gap-1 mt-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setShoppingModal({ open: true, initial: item })
                              }
                              aria-label="編輯購物項目"
                              className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-net-blue"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: `刪除「${item.itemName}」？`,
                                  confirmLabel: '刪除',
                                  destructive: true,
                                });
                                if (ok) {
                                  await deleteShopping(item.id);
                                  setTaxSelectedIds((prev) => {
                                    if (!prev.has(item.id)) return prev;
                                    const next = new Set(prev);
                                    next.delete(item.id);
                                    return next;
                                  });
                                  showToast({ message: '已刪除購物項目', tone: 'info' });
                                }
                              }}
                              aria-label="刪除購物項目"
                              className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-terracotta-ink"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 3: 自由記事 */}
        {subTab === 'general' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setNoteModal({ open: true, type: 'general', initial: null })}
              className="w-full py-3 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              新增自由共編記事
            </button>

            {generalNotes.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center shadow-card border border-sea-foam/60">
                <FileText className="w-8 h-8 text-sea-blue/70 mx-auto mb-2" />
                <p className="text-sm font-medium text-rock-dark mb-1">尚未建立任何記事</p>
                <p className="text-xs text-sand-ink">
                  隨時記錄靈感、伴手禮清單或旅途備忘，雙人即時同步！
                </p>
              </div>
            ) : (
              generalNotes.map((note) => (
                <article
                  key={note.id}
                  className="bg-white rounded-2xl p-4 shadow-card border border-sea-foam/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-rock-dark">{note.title}</h3>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setNoteModal({
                            open: true,
                            type: 'general',
                            initial: note,
                            editId: note.id,
                          })
                        }
                        aria-label="編輯記事"
                        className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-net-blue"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteNote(note)}
                        aria-label="刪除記事"
                        className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-terracotta-ink"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {note.content && (
                    <p className="text-sm text-rock-dark/90 mt-2 whitespace-pre-line leading-relaxed">
                      {note.content}
                    </p>
                  )}
                  <p className="text-[11px] text-sand-ink mt-3 tabular-nums">
                    最後由 {note.updatedBy} 更新於{' '}
                    {new Date(note.updatedAt).toLocaleString('zh-TW', {
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </article>
              ))
            )}
          </div>
        )}
      </main>

      {/* Full-Screen High-Contrast Japanese Big Card Modal (#424041) */}
      {bigCard && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-rock-dark text-white flex flex-col justify-between px-6 pt-safe-6 pb-sheet-safe animate-fade-in"
        >
          <div className="flex items-center justify-between shrink-0">
            <span className="text-xs font-medium tracking-wider uppercase text-sea-foam">
              {bigCard.title}
            </span>
            <button
              type="button"
              onClick={() => setBigCard(null)}
              aria-label="關閉全螢幕大字卡"
              className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center text-center px-2 py-8">
            <p
              lang="ja"
              className="text-3xl sm:text-5xl font-bold font-jp leading-snug tracking-wide break-words max-w-2xl"
            >
              {bigCard.jpText}
            </p>
            {bigCard.subtitle && (
              <p className="mt-6 text-base sm:text-lg text-sea-foam/90 max-w-lg leading-relaxed">
                {bigCard.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setBigCard(null)}
            className="w-full max-w-xs mx-auto py-3.5 rounded-2xl bg-white/15 text-white text-sm font-semibold hover:bg-white/25 transition shrink-0"
          >
            關閉畫面
          </button>
        </div>
      )}

      {/* Note Add/Edit Modal */}
      {noteModal.open && (
        <NoteFormModal
          type={noteModal.type}
          initial={noteModal.initial}
          isEdit={Boolean(noteModal.editId)}
          onClose={() => setNoteModal({ open: false, type: 'general' })}
          onSave={async (data) => {
            try {
              if (noteModal.editId) {
                await updateNote(noteModal.editId, {
                  ...data,
                  updatedBy: currentUserName,
                  updatedAt: Date.now(),
                });
                showToast({ message: '已更新內容', tone: 'success' });
              } else {
                await addNote({
                  ...data,
                  updatedBy: currentUserName,
                  updatedAt: Date.now(),
                });
                showToast({ message: '已儲存至旅途記事', tone: 'success' });
              }
            } catch {
              showToast({ message: '儲存失敗，請稍後再試', tone: 'error' });
            }
          }}
        />
      )}

      {/* Shopping Add/Edit Modal */}
      {shoppingModal.open && (
        <ShoppingFormModal
          key={
            shoppingModal.initial?.id ??
            (shoppingModal.draft
              ? `draft-${shoppingModal.draft.itemName}-${shoppingModal.draft.estimatedJpy ?? ''}`
              : 'new')
          }
          initial={shoppingModal.initial}
          draft={shoppingModal.draft}
          onClose={() => setShoppingModal({ open: false })}
          onSave={async (data) => {
            try {
              if (shoppingModal.initial) {
                await updateShopping(shoppingModal.initial.id, data);
                showToast({ message: '已更新購物項目', tone: 'success' });
              } else {
                await addShopping({
                  ...data,
                  isBought: false,
                  createdBy: currentUserName,
                  createdAt: Date.now(),
                });
                showToast({ message: `已加入「${data.itemName}」`, tone: 'success' });
              }
            } catch {
              showToast({ message: '儲存失敗，請稍後再試', tone: 'error' });
            }
          }}
        />
      )}
    </div>
  );
}
