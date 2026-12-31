import { collection, doc, writeBatch } from 'firebase/firestore';
import {
  Check,
  Copy,
  Download,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { db } from '../../lib/firebase';
import {
  buildGoogleMapsSearchUrl,
  FUKUOKA_CENTER,
  isSafeExternalUrl,
  type ItineraryItem,
  type ItineraryPlan,
  type Place,
  type PlaceCategory,
} from '../../types';

export const DEFAULT_LEGACY_PLAN_ID = 'default';

interface PlanImportPlaceInput {
  name: string;
  category?: PlaceCategory;
  area?: string;
  lat?: number;
  lng?: number;
  address?: string;
  googleMapsUrl?: string;
  bookingUrl?: string;
  openingHours?: string;
  isRainyBackup?: boolean;
  notes?: string;
}

interface PlanImportStopInput {
  day: number;
  time?: string;
  placeName?: string;
  customTitle?: string;
  transportNote?: string;
  bookingUrl?: string;
  isBooked?: boolean;
}

export interface PlanImportPayload {
  planName: string;
  description?: string;
  daysCount?: number;
  places?: PlanImportPlaceInput[];
  itinerary: PlanImportStopInput[];
}

interface ItineraryPlanModalProps {
  plans: ItineraryPlan[];
  hasLegacyItems: boolean;
  activePlanId: string | null;
  places: Place[];
  itinerary: ItineraryItem[];
  currentUserName: string;
  currentUserUid?: string;
  initialTab?: 'manage' | 'import';
  onSelectPlan: (planId: string, openDay?: number) => void;
  onCreatePlan: (data: Omit<ItineraryPlan, 'id'>) => Promise<string | null | undefined>;
  onUpdatePlan: (id: string, data: Partial<ItineraryPlan>) => Promise<void>;
  onDeletePlan: (plan: ItineraryPlan) => Promise<void>;
  onDuplicatePlan: (sourcePlanId: string, sourceName: string, daysCount: number) => Promise<void>;
  onImported: (planId: string, summary: string) => void;
  onClose: () => void;
}

const VALID_CATEGORIES: PlaceCategory[] = ['food', 'sightseeing', 'shopping', 'cafe', 'other'];

function parsePlanJson(raw: string): { data?: PlanImportPayload; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  // Strip optional markdown ```json fences so users can paste directly from chat
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    const parsed = JSON.parse(cleaned) as Partial<PlanImportPayload>;
    if (!parsed || typeof parsed !== 'object') {
      return { error: 'JSON 格式不正確，最外層必須是物件 { ... }' };
    }
    if (!parsed.planName || typeof parsed.planName !== 'string' || !parsed.planName.trim()) {
      return { error: '缺少方案名稱 planName' };
    }
    if (!Array.isArray(parsed.itinerary) || parsed.itinerary.length === 0) {
      return { error: '缺少行程陣列 itinerary（至少需 1 筆項目）' };
    }
    return {
      data: {
        planName: parsed.planName.trim(),
        description:
          typeof parsed.description === 'string' ? parsed.description.trim() : undefined,
        daysCount:
          typeof parsed.daysCount === 'number' && parsed.daysCount >= 1
            ? Math.min(21, Math.round(parsed.daysCount))
            : undefined,
        places: Array.isArray(parsed.places) ? parsed.places : [],
        itinerary: parsed.itinerary,
      },
    };
  } catch {
    return { error: '無法解析 JSON，請確認已完整複製整段 { ... } 內容' };
  }
}

