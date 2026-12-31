import { CloudRain, MapPin, X } from 'lucide-react';
import { useState } from 'react';
import {
  buildGoogleMapsSearchUrl,
  FUKUOKA_CENTER,
  normalizeExternalUrl,
  PLACE_CATEGORIES,
  type Place,
  type PlaceCategory,
} from '../../types';

interface PlaceFormModalProps {
  initialPlace?: Partial<Place> | null;
  isEdit?: boolean;
  onClose: () => void;
  onSave: (data: {
    name: string;
    category: PlaceCategory;
    area: string;
    lat: number;
    lng: number;
    address?: string;
    googleMapsUrl: string;
    bookingUrl?: string;
    openingHours?: string;
    isRainyBackup: boolean;
    notes: string;
  }) => Promise<void>;
}

export function PlaceFormModal({
  initialPlace,
  isEdit = false,
  onClose,
  onSave,
}: PlaceFormModalProps) {
  const [name, setName] = useState(initialPlace?.name ?? '');
  const [category, setCategory] = useState<PlaceCategory>(initialPlace?.category ?? 'food');
  const [area, setArea] = useState(initialPlace?.area ?? '博多');
  const [lat, setLat] = useState(String(initialPlace?.lat ?? FUKUOKA_CENTER.lat));
  const [lng, setLng] = useState(String(initialPlace?.lng ?? FUKUOKA_CENTER.lng));
  const [address, setAddress] = useState(initialPlace?.address ?? '');
  const [googleMapsUrl, setGoogleMapsUrl] = useState(initialPlace?.googleMapsUrl ?? '');
  const [bookingUrl, setBookingUrl] = useState(initialPlace?.bookingUrl ?? '');
  const [openingHours, setOpeningHours] = useState(initialPlace?.openingHours ?? '');
  const [isRainyBackup, setIsRainyBackup] = useState(Boolean(initialPlace?.isRainyBackup));
  const [notes, setNotes] = useState(initialPlace?.notes ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !name.trim()) return;

    const parsedLat = parseFloat(lat);
    const parsedLng = parseFloat(lng);
    const finalLat = Number.isNaN(parsedLat) ? FUKUOKA_CENTER.lat : parsedLat;
    const finalLng = Number.isNaN(parsedLng) ? FUKUOKA_CENTER.lng : parsedLng;
    if (finalLat < -90 || finalLat > 90 || finalLng < -180 || finalLng > 180) {
      setFormError('座標超出有效範圍（緯度需介於 -90～90，經度需介於 -180～180），請確認沒有填反。');
      return;
    }

    const normalizedMaps = normalizeExternalUrl(googleMapsUrl);
    if (normalizedMaps.error) {
      setFormError(`Google Maps 連結錯誤：${normalizedMaps.error}`);
      return;
    }
    const normalizedBooking = normalizeExternalUrl(bookingUrl);
    if (normalizedBooking.error) {
      setFormError(`訂位／官網連結錯誤：${normalizedBooking.error}`);
      return;
    }
    setFormError(null);

    const finalUrl =
      normalizedMaps.url || buildGoogleMapsSearchUrl(name.trim(), finalLat, finalLng);

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        category,
        area: area.trim() || '福岡市區',
        lat: finalLat,
        lng: finalLng,
        address: address.trim() || undefined,
        googleMapsUrl: finalUrl,
        bookingUrl: normalizedBooking.url,
        openingHours: openingHours.trim() || undefined,
        isRainyBackup,
        notes: notes.trim(),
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
          <h3 className="text-lg font-bold text-rock-dark flex items-center gap-2">
            <MapPin className="w-5 h-5 text-net-blue" />
            {isEdit ? '編輯地點' : '新增口袋地點'}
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
          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">地點名稱 *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：博多一双 博多駅東本店"
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1.5">分類</label>
            <div className="grid grid-cols-5 gap-1.5">
              {PLACE_CATEGORIES.map((cat) => (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => setCategory(cat.value)}
                  className={`py-2 rounded-xl text-xs font-medium transition border ${
                    category === cat.value
                      ? 'bg-net-blue text-white border-net-blue'
                      : 'bg-canvas text-rock-dark border-sea-foam/60'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">區域</label>
              <input
                type="text"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="博多 / 天神 / 中洲 / 糸島"
                className="w-full px-3 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">營業時間</label>
              <input
                type="text"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                placeholder="11:00 - 21:00"
                className="w-full px-3 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">地址（選填）</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="福岡市博多区..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">緯度 (Lat)</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={lat}
                onChange={(e) => {
                  setLat(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-xs tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-sand-ink mb-1">經度 (Lng)</label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                value={lng}
                onChange={(e) => {
                  setLng(e.target.value);
                  if (formError) setFormError(null);
                }}
                className="w-full px-3 py-2 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-xs tabular-nums text-rock-dark outline-none focus:border-net-blue"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">
              Google Maps 連結（留空自動產生，可自動補 https://）
            </label>
            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={googleMapsUrl}
              onChange={(e) => {
                setGoogleMapsUrl(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="https://maps.google.com/..."
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">
              訂位／官網連結（選填，可自動補 https://）
            </label>
            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={bookingUrl}
              onChange={(e) => {
                setBookingUrl(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="https://...（餐廳官網、HotPepper、Tabelog 等）"
              className="w-full px-3 py-2 rounded-xl bg-canvas border border-sea-foam/70 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue"
            />
          </div>

          {formError && (
            <p className="text-xs text-terracotta-ink bg-terracotta/12 rounded-xl px-3 py-2 font-medium">
              {formError}
            </p>
          )}

          <button
            type="button"
            onClick={() => setIsRainyBackup((v) => !v)}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition ${
              isRainyBackup
                ? 'bg-shell-purple/35 border-shell-purple text-rock-dark'
                : 'bg-canvas border-sea-foam/70 text-sand-ink'
            }`}
          >
            <span className="flex items-center gap-2 text-xs font-medium">
              <CloudRain className="w-4 h-4 text-net-blue shrink-0" />
              標記為「雨天備案」（室內景點／地下街／百貨）
            </span>
            <span
              className={`w-9 h-5 rounded-full p-0.5 shrink-0 transition-colors ${
                isRainyBackup ? 'bg-net-blue' : 'bg-sand-shell/35'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                  isRainyBackup ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          <div>
            <label className="block text-xs font-medium text-sand-ink mb-1">旅伴備註</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="必點菜色、排隊秘訣或預約注意事項..."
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
            {saving ? '儲存中...' : isEdit ? '更新地點' : '加入口袋名單'}
          </button>
        </div>
      </form>
    </div>
  );
}
