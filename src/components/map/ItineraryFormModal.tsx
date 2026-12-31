import { Calendar, Check, CheckCircle2, Globe, Search, Train, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  getCategoryMeta,
  normalizeExternalUrl,
  type ItineraryItem,
  type Place,
} from '../../types';

interface ItineraryFormModalProps {
  planName?: string;
  daysCount: number;
  places: Place[];
  defaultDay: number;
  initialItem?: Partial<ItineraryItem> | null;
  isEdit?: boolean;
  onClose: () => void;
  onSave: (data: {
    day: number;
    time?: string;
    placeId?: string;
    customTitle?: string;
    transportNote?: string;
    bookingUrl?: string;
    isBooked: boolean;
  }) => Promise<void>;
}

export function ItineraryFormModal({
  planName,
  daysCount,
  places,
  defaultDay,
  initialItem,
  isEdit = false,
  onClose,
  onSave,
}: ItineraryFormModalProps) {
  const initialPlaceValid = Boolean(
    initialItem?.placeId && places.some((p) => p.id === initialItem.placeId)
  );
  const [day, setDay] = useState<number>(initialItem?.day ?? defaultDay);
  const [mode, setMode] = useState<'place' | 'custom'>(
    initialPlaceValid || (!initialItem?.customTitle && places.length > 0) ? 'place' : 'custom'
  );
  const [placeId, setPlaceId] = useState<string>(
    initialPlaceValid ? initialItem!.placeId! : places[0]?.id ?? ''
  );
  const [placeSearch, setPlaceSearch] = useState<string>('');
  const [customTitle, setCustomTitle] = useState<string>(initialItem?.customTitle ?? '');
  const [time, setTime] = useState<string>(initialItem?.time ?? '');
  const [transportNote, setTransportNote] = useState<string>(initialItem?.transportNote ?? '');
  const [bookingUrl, setBookingUrl] = useState<string>(initialItem?.bookingUrl ?? '');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isBooked, setIsBooked] = useState<boolean>(Boolean(initialItem?.isBooked));
  const [saving, setSaving] = useState(false);

  const filteredPlaces = useMemo(() => {
    const kw = placeSearch.trim().toLowerCase();
    if (!kw) return places;
    return places.filter((p) => `${p.name} ${p.area} ${p.notes}`.toLowerCase().includes(kw));
  }, [places, placeSearch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (mode === 'place' && !placeId) return;
    if (mode === 'custom' && !customTitle.trim()) return;

    const normalizedBooking = normalizeExternalUrl(bookingUrl);
    if (normalizedBooking.error) {
      setUrlError(normalizedBooking.error);
      return;
    }
    setUrlError(null);

    setSaving(true);
    try {
      await onSave({
        day,
        time: time.trim() || undefined,
        placeId: mode === 'place' ? placeId : undefined,
        customTitle: mode === 'custom' ? customTitle.trim() : undefined,
        transportNote: transportNote.trim() || undefined,
        bookingUrl: normalizedBooking.url,
        isBooked,
      });
      onClose();
    } catch {
      // Keep modal open on Firestore save failure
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
          <div className="min-w-0">
            <h3 className="text-lg font-bold text-rock-dark flex items-center gap-2">
              <Calendar className="w-5 h-5 text-net-blue shrink-0" />
              {isEdit ? '編輯行程項目' : '排入每日行程'}
            </h3>
            {planName && (
              <p className="text-[11px] text-sand-ink mt-0.5 truncate">目前方案：{planName}</p>
            )}
          </div>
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
          {/* Day & Time */}
          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">天數</label>
              <select
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
              >
                {Array.from({ length: Math.max(daysCount, day) }, (_, idx) => idx + 1).map((d) => (
                  <option key={d} value={d}>
                    Day {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">預計時間</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          </div>

          {/* Mode switch */}
          <div className="grid grid-cols-2 gap-1.5 bg-canvas p-1 rounded-xl border border-sea-foam/60">
            <button
              type="button"
              onClick={() => setMode('place')}
              className={`py-2 rounded-lg text-xs font-semibold transition ${
                mode === 'place' ? 'bg-white text-net-blue shadow-sm' : 'text-sand-ink'
              }`}
            >
              從口袋名單選取
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`py-2 rounded-lg text-xs font-semibold transition ${
                mode === 'custom' ? 'bg-white text-net-blue shadow-sm' : 'text-sand-ink'
              }`}
            >
              自訂交通／集合事項
            </button>
          </div>

          {mode === 'place' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-sand-ink">
                選擇口袋地點 *（共 {places.length} 筆）
              </label>
              {places.length === 0 ? (
                <p className="text-xs text-terracotta-ink bg-terracotta/12 rounded-xl px-3 py-2.5">
                  目前口袋名單尚無地點，請先新增地點或改用「自訂交通／集合事項」。
                </p>
              ) : (
                <>
                  <div className="flex items-center gap-2 bg-canvas rounded-xl px-3 py-2 border border-sea-foam/70">
                    <Search className="w-3.5 h-3.5 text-sand-ink shrink-0" />
                    <input
                      type="text"
                      enterKeyHint="search"
                      value={placeSearch}
                      onChange={(e) => setPlaceSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder="輸入關鍵字或區域快速找地點..."
                      className="w-full bg-transparent text-base sm:text-xs text-rock-dark outline-none placeholder:text-sand-ink/80"
                    />
                    {placeSearch && (
                      <button
                        type="button"
                        onClick={() => setPlaceSearch('')}
                        className="text-sand-ink"
                        aria-label="清除搜尋"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5 border border-sea-foam/50 rounded-xl p-1.5 bg-canvas/60">
                    {filteredPlaces.length === 0 ? (
                      <p className="text-xs text-sand-ink text-center py-4">找不到符合的地點</p>
                    ) : (
                      filteredPlaces.map((p) => {
                        const selected = placeId === p.id;
                        const meta = getCategoryMeta(p.category);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPlaceId(p.id)}
                            className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                              selected
                                ? 'bg-sea-foam text-net-blue font-semibold'
                                : 'bg-white text-rock-dark hover:bg-sea-foam/30'
                            }`}
                          >
                            <span className="truncate">
                              {p.name}{' '}
                              <span className="text-[11px] text-sand-ink font-normal">
                                （{p.area} · {meta.label}）
                              </span>
                            </span>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0 text-net-blue" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">
                事項標題 *
              </label>
              <input
                type="text"
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="例如：福岡機場搭乘地鐵前往博多站"
                className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1 flex items-center gap-1">
              <Train className="w-3.5 h-3.5 text-sea-ink" />
              交通方式備註（選填）
            </label>
            <input
              type="text"
              value={transportNote}
              onChange={(e) => setTransportNote(e.target.value)}
              placeholder="例如：空港線 2 站約 5 分鐘，出口西 6"
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1 flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-sea-ink" />
              訂位／相關連結（選填，留空沿用地點連結，可自動補 https://）
            </label>
            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={bookingUrl}
              onChange={(e) => {
                setBookingUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              placeholder="https://...（訂位頁、官網或票券連結）"
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
            />
            {urlError && (
              <p className="text-[11px] text-terracotta-ink mt-1 font-medium">{urlError}</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsBooked((v) => !v)}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition ${
              isBooked
                ? 'bg-sea-foam/60 border-net-blue/40 text-net-blue'
                : 'bg-canvas border-sea-foam/70 text-sand-ink'
            }`}
          >
            <span className="flex items-center gap-2 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              標記為「已預約」（餐廳訂位／門票／車票已完成）
            </span>
            <span
              className={`w-9 h-5 rounded-full p-0.5 shrink-0 transition-colors ${
                isBooked ? 'bg-net-blue' : 'bg-sand-shell/35'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                  isBooked ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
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
            disabled={saving || (mode === 'place' && !placeId)}
            className="flex-[2] py-3 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float disabled:opacity-60"
          >
            {saving ? '儲存中...' : isEdit ? '更新行程' : '加入行程'}
          </button>
        </div>
      </form>
    </div>
  );
}
