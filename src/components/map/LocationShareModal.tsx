import {
  Clock,
  Loader2,
  MapPin,
  Navigation,
  Radio,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { TripMember } from '../../types';

const QUICK_STATUS_CHIPS = ['集合等你', '排隊中', '逛街中', '喝咖啡休息', '先回飯店'];

export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `約 ${Math.round(meters)} 公尺`;
  return `約 ${(meters / 1000).toFixed(1)} 公里`;
}

export function formatRelativeTime(ts: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return '剛剛';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分鐘前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小時前`;
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

interface LocationShareModalProps {
  currentUserUid?: string;
  membersWithLocation: TripMember[];
  now?: number;
  isLiveSharing: boolean;
  isCheckingIn: boolean;
  statusDraft: string;
  onStatusDraftChange: (val: string) => void;
  onToggleLive: () => void;
  onCheckInOnce: () => Promise<void>;
  onClearMyLocation: () => Promise<void>;
  onFocusMember: (member: TripMember) => void;
  onClose: () => void;
}

export function LocationShareModal({
  currentUserUid,
  membersWithLocation,
  now = Date.now(),
  isLiveSharing,
  isCheckingIn,
  statusDraft,
  onStatusDraftChange,
  onToggleLive,
  onCheckInOnce,
  onClearMyLocation,
  onFocusMember,
  onClose,
}: LocationShareModalProps) {
  const [clearing, setClearing] = useState(false);

  const myMember = membersWithLocation.find((m) => m.uid === currentUserUid);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="旅伴即時位置與打卡"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="關閉位置分享視窗"
        className="absolute inset-0 bg-rock-dark/35 backdrop-blur-[2px] animate-fade-in"
      />

      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-sheet-safe sm:pb-6 max-h-[88dvh] flex flex-col shadow-sheet animate-sheet-up">
        <div className="w-10 h-1 rounded-full bg-sand-shell/30 mx-auto mb-3 sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                isLiveSharing ? 'bg-net-blue text-white' : 'bg-sea-foam text-net-blue'
              }`}
            >
              <Radio className={`w-4 h-4 ${isLiveSharing ? 'animate-pulse' : ''}`} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-rock-dark leading-tight">旅伴位置與打卡</h2>
              <p className="text-[11px] text-sand-ink">僅白名單旅伴可見，隨時可關閉或清除</p>
            </div>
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

        <div className="flex-1 overflow-y-auto overscroll-contain space-y-4 pr-0.5">
          {/* Status Note Input + Quick Chips */}
          <section className="bg-canvas rounded-2xl p-3.5 border border-sea-foam/60 space-y-2.5">
            <label className="block text-xs font-semibold text-rock-dark">
              狀態備註（選填，會顯示在地圖頭像旁）
            </label>
            <input
              type="text"
              maxLength={30}
              value={statusDraft}
              onChange={(e) => onStatusDraftChange(e.target.value)}
              placeholder="例如：在博多站西 6 出口等你、排一双拉麵中..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-sea-foam/70 text-base sm:text-sm text-rock-dark outline-none focus:border-net-blue"
            />
            <div className="flex items-center gap-1.5 flex-wrap">
              {QUICK_STATUS_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => onStatusDraftChange(chip)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
                    statusDraft === chip
                      ? 'bg-sea-foam text-net-blue border-net-blue/30 font-semibold'
                      : 'bg-white text-sand-ink border-sea-foam/70 hover:text-rock-dark'
                  }`}
                >
                  {chip}
                </button>
              ))}
              {statusDraft && (
                <button
                  type="button"
                  onClick={() => onStatusDraftChange('')}
                  className="px-2 py-1 rounded-full text-[11px] text-sand-ink hover:text-rock-dark"
                >
                  清除
                </button>
              )}
            </div>
          </section>

          {/* Mode 1: Live Sharing Toggle */}
          <section
            className={`rounded-2xl p-4 border transition ${
              isLiveSharing
                ? 'bg-sea-foam/55 border-net-blue/35'
                : 'bg-canvas border-sea-foam/60'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-rock-dark flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-net-blue shrink-0" />
                  即時位置分享
                </p>
                <p className="text-[11px] text-sand-ink mt-0.5 leading-relaxed">
                  {isLiveSharing
                    ? '已開啟：移動超過 15 公尺或每 15 秒自動同步位置（頁面縮到背景時手機會暫停更新）。'
                    : '開啟後會即時同步你的位置到地圖上，方便逛街分頭行動時找人。'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isLiveSharing}
                onClick={onToggleLive}
                className={`w-12 h-7 rounded-full p-1 shrink-0 transition-colors ${
                  isLiveSharing ? 'bg-net-blue' : 'bg-sand-shell/40'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    isLiveSharing ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </section>

          {/* Mode 2: One-shot Check-in Button */}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={isCheckingIn}
              onClick={() => void onCheckInOnce()}
              className="flex-1 py-3 px-4 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float flex items-center justify-center gap-2 hover:bg-net-blue/95 active:scale-[0.99] transition disabled:opacity-60"
            >
              {isCheckingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <MapPin className="w-4 h-4" />
              )}
              {isCheckingIn ? '定位打卡中...' : '單次打卡「我在這裡」（最省電）'}
            </button>

            {myMember && (
              <button
                type="button"
                disabled={clearing}
                onClick={async () => {
                  setClearing(true);
                  try {
                    await onClearMyLocation();
                  } finally {
                    setClearing(false);
                  }
                }}
                title="從地圖清除我的位置標記"
                aria-label="從地圖清除我的位置標記"
                className="px-3.5 py-3 rounded-2xl bg-terracotta/12 text-terracotta-ink text-xs font-semibold inline-flex items-center gap-1 hover:bg-terracotta/20 transition shrink-0"
              >
                <Trash2 className="w-4 h-4" />
                清除
              </button>
            )}
          </div>

          {/* Active Companion Locations List */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-bold text-rock-dark flex items-center gap-1.5">
                <Users className="w-4 h-4 text-net-blue" />
                目前地圖上的旅伴（{membersWithLocation.length} 人）
              </h3>
            </div>

            {membersWithLocation.length === 0 ? (
              <div className="bg-canvas rounded-2xl p-5 text-center text-xs text-sand-ink border border-sea-foam/60">
                目前尚未有旅伴標註位置，點上方「單次打卡」或開啟「即時位置分享」試試看！
              </div>
            ) : (
              <div className="space-y-2">
                {membersWithLocation.map((m) => {
                  const loc = m.location!;
                  const isMe = m.uid === currentUserUid;
                  const recentlyLive = loc.isLive && now - loc.updatedAt < 5 * 60 * 1000;
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      onClick={() => {
                        onFocusMember(m);
                        onClose();
                      }}
                      className="w-full text-left p-3 rounded-2xl bg-canvas border border-sea-foam/60 hover:bg-sea-foam/25 transition flex items-center gap-3"
                    >
                      <div className="relative shrink-0">
                        {m.photoURL ? (
                          <img
                            src={m.photoURL}
                            alt={m.displayName}
                            className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm"
                          />
                        ) : (
                          <span className="w-10 h-10 rounded-full bg-net-blue text-white font-bold text-sm flex items-center justify-center border-2 border-white shadow-sm">
                            {m.displayName.slice(0, 1)}
                          </span>
                        )}
                        {recentlyLive && (
                          <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-net-blue border-2 border-white" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-rock-dark truncate">
                            {m.displayName}
                          </span>
                          {isMe && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sea-foam text-net-blue font-semibold">
                              我
                            </span>
                          )}
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                              recentlyLive
                                ? 'bg-net-blue text-white'
                                : 'bg-white text-sand-ink border border-sea-foam/70'
                            }`}
                          >
                            {recentlyLive ? '即時中' : '已打卡'}
                          </span>
                        </div>
                        {loc.statusText && (
                          <p className="text-xs text-rock-dark/90 mt-0.5 truncate">
                            「{loc.statusText}」
                          </p>
                        )}
                        <p className="text-[11px] text-sand-ink mt-0.5 flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3 text-sea-ink" />
                          {formatRelativeTime(loc.updatedAt, now)}更新
                        </p>
                      </div>

                      <Navigation className="w-4 h-4 text-net-blue shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
