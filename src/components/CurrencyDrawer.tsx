import {
  ArrowLeftRight,
  Lock,
  Percent,
  RefreshCw,
  Unlock,
  WifiOff,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useCurrency } from '../contexts/CurrencyContext';

const QUICK_AMOUNTS = [1000, 5000, 10000];

function formatTime(ts: number | null): string {
  if (!ts) return '尚未更新';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

export function CurrencyFloatingButton() {
  const { openDrawer, isLocked } = useCurrency();

  return (
    <div className="fixed inset-x-0 top-safe-3 z-40 pointer-events-none">
      <div className="max-w-2xl mx-auto px-3 flex justify-end">
        <button
          type="button"
          onClick={openDrawer}
          aria-label="開啟日幣匯率換算器"
          className="pointer-events-auto relative w-11 h-11 rounded-full bg-net-blue text-white shadow-float border-2 border-white flex items-center justify-center hover:bg-net-blue/95 active:scale-95 transition"
        >
          <span className="text-lg font-bold leading-none">¥</span>
          {isLocked && (
            <span
              className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-sea-foam text-net-blue flex items-center justify-center border border-white"
              title="已鎖定自訂匯率"
            >
              <Lock className="w-2.5 h-2.5" />
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

export function CurrencyDrawer() {
  const {
    liveRate,
    activeRate,
    lastUpdated,
    isLocked,
    customRate,
    isLoading,
    isOfflineCache,
    isDrawerOpen,
    setLocked,
    setCustomRate,
    refreshRate,
    closeDrawer,
  } = useCurrency();

  const [rawInput, setRawInput] = useState<string>('5000');
  const [sourceUnit, setSourceUnit] = useState<'jpy' | 'twd'>('jpy');
  const [taxFree, setTaxFree] = useState<boolean>(false);

  if (!isDrawerOpen) return null;

  const customRateNum = parseFloat(customRate);
  const isCustomRateValid = !Number.isNaN(customRateNum) && customRateNum > 0;

  const handleClose = () => {
    if (isLocked && !isCustomRateValid) {
      setLocked(false);
    }
    closeDrawer();
  };

  const parsedInput = parseFloat(rawInput);
  const validInput = !Number.isNaN(parsedInput) && parsedInput >= 0;

  const jpyText =
    sourceUnit === 'jpy'
      ? rawInput
      : validInput && activeRate > 0
        ? String(Math.round(parsedInput / activeRate))
        : '';

  const twdText =
    sourceUnit === 'twd'
      ? rawInput
      : validInput
        ? String(Math.round(parsedInput * activeRate))
        : '';

  const handleJpyChange = (val: string) => {
    setSourceUnit('jpy');
    setRawInput(val);
  };

  const handleTwdChange = (val: string) => {
    setSourceUnit('twd');
    setRawInput(val);
  };

  const jpyVal = Math.max(0, parseFloat(jpyText) || 0);
  const taxFreeJpy = Math.round(jpyVal / 1.1);
  const taxFreeTwd = Math.round(taxFreeJpy * activeRate);
  const savedJpy = Math.max(0, Math.round(jpyVal - taxFreeJpy));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="關閉匯率抽屜"
        onClick={handleClose}
        className="absolute inset-0 bg-rock-dark/35 backdrop-blur-[2px] animate-fade-in"
      />

      {/* Bottom Sheet */}
      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] shadow-sheet p-5 pb-sheet-safe animate-sheet-up max-h-[90dvh] overflow-y-auto overscroll-contain">
        <div className="w-10 h-1 rounded-full bg-sand-shell/30 mx-auto mb-4" />

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-rock-dark flex items-center gap-2">
              <span className="w-7 h-7 rounded-full bg-sea-foam text-net-blue text-sm font-bold inline-flex items-center justify-center">
                ¥
              </span>
              日幣即時匯率換算
            </h2>
            <div className="flex items-center gap-2 mt-1 text-xs text-sand-ink tabular-nums">
              <span>1 JPY ≈ {liveRate.toFixed(4)} TWD</span>
              <span>·</span>
              <span>更新：{formatTime(lastUpdated)}</span>
              {isOfflineCache && (
                <span className="inline-flex items-center gap-1 text-terracotta-ink font-medium">
                  <WifiOff className="w-3 h-3" />
                  離線快取
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void refreshRate()}
              disabled={isLoading}
              aria-label="重新整理即時匯率"
              className="p-2 rounded-full bg-canvas text-net-blue hover:bg-sea-foam/60 transition"
              title="重新整理即時匯率"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-full bg-canvas text-sand-ink hover:text-rock-dark transition"
              aria-label="關閉"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Manual Rate Lock Bar */}
        <div className="bg-canvas rounded-2xl p-3.5 mb-4 border border-sea-foam/60">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setLocked(!isLocked)}
              className="flex items-center gap-2.5 text-left"
            >
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition ${
                  isLocked
                    ? 'bg-net-blue text-white'
                    : 'bg-white text-sand-ink border border-sea-foam'
                }`}
              >
                {isLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
              </span>
              <div>
                <p className="text-xs font-semibold text-rock-dark">手動鎖定自訂匯率</p>
                <p className="text-[11px] text-sand-ink">
                  {isLocked
                    ? isCustomRateValid
                      ? '目前使用自訂換匯成本（同步套用至分帳）'
                      : '請輸入大於 0 的匯率（目前暫用即時匯率）'
                    : '目前跟隨即時網路匯率'}
                </p>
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
                if (isLocked && !isCustomRateValid) {
                  setLocked(false);
                }
              }}
              aria-label="自訂日幣匯率"
              className={`w-24 text-right text-base sm:text-sm font-semibold tabular-nums px-2.5 py-1.5 rounded-xl border outline-none transition ${
                isLocked
                  ? 'bg-white border-net-blue text-net-blue'
                  : 'bg-white/70 border-sea-foam text-sand-ink'
              }`}
            />
          </div>
        </div>

        {/* Bidirectional Converter */}
        <div className="space-y-3 mb-4">
          <div className="bg-canvas rounded-2xl p-3.5 border border-transparent focus-within:border-net-blue/40 focus-within:bg-white transition">
            <div className="flex items-center justify-between text-xs text-sand-ink mb-1">
              <span className="font-medium">日幣 (JPY)</span>
              <span>含稅原價</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-net-blue">¥</span>
              <input
                type="number"
                inputMode="decimal"
                value={jpyText}
                onChange={(e) => handleJpyChange(e.target.value)}
                placeholder="輸入日幣金額"
                className="w-full bg-transparent text-2xl font-bold tabular-nums text-rock-dark outline-none"
              />
            </div>
          </div>

          <div className="flex justify-center -my-1.5 relative z-10">
            <div className="w-8 h-8 rounded-full bg-sea-foam text-net-blue flex items-center justify-center border-2 border-white shadow-sm">
              <ArrowLeftRight className="w-4 h-4 rotate-90" />
            </div>
          </div>

          <div className="bg-canvas rounded-2xl p-3.5 border border-transparent focus-within:border-net-blue/40 focus-within:bg-white transition">
            <div className="flex items-center justify-between text-xs text-sand-ink mb-1 tabular-nums">
              <span className="font-medium">新台幣 (TWD)</span>
              <span>套用匯率 {activeRate.toFixed(4)}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-sea-ink">NT$</span>
              <input
                type="number"
                inputMode="decimal"
                value={twdText}
                onChange={(e) => handleTwdChange(e.target.value)}
                placeholder="輸入台幣金額"
                className="w-full bg-transparent text-2xl font-bold tabular-nums text-rock-dark outline-none"
              />
            </div>
          </div>
        </div>

        {/* Quick Chips */}
        <div className="flex items-center gap-2 mb-4 flex-wrap">
          {QUICK_AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => handleJpyChange(String(amt))}
              className="flex-1 min-w-[76px] py-2 px-3 rounded-xl bg-sea-foam/65 text-net-blue text-xs font-semibold tabular-nums hover:bg-sea-foam active:scale-95 transition"
            >
              ¥{amt.toLocaleString()}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setRawInput('')}
            className="py-2 px-3.5 rounded-xl bg-canvas text-sand-ink text-xs font-medium hover:text-rock-dark transition"
          >
            清除
          </button>
        </div>

        {/* Tax-Free 10% Deduction Switch */}
        <div
          className={`rounded-2xl p-4 border transition ${
            taxFree
              ? 'bg-sea-foam/55 border-net-blue/30'
              : 'bg-canvas border-sea-foam/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  taxFree ? 'bg-net-blue text-white' : 'bg-white text-sea-ink'
                }`}
              >
                <Percent className="w-4 h-4" />
              </span>
              <div>
                <p className="text-sm font-semibold text-rock-dark">免稅計算（扣除 10% 消費稅）</p>
                <p className="text-[11px] text-sand-ink">含稅金額 ÷ 1.1（滿 ¥5,500 含稅適用）</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={taxFree}
              onClick={() => setTaxFree((v) => !v)}
              className={`w-12 h-7 rounded-full p-1 shrink-0 transition-colors ${
                taxFree ? 'bg-net-blue' : 'bg-sand-shell/40'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  taxFree ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {taxFree && (
            <div className="mt-3.5 pt-3.5 border-t border-net-blue/15 flex items-end justify-between tabular-nums">
              <div>
                <p className="text-[11px] text-net-blue font-medium">退稅後金額</p>
                <p className="text-xl font-bold text-net-blue">
                  ¥{taxFreeJpy.toLocaleString()}
                </p>
                <p className="text-[11px] text-sand-ink mt-0.5">
                  約省下 ¥{savedJpy.toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-sand-ink">折合台幣</p>
                <p className="text-xl font-bold text-rock-dark">
                  NT$ {taxFreeTwd.toLocaleString()}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
