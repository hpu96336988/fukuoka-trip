import {
  ArrowRight,
  Calendar,
  Check,
  Info,
  Pencil,
  Plus,
  Scale,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { useUi } from '../contexts/UiContext';
import { useFirestoreCollection } from '../hooks/useFirestoreCollection';
import {
  EXPENSE_CATEGORIES,
  type ExpenseCurrency,
  type ExpenseItem,
  type SplitType,
  type TripMember,
} from '../types';
import { PageHeader } from './PageHeader';

interface SettlementTransfer {
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  amountTwd: number;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toTwd(amount: number, currency: ExpenseCurrency, rate: number): number {
  return currency === 'JPY' ? amount * rate : amount;
}

function computeSettlements(
  expenses: ExpenseItem[],
  memberNameMap: Map<string, string>,
  fallbackRate: number
): SettlementTransfer[] {
  const balances = new Map<string, number>();

  for (const exp of expenses) {
    const rate = exp.exchangeRate > 0 ? exp.exchangeRate : fallbackRate;
    const paidTwd = toTwd(exp.amount, exp.currency, rate);
    balances.set(exp.paidByUid, (balances.get(exp.paidByUid) ?? 0) + paidTwd);

    for (const [uid, shareOriginal] of Object.entries(exp.splits || {})) {
      const shareTwd = toTwd(shareOriginal, exp.currency, rate);
      balances.set(uid, (balances.get(uid) ?? 0) - shareTwd);
    }
  }

  const debtors: { uid: string; amount: number }[] = [];
  const creditors: { uid: string; amount: number }[] = [];

  for (const [uid, bal] of balances.entries()) {
    if (bal < -1) {
      debtors.push({ uid, amount: -bal });
    } else if (bal > 1) {
      creditors.push({ uid, amount: bal });
    }
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const settled = Math.min(d.amount, c.amount);
    if (settled >= 1) {
      transfers.push({
        fromUid: d.uid,
        fromName: memberNameMap.get(d.uid) ?? '旅伴',
        toUid: c.uid,
        toName: memberNameMap.get(c.uid) ?? '旅伴',
        amountTwd: Math.round(settled),
      });
    }
    d.amount -= settled;
    c.amount -= settled;
    if (d.amount < 1) i++;
    if (c.amount < 1) j++;
  }

  return transfers;
}

interface ExpenseModalProps {
  participants: TripMember[];
  currentUserUid: string;
  defaultRate: number;
  initial?: ExpenseItem | null;
  onClose: () => void;
  onSave: (data: Omit<ExpenseItem, 'id'>) => Promise<void>;
}

function ExpenseFormModal({
  participants,
  currentUserUid,
  defaultRate,
  initial,
  onClose,
  onSave,
}: ExpenseModalProps) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState(initial?.category ?? '餐飲');
  const [date, setDate] = useState(initial?.date ?? getTodayIso());
  const [currency, setCurrency] = useState<ExpenseCurrency>(initial?.currency ?? 'JPY');
  const [amountStr, setAmountStr] = useState(initial ? String(initial.amount) : '');
  const [rateStr, setRateStr] = useState(
    initial ? String(initial.exchangeRate) : defaultRate.toFixed(4)
  );
  const [rateManuallyEdited, setRateManuallyEdited] = useState(Boolean(initial));

  // Auto-sync live/locked top rate into new expense form until user manually edits it
  useEffect(() => {
    if (!initial && !rateManuallyEdited) {
      setRateStr(defaultRate.toFixed(4));
    }
  }, [initial, rateManuallyEdited, defaultRate]);
  const [paidByUid, setPaidByUid] = useState(
    initial?.paidByUid ?? currentUserUid ?? participants[0]?.uid ?? ''
  );
  const [splitType, setSplitType] = useState<SplitType>(initial?.splitType ?? 'equal');
  const [equalParticipantUids, setEqualParticipantUids] = useState<string[]>(() => {
    if (initial?.splitType === 'equal' && initial.splits) {
      const existing = Object.keys(initial.splits).filter((uid) =>
        participants.some((p) => p.uid === uid)
      );
      if (existing.length > 0) return existing;
    }
    return participants.map((p) => p.uid);
  });
  const [fullBearerUid, setFullBearerUid] = useState<string>(() => {
    if (initial?.splitType === 'full_other' && initial.splits) {
      const keys = Object.keys(initial.splits).filter((uid) =>
        participants.some((p) => p.uid === uid)
      );
      if (keys.length === 1) return keys[0];
    }
    const defaultPayer = initial?.paidByUid ?? currentUserUid ?? participants[0]?.uid ?? '';
    const firstOther = participants.find((p) => p.uid !== defaultPayer);
    return firstOther?.uid ?? defaultPayer;
  });
  const [customSplits, setCustomSplits] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const p of participants) {
      map[p.uid] = initial?.splits?.[p.uid] !== undefined ? String(initial.splits[p.uid]) : '';
    }
    return map;
  });
  const [note, setNote] = useState(initial?.note ?? '');
  const [saving, setSaving] = useState(false);

  const numericAmount = Math.max(0, parseFloat(amountStr) || 0);
  const numericRate = Math.max(0.0001, parseFloat(rateStr) || defaultRate);

  const activeEqualParticipants = useMemo(() => {
    const selected = participants.filter((p) => equalParticipantUids.includes(p.uid));
    return selected.length > 0 ? selected : participants;
  }, [participants, equalParticipantUids]);

  const effectiveFullBearerUid = useMemo(() => {
    if (participants.some((p) => p.uid === fullBearerUid)) return fullBearerUid;
    return participants.find((p) => p.uid !== paidByUid)?.uid ?? paidByUid;
  }, [participants, fullBearerUid, paidByUid]);

  const toggleEqualParticipant = (uid: string) => {
    setEqualParticipantUids((prev) => {
      if (prev.includes(uid)) {
        if (prev.length <= 1) return prev;
        return prev.filter((id) => id !== uid);
      }
      return [...prev, uid];
    });
  };

  const computedSplits = useMemo((): Record<string, number> => {
    if (participants.length === 0) return {};
    if (splitType === 'equal') {
      const targets = activeEqualParticipants;
      if (targets.length === 0) return {};
      const share = Number((numericAmount / targets.length).toFixed(2));
      const res: Record<string, number> = {};
      targets.forEach((p, idx) => {
        if (idx === targets.length - 1) {
          const sumOthers = share * (targets.length - 1);
          res[p.uid] = Number((numericAmount - sumOthers).toFixed(2));
        } else {
          res[p.uid] = share;
        }
      });
      return res;
    }
    if (splitType === 'full_other') {
      const targetUid = effectiveFullBearerUid || paidByUid;
      if (!targetUid) return {};
      return { [targetUid]: numericAmount };
    }
    const res: Record<string, number> = {};
    for (const p of participants) {
      const val = Math.max(0, parseFloat(customSplits[p.uid] || '0') || 0);
      if (val > 0) res[p.uid] = val;
    }
    return res;
  }, [
    participants,
    activeEqualParticipants,
    effectiveFullBearerUid,
    splitType,
    numericAmount,
    paidByUid,
    customSplits,
  ]);

  const customSum = useMemo(
    () => Object.values(computedSplits).reduce((s, v) => s + v, 0),
    [computedSplits]
  );

  const customDiff = Math.round((numericAmount - customSum) * 100) / 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !title.trim() || numericAmount <= 0) return;
    if (splitType === 'custom' && Math.abs(customDiff) > 0.01) return;

    const payer = participants.find((p) => p.uid === paidByUid);
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        amount: numericAmount,
        currency,
        exchangeRate: numericRate,
        paidByUid,
        paidByName: payer?.displayName ?? initial?.paidByName ?? '旅伴',
        splitType,
        splits: computedSplits,
        category,
        date: date || getTodayIso(),
        note: note.trim() || undefined,
        createdAt: initial?.createdAt ?? Date.now(),
      });
      onClose();
    } catch {
      // Keep modal open so user can retry after parent error toast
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
        className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-sheet-safe sm:pb-6 max-h-[90dvh] overflow-y-auto overscroll-contain shadow-sheet animate-sheet-up"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-rock-dark flex items-center gap-2">
            <Wallet className="w-5 h-5 text-net-blue" />
            {initial ? '編輯記帳' : '新增分帳紀錄'}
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

        {participants.length < 2 && (
          <div className="mb-3.5 px-3 py-2.5 rounded-xl bg-sea-foam/55 text-net-blue text-xs flex items-start gap-2 leading-relaxed">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              目前旅伴名單僅有 1 人。若要和旅伴平分，建議先於總覽卡右上角點「旅伴」預先新增對方名字！
            </span>
          </div>
        )}

        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">消費項目 *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：博多もつ鍋晚餐、地鐵一日券"
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          {/* Category (3 cols on mobile, 6 on sm+) */}
          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1.5">分類</label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`py-2 rounded-xl text-xs font-medium border transition ${
                    category === cat
                      ? 'bg-net-blue text-white border-net-blue'
                      : 'bg-canvas text-rock-dark border-sea-foam/60'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Amount + Currency */}
          <div className="grid grid-cols-3 gap-2.5 items-end">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-sand-ink mb-1">金額 *</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="0"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-lg font-bold tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">幣別</label>
              <div className="grid grid-cols-2 gap-1 bg-canvas p-1 rounded-xl border border-sea-foam/70 min-h-[46px]">
                {(['JPY', 'TWD'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`rounded-lg text-xs font-bold transition ${
                      currency === cur
                        ? 'bg-net-blue text-white'
                        : 'text-sand-ink hover:text-rock-dark'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Date + Exchange Rate */}
          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">日期</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="text-xs font-medium text-sand-ink">匯率 (JPY→TWD)</label>
                {rateStr !== defaultRate.toFixed(4) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRateStr(defaultRate.toFixed(4));
                      setRateManuallyEdited(false);
                    }}
                    className="text-[10px] font-semibold text-net-blue hover:underline tabular-nums"
                  >
                    套用目前 {defaultRate.toFixed(4)}
                  </button>
                )}
              </div>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.0001"
                value={rateStr}
                onChange={(e) => {
                  setRateStr(e.target.value);
                  setRateManuallyEdited(true);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm font-medium tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          </div>

          {numericAmount > 0 && (
            <div className="text-xs text-net-blue bg-sea-foam/50 rounded-xl px-3 py-2 flex items-center justify-between tabular-nums">
              <span>即時折算預覽</span>
              <span className="font-bold">
                {currency === 'JPY'
                  ? `≈ NT$ ${Math.round(numericAmount * numericRate).toLocaleString()}`
                  : `≈ ¥${Math.round(numericAmount / numericRate).toLocaleString()}`}
              </span>
            </div>
          )}

          {/* Paid By */}
          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1.5">付款人（誰先掏錢）</label>
            <div className="flex flex-wrap gap-2">
              {participants.map((p) => (
                <button
                  key={p.uid}
                  type="button"
                  onClick={() => {
                    setPaidByUid(p.uid);
                    if (!initial && fullBearerUid === p.uid) {
                      const nextOther = participants.find((m) => m.uid !== p.uid);
                      if (nextOther) setFullBearerUid(nextOther.uid);
                    }
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                    paidByUid === p.uid
                      ? 'bg-net-blue text-white border-net-blue'
                      : 'bg-canvas text-rock-dark border-sea-foam/70'
                  }`}
                >
                  {p.displayName}
                  {p.isPlaceholder ? ' (預先)' : ''}
                </button>
              ))}
            </div>
          </div>

          {/* Split Type */}
          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1.5">分攤方式</label>
            <div className="grid grid-cols-3 gap-1.5 bg-canvas p-1 rounded-xl border border-sea-foam/70">
              {(
                [
                  { id: 'equal', label: '平分' },
                  { id: 'full_other', label: '指定一人全額' },
                  { id: 'custom', label: '自訂金額' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSplitType(opt.id)}
                  className={`py-2 rounded-lg text-xs font-semibold transition ${
                    splitType === opt.id
                      ? 'bg-white text-net-blue shadow-sm'
                      : 'text-sand-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Equal Split Member Selector + Live Preview */}
          {splitType === 'equal' && participants.length > 0 && (
            <div className="bg-canvas rounded-2xl p-3 border border-sea-foam/70 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-rock-dark">
                  參與平分成員（{activeEqualParticipants.length} / {participants.length} 人）
                </span>
                {activeEqualParticipants.length < participants.length && (
                  <button
                    type="button"
                    onClick={() => setEqualParticipantUids(participants.map((p) => p.uid))}
                    className="text-[11px] font-semibold text-net-blue hover:underline"
                  >
                    全選
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {participants.map((p) => {
                  const checked = activeEqualParticipants.some((ap) => ap.uid === p.uid);
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => toggleEqualParticipant(p.uid)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1 transition ${
                        checked
                          ? 'bg-sea-foam text-net-blue border-net-blue/35'
                          : 'bg-white text-sand-ink border-sea-foam/70 opacity-65'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                      {p.displayName}
                    </button>
                  );
                })}
              </div>
              {numericAmount > 0 && (
                <p className="text-[11px] text-net-blue font-medium tabular-nums pt-0.5">
                  預覽：每人{' '}
                  {currency === 'JPY'
                    ? `¥${Math.round(numericAmount / activeEqualParticipants.length).toLocaleString()}`
                    : `NT$ ${Math.round(numericAmount / activeEqualParticipants.length).toLocaleString()}`}
                </p>
              )}
            </div>
          )}

          {/* Single Full Bearer Selector + Live Preview */}
          {splitType === 'full_other' && participants.length > 0 && (
            <div className="bg-canvas rounded-2xl p-3 border border-sea-foam/70 space-y-2">
              <span className="block text-xs font-medium text-rock-dark">
                這筆花費全額由誰負擔？（單選）
              </span>
              <div className="flex flex-wrap gap-1.5">
                {participants.map((p) => {
                  const selected = effectiveFullBearerUid === p.uid;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => setFullBearerUid(p.uid)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1 transition ${
                        selected
                          ? 'bg-net-blue text-white border-net-blue'
                          : 'bg-white text-rock-dark border-sea-foam/70'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" strokeWidth={3} />}
                      {p.displayName}
                      {p.uid === paidByUid ? '（自己吸收）' : ''}
                    </button>
                  );
                })}
              </div>
              {numericAmount > 0 && (
                <p className="text-[11px] text-net-blue font-medium tabular-nums pt-0.5">
                  {(() => {
                    const payerName =
                      participants.find((p) => p.uid === paidByUid)?.displayName ?? '付款人';
                    const bearerName =
                      participants.find((p) => p.uid === effectiveFullBearerUid)?.displayName ??
                      '旅伴';
                    const amtLabel =
                      currency === 'JPY'
                        ? `¥${Math.round(numericAmount).toLocaleString()}`
                        : `NT$ ${Math.round(numericAmount).toLocaleString()}`;
                    return effectiveFullBearerUid === paidByUid
                      ? `預覽：由 ${payerName} 自行全額負擔 ${amtLabel}（不產生欠款）`
                      : `預覽：由 ${payerName} 代墊，${bearerName} 全額負擔 ${amtLabel}（其他旅伴不計入）`;
                  })()}
                </p>
              )}
            </div>
          )}

          {/* Custom Split Inputs */}
          {splitType === 'custom' && (
            <div className="bg-canvas rounded-2xl p-3 border border-sea-foam/70 space-y-2">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="font-medium text-rock-dark">
                  輸入每人應分攤金額 ({currency})
                </span>
                <span
                  className={`font-semibold ${
                    Math.abs(customDiff) <= 0.01 ? 'text-net-blue' : 'text-terracotta-ink'
                  }`}
                >
                  {Math.abs(customDiff) <= 0.01
                    ? '金額相符 ✓'
                    : `尚差 ${customDiff > 0 ? '+' : ''}${customDiff}`}
                </span>
              </div>
              {participants.map((p) => (
                <div key={p.uid} className="flex items-center justify-between gap-2">
                  <span className="text-xs text-rock-dark font-medium truncate">
                    {p.displayName}
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={customSplits[p.uid] ?? ''}
                    onChange={(e) =>
                      setCustomSplits((prev) => ({ ...prev, [p.uid]: e.target.value }))
                    }
                    placeholder="0"
                    className="w-28 text-right px-2.5 py-1.5 rounded-xl bg-white border border-sea-foam text-base sm:text-xs font-semibold tabular-nums text-rock-dark outline-none focus:border-net-blue"
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">備註（選填）</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="刷卡回饋、店家名稱等備忘..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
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
            disabled={
              saving ||
              !title.trim() ||
              numericAmount <= 0 ||
              (splitType === 'custom' && Math.abs(customDiff) > 0.01)
            }
            className="flex-[2] py-3 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float disabled:opacity-50"
          >
            {saving ? '儲存中...' : initial ? '更新紀錄' : '儲存記帳'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ExpensesTab() {
  const { user, members } = useAuth();
  const { activeRate } = useCurrency();
  const { confirm, showToast, openSettings } = useUi();

  const {
    items: expenses,
    addItem,
    updateItem,
    deleteItem,
  } = useFirestoreCollection<ExpenseItem>('expenses', (a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);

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

  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of participants) map.set(m.uid, m.displayName);
    for (const exp of expenses) {
      if (!map.has(exp.paidByUid)) map.set(exp.paidByUid, exp.paidByName);
    }
    return map;
  }, [participants, expenses]);

  const totals = useMemo(() => {
    let totalTwd = 0;
    let totalJpyEquiv = 0;
    for (const exp of expenses) {
      const rate = exp.exchangeRate > 0 ? exp.exchangeRate : activeRate;
      const twd = toTwd(exp.amount, exp.currency, rate);
      totalTwd += twd;
      totalJpyEquiv += exp.currency === 'JPY' ? exp.amount : exp.amount / rate;
    }
    return {
      twd: Math.round(totalTwd),
      jpy: Math.round(totalJpyEquiv),
    };
  }, [expenses, activeRate]);

  const settlements = useMemo(
    () => computeSettlements(expenses, memberNameMap, activeRate),
    [expenses, memberNameMap, activeRate]
  );

  // Group expenses by date for cleaner visual rhythm
  const groupedExpenses = useMemo(() => {
    const groups: { date: string; items: ExpenseItem[] }[] = [];
    for (const exp of expenses) {
      const last = groups[groups.length - 1];
      if (last && last.date === exp.date) {
        last.items.push(exp);
      } else {
        groups.push({ date: exp.date, items: [exp] });
      }
    }
    return groups;
  }, [expenses]);

  const splitLabel = (exp: ExpenseItem) => {
    const count = Object.keys(exp.splits || {}).length;
    if (exp.splitType === 'equal') {
      return count > 0 && count < participants.length ? `指定平分 (${count}人)` : '平分';
    }
    if (exp.splitType === 'full_other') {
      return count === 1 && exp.splits?.[exp.paidByUid] !== undefined ? '自行全額' : '單人全額';
    }
    return '自訂分攤';
  };

  return (
    <div className="min-h-[100dvh] bg-canvas pb-nav-safe">
      <PageHeader title="分帳記帳" subtitle="支援 JPY / TWD 雙幣別與自動結算" />

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Top Settlement Overview Card */}
        <section className="bg-white rounded-3xl p-5 shadow-card border border-sea-foam/60 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="tabular-nums">
              <p className="text-xs text-sand-ink font-medium">旅程總花費（折合）</p>
              <p className="text-2xl font-bold text-rock-dark mt-0.5">
                ¥{totals.jpy.toLocaleString()}
              </p>
              <p className="text-sm font-semibold text-net-blue mt-0.5">
                ≈ NT$ {totals.twd.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openSettings('companions')}
              className="px-3 py-1.5 rounded-full bg-sea-foam/75 text-net-blue text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-sea-foam transition"
            >
              <Users className="w-3.5 h-3.5" />
              旅伴 ({participants.length})
            </button>
          </div>

          {/* Auto Settlement Box */}
          <div className="rounded-2xl bg-canvas p-3.5 border border-sea-foam/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-net-blue mb-2">
              <Scale className="w-4 h-4" />
              自動結算結果
            </div>
            {settlements.length === 0 ? (
              <p className="text-xs text-sand-ink inline-flex items-center gap-1.5">
                {expenses.length === 0 ? (
                  '新增第一筆花費後將自動計算結算金額。'
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-net-blue" />
                    目前帳目已完全結清
                  </>
                )}
              </p>
            ) : (
              <div className="space-y-2">
                {settlements.map((s) => (
                  <div
                    key={`${s.fromUid}-${s.toUid}`}
                    className="flex items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-terracotta/30"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rock-dark min-w-0">
                      <span className="text-terracotta-ink truncate">{s.fromName}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-sand-ink shrink-0" />
                      <span className="text-net-blue truncate">{s.toName}</span>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-sm font-bold text-terracotta-ink">
                        NT$ {s.amountTwd.toLocaleString()}
                      </p>
                      <p className="text-[10px] text-sand-ink">
                        約 ¥{Math.round(s.amountTwd / activeRate).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setModalOpen(true);
            }}
            className="w-full py-3 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float flex items-center justify-center gap-1.5 hover:bg-net-blue/95 active:scale-[0.99] transition"
          >
            <Plus className="w-4 h-4" />
            新增一筆花費
          </button>
        </section>

        {/* Expense History Grouped by Date */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-rock-dark">消費明細</h2>
            <span className="text-xs text-sand-ink tabular-nums">共 {expenses.length} 筆</span>
          </div>

          {expenses.length === 0 ? (
            <div className="bg-white rounded-3xl p-8 text-center shadow-card border border-sea-foam/60">
              <Wallet className="w-8 h-8 text-sea-blue/70 mx-auto mb-2" />
              <p className="text-sm font-medium text-rock-dark mb-1">尚未有記帳紀錄</p>
              <p className="text-xs text-sand-ink">
                點擊上方「新增一筆花費」開始記錄拉麵、車票與戰利品吧！
              </p>
            </div>
          ) : (
            groupedExpenses.map((group) => (
              <div key={group.date} className="space-y-2">
                <div className="flex items-center gap-1.5 px-1 text-xs font-semibold text-sand-ink tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-sea-ink" />
                  <span>{group.date}</span>
                </div>

                {group.items.map((exp) => {
                  const rate = exp.exchangeRate > 0 ? exp.exchangeRate : activeRate;
                  const twdVal = Math.round(toTwd(exp.amount, exp.currency, rate));
                  const splitEntries = Object.entries(exp.splits || {});

                  return (
                    <article
                      key={exp.id}
                      className="bg-white rounded-2xl p-4 shadow-card border border-sea-foam/60"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap mb-1">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sea-foam text-net-blue">
                              {exp.category}
                            </span>
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-canvas text-sand-ink border border-sea-foam/60">
                              {splitLabel(exp)}
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-rock-dark truncate">
                            {exp.title}
                          </h3>
                          <p className="text-xs text-sand-ink mt-1">
                            由{' '}
                            <span className="font-medium text-rock-dark">
                              {memberNameMap.get(exp.paidByUid) ?? exp.paidByName}
                            </span>{' '}
                            先付
                            {exp.note ? ` · ${exp.note}` : ''}
                          </p>
                          {splitEntries.length > 0 && (
                            <p className="text-[11px] text-sand-ink mt-1 tabular-nums">
                              分攤：
                              {splitEntries
                                .map(
                                  ([uid, amt]) =>
                                    `${memberNameMap.get(uid) ?? '旅伴'} ${
                                      exp.currency === 'JPY'
                                        ? `¥${Math.round(amt).toLocaleString()}`
                                        : `NT$${Math.round(amt).toLocaleString()}`
                                    }`
                                )
                                .join(' ／ ')}
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-base font-bold text-rock-dark">
                            {exp.currency === 'JPY'
                              ? `¥${exp.amount.toLocaleString()}`
                              : `NT$ ${exp.amount.toLocaleString()}`}
                          </p>
                          {exp.currency === 'JPY' && (
                            <p className="text-[11px] text-sea-ink font-medium">
                              ≈ NT$ {twdVal.toLocaleString()}
                            </p>
                          )}
                          <div className="flex items-center justify-end gap-1 mt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingExpense(exp);
                                setModalOpen(true);
                              }}
                              aria-label="編輯花費"
                              className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-net-blue"
                              title="編輯"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await confirm({
                                  title: `刪除「${exp.title}」？`,
                                  description: '刪除後分帳結算金額將即時重新計算。',
                                  confirmLabel: '刪除',
                                  destructive: true,
                                });
                                if (ok) {
                                  await deleteItem(exp.id);
                                  showToast({ message: '已刪除消費紀錄', tone: 'info' });
                                }
                              }}
                              aria-label="刪除花費"
                              className="p-2 rounded-xl bg-canvas text-sand-ink hover:text-terracotta-ink"
                              title="刪除"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ))
          )}
        </section>
      </main>

      {modalOpen && (
        <ExpenseFormModal
          participants={participants}
          currentUserUid={user?.uid ?? ''}
          defaultRate={activeRate}
          initial={editingExpense}
          onClose={() => {
            setModalOpen(false);
            setEditingExpense(null);
          }}
          onSave={async (data) => {
            try {
              if (editingExpense) {
                await updateItem(editingExpense.id, data);
                showToast({ message: '已更新記帳紀錄', tone: 'success' });
              } else {
                await addItem(data);
                showToast({ message: `已新增「${data.title}」`, tone: 'success' });
              }
            } catch (err) {
              showToast({ message: '儲存記帳失敗，請稍後再試', tone: 'error' });
              throw err;
            }
          }}
        />
      )}
    </div>
  );
}