export function ItineraryPlanModal({
  plans,
  hasLegacyItems,
  activePlanId,
  places,
  itinerary,
  currentUserName,
  currentUserUid,
  initialTab = 'manage',
  onSelectPlan,
  onCreatePlan,
  onUpdatePlan,
  onDeletePlan,
  onDuplicatePlan,
  onImported,
  onClose,
}: ItineraryPlanModalProps) {
  const [tab, setTab] = useState<'manage' | 'import'>(initialTab);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDaysStr, setNewDaysStr] = useState('5');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDaysStr, setEditDaysStr] = useState('5');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [jsonText, setJsonText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedExport, setCopiedExport] = useState(false);

  const clampDays = (raw: string) => {
    const parsed = Math.round(Number(raw));
    if (Number.isNaN(parsed) || parsed < 1) return 1;
    return Math.min(21, parsed);
  };

  const parsedImport = useMemo(() => parsePlanJson(jsonText), [jsonText]);

  const countItemsForPlan = (planId: string) =>
    itinerary.filter((it) => (it.planId ?? DEFAULT_LEGACY_PLAN_ID) === planId).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creating || !newName.trim()) return;
    setCreating(true);
    try {
      const createdId = await onCreatePlan({
        name: newName.trim(),
        description: newDesc.trim() || undefined,
        daysCount: clampDays(newDaysStr),
        createdBy: currentUserName,
        createdAt: Date.now(),
      });
      setNewName('');
      setNewDesc('');
      setNewDaysStr('5');
      if (createdId) {
        onSelectPlan(createdId, 1);
        onClose();
      }
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (busyId || !editName.trim()) return;
    setBusyId(id);
    try {
      await onUpdatePlan(id, {
        name: editName.trim(),
        description: editDesc.trim() || undefined,
        daysCount: clampDays(editDaysStr),
      });
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicateWithGuard = async (
    sourcePlanId: string,
    sourceName: string,
    daysCount: number
  ) => {
    if (busyId) return;
    setBusyId(sourcePlanId);
    try {
      await onDuplicatePlan(sourcePlanId, sourceName, daysCount);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteWithGuard = async (plan: ItineraryPlan) => {
    if (busyId) return;
    setBusyId(plan.id);
    try {
      await onDeletePlan(plan);
    } finally {
      setBusyId(null);
    }
  };

  const handleImportJson = async () => {
    if (importing || !parsedImport.data || !db) return;
    setImporting(true);
    setImportError(null);
    try {
      const payload = parsedImport.data;
      const now = Date.now();
      const normalizeStopDay = (raw: unknown) =>
        Math.max(1, Math.min(21, Math.round(Number(raw) || 1)));
      const maxDayInStops = payload.itinerary.reduce(
        (m, s) => Math.max(m, normalizeStopDay(s.day)),
        1
      );
      const finalDaysCount = Math.min(
        21,
        Math.max(payload.daysCount ?? maxDayInStops, maxDayInStops)
      );

      // 1. Resolve / create places (dedupe by normalized name across both existing & incoming places)
      const existingByName = new Map<string, Place>();
      for (const p of places) {
        existingByName.set(p.name.trim().toLowerCase(), p);
      }

      const placeIdByNormName = new Map<string, string>();
      for (const [norm, p] of existingByName.entries()) {
        placeIdByNormName.set(norm, p.id);
      }

      type BatchOp =
        | { kind: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }
        | { kind: 'update'; ref: ReturnType<typeof doc>; data: Record<string, unknown> };
      const ops: BatchOp[] = [];
      let addedPlaces = 0;
      let updatedPlaces = 0;

      const planRef = doc(collection(db, 'itineraryPlans'));
      const planDoc: Record<string, unknown> = {
        name: payload.planName,
        daysCount: finalDaysCount,
        createdBy: currentUserName,
        createdAt: now,
      };
      if (payload.description) planDoc.description = payload.description;
      ops.push({ kind: 'set', ref: planRef, data: planDoc });

      for (let i = 0; i < (payload.places?.length ?? 0); i++) {
        const rawPlace = payload.places![i];
        const cleanName = rawPlace.name?.trim();
        if (!cleanName) continue;
        const norm = cleanName.toLowerCase();
        const existing = existingByName.get(norm);
        const safeBooking = isSafeExternalUrl(rawPlace.bookingUrl)
          ? rawPlace.bookingUrl!.trim()
          : undefined;
        const safeMaps = isSafeExternalUrl(rawPlace.googleMapsUrl)
          ? rawPlace.googleMapsUrl!.trim()
          : undefined;

        if (existing) {
          const patch: Record<string, unknown> = {};
          if (safeBooking && !existing.bookingUrl) patch.bookingUrl = safeBooking;
          if (rawPlace.openingHours?.trim() && !existing.openingHours) {
            patch.openingHours = rawPlace.openingHours.trim();
          }
          if (Object.keys(patch).length > 0) {
            ops.push({ kind: 'update', ref: doc(db, 'places', existing.id), data: patch });
            updatedPlaces++;
          }
          continue;
        }

        // Intra-batch deduplication: skip duplicate place entries in the same JSON payload
        if (placeIdByNormName.has(norm)) {
          continue;
        }

        const lat =
          typeof rawPlace.lat === 'number' && !Number.isNaN(rawPlace.lat)
            ? Number(rawPlace.lat.toFixed(6))
            : FUKUOKA_CENTER.lat;
        const lng =
          typeof rawPlace.lng === 'number' && !Number.isNaN(rawPlace.lng)
            ? Number(rawPlace.lng.toFixed(6))
            : FUKUOKA_CENTER.lng;
        const cat: PlaceCategory =
          rawPlace.category && VALID_CATEGORIES.includes(rawPlace.category)
            ? rawPlace.category
            : 'food';

        const placeRef = doc(collection(db, 'places'));
        const placeDoc: Record<string, unknown> = {
          name: cleanName,
          category: cat,
          area: rawPlace.area?.trim() || '福岡市區',
          lat,
          lng,
          googleMapsUrl: safeMaps || buildGoogleMapsSearchUrl(cleanName, lat, lng),
          isRainyBackup: Boolean(rawPlace.isRainyBackup),
          notes: rawPlace.notes?.trim() || '',
          votes: currentUserUid ? [currentUserUid] : [],
          createdBy: currentUserName,
          createdAt: now - i,
        };
        if (rawPlace.address?.trim()) placeDoc.address = rawPlace.address.trim();
        if (safeBooking) placeDoc.bookingUrl = safeBooking;
        if (rawPlace.openingHours?.trim()) placeDoc.openingHours = rawPlace.openingHours.trim();

        ops.push({ kind: 'set', ref: placeRef, data: placeDoc });
        placeIdByNormName.set(norm, placeRef.id);
        addedPlaces++;
      }

      // 2. Create itinerary stops grouped by day order
      const dayOrderCounter = new Map<number, number>();
      let addedStops = 0;
      for (const rawStop of payload.itinerary) {
        const day = normalizeStopDay(rawStop.day);
        const order = dayOrderCounter.get(day) ?? 0;
        dayOrderCounter.set(day, order + 1);

        const linkedId = rawStop.placeName?.trim()
          ? placeIdByNormName.get(rawStop.placeName.trim().toLowerCase())
          : undefined;
        const fallbackTitle = rawStop.customTitle?.trim() || rawStop.placeName?.trim();
        if (!linkedId && !fallbackTitle) continue;

        const stopRef = doc(collection(db, 'itinerary'));
        const stopDoc: Record<string, unknown> = {
          planId: planRef.id,
          day,
          order,
          isBooked: Boolean(rawStop.isBooked),
          updatedBy: currentUserName,
          updatedAt: now,
        };
        if (rawStop.time?.trim()) stopDoc.time = rawStop.time.trim();
        if (linkedId) {
          stopDoc.placeId = linkedId;
        } else if (fallbackTitle) {
          stopDoc.customTitle = fallbackTitle;
        }
        if (rawStop.transportNote?.trim()) {
          stopDoc.transportNote = rawStop.transportNote.trim();
        }
        if (isSafeExternalUrl(rawStop.bookingUrl)) {
          stopDoc.bookingUrl = rawStop.bookingUrl!.trim();
        }
        ops.push({ kind: 'set', ref: stopRef, data: stopDoc });
        addedStops++;
      }

      // Commit in <=400-op chunks to stay safely below Firestore's 500-op batch limit
      const CHUNK_SIZE = 400;
      for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db);
        const slice = ops.slice(i, i + CHUNK_SIZE);
        for (const op of slice) {
          if (op.kind === 'set') batch.set(op.ref, op.data);
          else batch.update(op.ref, op.data);
        }
        await batch.commit();
      }

      const parts = [`已建立方案「${payload.planName}」（${addedStops} 筆行程）`];
      if (addedPlaces > 0) parts.push(`新增 ${addedPlaces} 個地點`);
      if (updatedPlaces > 0) parts.push(`補齊 ${updatedPlaces} 個地點連結`);
      onImported(planRef.id, parts.join('，'));
      onClose();
    } catch {
      setImportError('匯入寫入失敗，請檢查網路連線後再試一次。');
    } finally {
      setImporting(false);
    }
  };

  const handleCopyCurrentPlanJson = async () => {
    const targetPlanId = activePlanId ?? plans[0]?.id ?? DEFAULT_LEGACY_PLAN_ID;
    const planMeta = plans.find((p) => p.id === targetPlanId);
    const items = itinerary
      .filter((it) => (it.planId ?? DEFAULT_LEGACY_PLAN_ID) === targetPlanId)
      .sort((a, b) => (a.day !== b.day ? a.day - b.day : a.order - b.order));
    const placeMap = new Map(places.map((p) => [p.id, p]));
    const usedPlaces = new Map<string, Place>();
    for (const it of items) {
      if (it.placeId && placeMap.has(it.placeId)) {
        usedPlaces.set(it.placeId, placeMap.get(it.placeId)!);
      }
    }

    const exportObj: PlanImportPayload = {
      planName: planMeta?.name ?? '預設行程',
      description: planMeta?.description,
      daysCount: planMeta?.daysCount ?? Math.max(3, ...items.map((i) => i.day)),
      places: Array.from(usedPlaces.values()).map((p) => ({
        name: p.name,
        category: p.category,
        area: p.area,
        lat: p.lat,
        lng: p.lng,
        address: p.address,
        googleMapsUrl: p.googleMapsUrl,
        bookingUrl: p.bookingUrl,
        openingHours: p.openingHours,
        isRainyBackup: p.isRainyBackup,
        notes: p.notes,
      })),
      itinerary: items.map((it) => ({
        day: it.day,
        time: it.time,
        placeName: it.placeId ? placeMap.get(it.placeId)?.name : undefined,
        customTitle: it.customTitle,
        transportNote: it.transportNote,
        bookingUrl: it.bookingUrl,
        isBooked: it.isBooked,
      })),
    };

    try {
      await navigator.clipboard.writeText(JSON.stringify(exportObj, null, 2));
      setCopiedExport(true);
      window.setTimeout(() => setCopiedExport(false), 2000);
    } catch {
      // Fallback: put into textarea so user can copy manually
      setJsonText(JSON.stringify(exportObj, null, 2));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        onClick={() => {
          if (!importing && !creating && !busyId) onClose();
        }}
        aria-label="關閉視窗"
        className="absolute inset-0 bg-rock-dark/35 backdrop-blur-[2px] animate-fade-in"
      />
      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-sheet-safe sm:pb-6 max-h-[90dvh] overflow-y-auto overscroll-contain shadow-sheet animate-sheet-up">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-rock-dark flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-net-blue" />
            行程方案管理
          </h3>
          <button
            type="button"
            disabled={importing || creating || Boolean(busyId)}
            onClick={onClose}
            aria-label="關閉"
            className="p-2 rounded-full bg-canvas text-sand-ink hover:text-rock-dark disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="grid grid-cols-2 gap-1.5 bg-canvas p-1 rounded-xl border border-sea-foam/60 mb-4">
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`py-2 rounded-lg text-xs font-semibold transition ${
              tab === 'manage' ? 'bg-white text-net-blue shadow-sm' : 'text-sand-ink'
            }`}
          >
            管理／新增方案
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`py-2 rounded-lg text-xs font-semibold transition inline-flex items-center justify-center gap-1 ${
              tab === 'import' ? 'bg-white text-net-blue shadow-sm' : 'text-sand-ink'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            匯入／匯出 JSON
          </button>
        </div>

        {tab === 'manage' ? (
          <div className="space-y-4">
            {/* Existing plans list */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-sand-ink">
                已建立的方案（點選方案即可切出對應 Day 1、Day 2...）
              </p>

              {hasLegacyItems && (
                <div
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                    activePlanId === DEFAULT_LEGACY_PLAN_ID
                      ? 'bg-sea-foam/35 border-net-blue/40'
                      : 'bg-canvas border-sea-foam/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPlan(DEFAULT_LEGACY_PLAN_ID, 1);
                      onClose();
                    }}
                    className="flex-1 text-left min-w-0"
                  >
                    <p className="text-sm font-semibold text-rock-dark truncate">預設行程</p>
                    <p className="text-[11px] text-sand-ink">
                      {countItemsForPlan(DEFAULT_LEGACY_PLAN_ID)} 筆行程（原有紀錄）
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busyId)}
                    onClick={() =>
                      void handleDuplicateWithGuard(DEFAULT_LEGACY_PLAN_ID, '預設行程', 5)
                    }
                    className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-net-blue disabled:opacity-50"
                    title="複製成新方案"
                    aria-label="複製成新方案"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {plans.length === 0 && !hasLegacyItems ? (
                <p className="text-xs text-sand-ink bg-canvas rounded-2xl px-3.5 py-4 text-center">
                  尚未建立任何行程方案，可在下方新增空白方案，或切到「匯入 JSON」一鍵匯入完整五天行程。
                </p>
              ) : (
                plans.map((plan) => {
                  const isEditing = editingId === plan.id;
                  const isActive = activePlanId === plan.id;
                  const count = countItemsForPlan(plan.id);
                  return (
                    <div
                      key={plan.id}
                      className={`p-3 rounded-2xl border transition ${
                        isActive
                          ? 'bg-sea-foam/35 border-net-blue/40'
                          : 'bg-canvas border-sea-foam/60'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="方案名稱"
                            className="w-full px-3 py-2 rounded-xl bg-white border border-sea-foam text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
                          />
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={editDesc}
                              onChange={(e) => setEditDesc(e.target.value)}
                              placeholder="簡短說明（選填）"
                              className="flex-1 px-3 py-2 rounded-xl bg-white border border-sea-foam text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
                            />
                            <input
                              type="number"
                              inputMode="numeric"
                              step="any"
                              value={editDaysStr}
                              onChange={(e) => setEditDaysStr(e.target.value)}
                              onBlur={() => setEditDaysStr(String(clampDays(editDaysStr)))}
                              className="w-16 px-2.5 py-2 rounded-xl bg-white border border-sea-foam text-base sm:text-xs text-center tabular-nums text-rock-dark outline-none focus:border-net-blue"
                              aria-label="天數"
                            />
                          </div>
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-3 py-1.5 rounded-xl bg-white text-xs text-sand-ink border border-sea-foam"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              disabled={busyId === plan.id || !editName.trim()}
                              onClick={() => void handleSaveEdit(plan.id)}
                              className="px-3 py-1.5 rounded-xl bg-net-blue text-white text-xs font-semibold disabled:opacity-50"
                            >
                              儲存
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectPlan(plan.id, 1);
                              onClose();
                            }}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-semibold text-rock-dark truncate">
                                {plan.name}
                              </p>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-net-blue font-semibold shrink-0 tabular-nums">
                                {plan.daysCount} 天 · {count} 筆
                              </span>
                            </div>
                            {plan.description && (
                              <p className="text-[11px] text-sand-ink mt-0.5 truncate">
                                {plan.description}
                              </p>
                            )}
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() =>
                                void handleDuplicateWithGuard(plan.id, plan.name, plan.daysCount)
                              }
                              className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-net-blue disabled:opacity-50"
                              title="複製方案（建立備案 B）"
                              aria-label="複製方案"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => {
                                setEditingId(plan.id);
                                setEditName(plan.name);
                                setEditDesc(plan.description ?? '');
                                setEditDaysStr(String(plan.daysCount));
                              }}
                              className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-net-blue disabled:opacity-50"
                              title="重新命名或調整天數"
                              aria-label="編輯方案"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyId)}
                              onClick={() => void handleDeleteWithGuard(plan)}
                              className="p-2 rounded-xl bg-white border border-sea-foam/70 text-sand-ink hover:text-terracotta-ink disabled:opacity-50"
                              title="刪除方案"
                              aria-label="刪除方案"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Create new blank plan */}
            <form
              onSubmit={handleCreate}
              className="p-3.5 rounded-2xl bg-canvas border border-sea-foam/70 space-y-2.5"
            >
              <p className="text-xs font-bold text-rock-dark flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-net-blue" />
                新增空白行程方案
              </p>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：方案 A・美食微醺五日、雨天室內備案..."
                className="w-full px-3 py-2.5 rounded-xl bg-white border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="方案簡介（選填）"
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-sea-foam/70 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
                />
                <div className="flex items-center gap-1 bg-white border border-sea-foam/70 rounded-xl px-2.5">
                  <span className="text-[11px] text-sand-ink">天數</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="any"
                    value={newDaysStr}
                    onChange={(e) => setNewDaysStr(e.target.value)}
                    onBlur={() => setNewDaysStr(String(clampDays(newDaysStr)))}
                    className="w-11 py-2 text-center text-base sm:text-xs font-semibold tabular-nums text-rock-dark outline-none"
                    aria-label="天數"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="w-full py-2.5 rounded-xl bg-net-blue text-white text-xs font-semibold shadow-card disabled:opacity-50"
              >
                {creating ? '建立中...' : '建立並切換到此方案'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-3.5">
            <p className="text-xs text-sand-ink leading-relaxed">
              貼上行程方案 JSON，系統會一次建立新方案、自動補齊景點座標與訂位連結，並排好 Day 1 ～ Day N 時間軸。
            </p>

            <textarea
              rows={7}
              value={jsonText}
              onChange={(e) => {
                setJsonText(e.target.value);
                if (importError) setImportError(null);
              }}
              placeholder={'{\n  "planName": "福岡五日美食微醺",\n  "daysCount": 5,\n  "places": [...],\n  "itinerary": [...]\n}'}
              className="w-full px-3 py-2.5 rounded-2xl bg-canvas border border-sea-foam/70 text-base sm:text-xs font-mono text-rock-dark outline-none focus:border-net-blue resize-y"
            />

            {(parsedImport.error || importError) && (
              <p className="text-xs text-terracotta-ink bg-terracotta/12 rounded-xl px-3 py-2">
                {importError ?? parsedImport.error}
              </p>
            )}

            {parsedImport.data && (
              <div className="text-xs text-net-blue bg-sea-foam/45 border border-net-blue/20 rounded-xl px-3.5 py-2.5 space-y-0.5">
                <p className="font-bold">即將匯入方案：{parsedImport.data.planName}</p>
                <p className="text-[11px] text-rock-dark">
                  共 {parsedImport.data.daysCount ?? '自動計算'} 天 ·{' '}
                  {parsedImport.data.itinerary.length} 筆行程 ·{' '}
                  {parsedImport.data.places?.length ?? 0} 個關聯地點（含訂位連結）
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCurrentPlanJson()}
                className="px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-net-blue text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {copiedExport ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    已複製
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    匯出現有方案
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!parsedImport.data || importing}
                onClick={() => void handleImportJson()}
                className="flex-1 py-2.5 rounded-xl bg-net-blue text-white text-xs font-semibold shadow-card disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {importing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    匯入中...
                  </>
                ) : (
                  <>
                    <Upload className="w-3.5 h-3.5" />
                    一鍵匯入行程方案
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
