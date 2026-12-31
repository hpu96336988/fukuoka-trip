import { Download, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import { useState } from 'react';
import {
  buildGoogleMapsSearchUrl,
  FUKUOKA_CENTER,
  type Place,
  type PlaceCategory,
} from '../../types';

interface ImportPlacesModalProps {
  existingPlaces: Place[];
  currentUserName: string;
  currentUserUid?: string;
  onBatchAddPlaces: (entries: Omit<Place, 'id'>[]) => Promise<number>;
  onClose: () => void;
}

function isAlreadyImported(candidate: { name: string }, existing: Place[]) {
  const normName = candidate.name.trim().toLowerCase();
  return existing.some((p) => p.name.trim().toLowerCase() === normName);
}

function parseCsvRows(text: string): { title: string; note: string; url: string }[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }

  if (rows.length === 0) return [];

  const header = rows[0].map((h) => h.toLowerCase());
  const titleIdx = header.findIndex((h) => h.includes('title') || h.includes('名稱'));
  const noteIdx = header.findIndex(
    (h) => h.includes('note') || h.includes('comment') || h.includes('備註')
  );
  const urlIdx = header.findIndex((h) => h.includes('url') || h.includes('連結'));

  const startIdx = titleIdx >= 0 ? 1 : 0;
  const effectiveTitleIdx = titleIdx >= 0 ? titleIdx : 0;

  return rows
    .slice(startIdx)
    .map((r) => ({
      title: (r[effectiveTitleIdx] ?? '').trim(),
      note: noteIdx >= 0 ? (r[noteIdx] ?? '').trim() : '',
      url: urlIdx >= 0 ? (r[urlIdx] ?? '').trim() : '',
    }))
    .filter((item) => item.title.length > 0);
}

async function resolvePlaceViaGoogleMaps(
  query: string
): Promise<{ lat: number; lng: number; address?: string; category?: PlaceCategory } | null> {
  const PlaceClass = window.google?.maps?.places?.Place;
  if (!PlaceClass?.searchByText) return null;

  try {
    const { places } = await PlaceClass.searchByText({
      textQuery: query,
      fields: ['displayName', 'location', 'formattedAddress', 'types'],
      locationBias: {
        center: FUKUOKA_CENTER,
        radius: 50000,
      },
      language: 'zh-TW',
      maxResultCount: 1,
    });
    const first = places?.[0];
    if (!first?.location) return null;
    const types = first.types ?? [];
    let category: PlaceCategory = 'food';
    if (types.includes('cafe') || types.includes('coffee_shop') || types.includes('bakery')) {
      category = 'cafe';
    } else if (types.includes('shopping_mall') || types.includes('store')) {
      category = 'shopping';
    } else if (
      types.includes('tourist_attraction') ||
      types.includes('park') ||
      types.includes('museum')
    ) {
      category = 'sightseeing';
    }
    return {
      lat: first.location.lat(),
      lng: first.location.lng(),
      address: first.formattedAddress ?? undefined,
      category,
    };
  } catch {
    return null;
  }
}

function delay(ms: number) {
  return new Promise((r) => window.setTimeout(r, ms));
}

export function ImportPlacesModal({
  existingPlaces,
  currentUserName,
  currentUserUid,
  onBatchAddPlaces,
  onClose,
}: ImportPlacesModalProps) {
  const [pastedText, setPastedText] = useState('');
  const [importing, setImporting] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unresolvedNames, setUnresolvedNames] = useState<string[]>([]);

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPastedText(String(reader.result ?? ''));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleImportCsvOrText = async () => {
    const trimmed = pastedText.trim();
    if (!trimmed || importing) return;

    const isCsv = trimmed.includes(',') && /title|url|名稱/i.test(trimmed.split('\n')[0] ?? '');
    const entries = isCsv
      ? parseCsvRows(trimmed)
      : trimmed
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => ({ title: line, note: '', url: '' }));

    if (entries.length === 0) return;

    setImporting(true);
    setResultMsg(null);
    setErrorMsg(null);
    setUnresolvedNames([]);

    let skipped = 0;
    const unresolved: string[] = [];
    const batchPayloads: Omit<Place, 'id'>[] = [];
    const seenInBatch = new Set<string>();
    const baseTime = Date.now();

    try {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const normTitle = entry.title.trim().toLowerCase();
        setProgressText(`正在定位 ${i + 1} / ${entries.length}：${entry.title}`);
        if (isAlreadyImported({ name: entry.title }, existingPlaces) || seenInBatch.has(normTitle)) {
          skipped++;
          continue;
        }
        seenInBatch.add(normTitle);
        const resolved = await resolvePlaceViaGoogleMaps(entry.title);
        if (!resolved) {
          unresolved.push(entry.title);
        }
        const lat = resolved?.lat ?? FUKUOKA_CENTER.lat;
        const lng = resolved?.lng ?? FUKUOKA_CENTER.lng;
        batchPayloads.push({
          name: entry.title,
          category: resolved?.category ?? 'food',
          area: '福岡市區',
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          address: resolved?.address,
          googleMapsUrl: entry.url || buildGoogleMapsSearchUrl(entry.title, lat, lng),
          isRainyBackup: false,
          notes: entry.note,
          votes: currentUserUid ? [currentUserUid] : [],
          createdBy: currentUserName,
          createdAt: baseTime - i,
        });
        if (i < entries.length - 1) {
          await delay(240);
        }
      }

      if (batchPayloads.length > 0) {
        setProgressText(`正在批次寫入 ${batchPayloads.length} 筆地點...`);
        await onBatchAddPlaces(batchPayloads);
      }

      setProgressText(null);
      setUnresolvedNames(unresolved);
      setResultMsg(
        `完成匯入 ${batchPayloads.length} 筆${skipped > 0 ? `（略過重複 ${skipped} 筆）` : ''}！`
      );
      if (unresolved.length === 0) {
        window.setTimeout(() => onClose(), 950);
      }
    } catch {
      setProgressText(null);
      setErrorMsg('批次匯入失敗，請檢查網路連線後再試一次。');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <button
        type="button"
        onClick={() => {
          if (!importing) onClose();
        }}
        aria-label="關閉匯入視窗"
        className="absolute inset-0 bg-rock-dark/35 backdrop-blur-[2px] animate-fade-in"
      />
      <div className="relative w-full max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 pb-sheet-safe sm:pb-6 max-h-[88dvh] flex flex-col shadow-sheet animate-sheet-up">
        {/* Header */}
        <div className="flex items-center justify-between mb-3 shrink-0">
          <div>
            <h3 className="text-lg font-bold text-rock-dark flex items-center gap-2">
              <Download className="w-5 h-5 text-net-blue" />
              批次匯入地點
            </h3>
            <p className="text-xs text-sand-ink mt-0.5">
              支援 Google Takeout 匯出的 .csv 檔或直接貼上店名清單
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            aria-label="關閉"
            className="p-2 rounded-full bg-canvas text-sand-ink hover:text-rock-dark"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex flex-col space-y-3 overflow-y-auto overscroll-contain">
          <label className="flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl border-2 border-dashed border-sea-blue/50 bg-canvas text-xs font-semibold text-net-blue cursor-pointer hover:bg-sea-foam/30 transition">
            <Upload className="w-4 h-4" />
            <FileSpreadsheet className="w-4 h-4" />
            選擇 Google Takeout 匯出的 .csv 檔案
            <input
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={handleCsvFileUpload}
              className="hidden"
            />
          </label>

          <div className="flex-1 flex flex-col">
            <label className="text-xs font-medium text-sand-ink mb-1">
              或直接貼上店名清單（一行一筆，自動透過 Google Maps 定位座標並去重）
            </label>
            <textarea
              rows={7}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder={'博多一双 博多駅東本店\n大濠公園\n天神地下街'}
              className="w-full flex-1 px-3.5 py-2.5 rounded-2xl bg-canvas border border-sea-foam/70 text-base sm:text-xs text-rock-dark outline-none focus:border-net-blue resize-none"
            />
          </div>

          {progressText && (
            <p className="text-xs text-net-blue flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span className="truncate">{progressText}</span>
            </p>
          )}
          {errorMsg && (
            <p className="text-xs font-semibold text-terracotta-ink bg-terracotta/12 px-3 py-2 rounded-xl">
              {errorMsg}
            </p>
          )}
          {resultMsg && (
            <p className="text-xs font-semibold text-net-blue bg-sea-foam/60 px-3 py-2 rounded-xl">
              ✓ {resultMsg}
            </p>
          )}
          {unresolvedNames.length > 0 && (
            <div className="text-xs text-terracotta-ink bg-terracotta/12 px-3 py-2.5 rounded-xl space-y-1">
              <p className="font-semibold">
                以下 {unresolvedNames.length} 筆未能精準定位，已暫放於福岡市中心（可事後編輯座標）：
              </p>
              <p className="text-[11px]">{unresolvedNames.join('、')}</p>
            </div>
          )}

          <button
            type="button"
            disabled={importing || !pastedText.trim()}
            onClick={() => void handleImportCsvOrText()}
            className="w-full py-3 rounded-2xl bg-net-blue text-white text-sm font-semibold shadow-float disabled:opacity-50"
          >
            {importing ? '定位並匯入中...' : '開始批次匯入'}
          </button>
        </div>
      </div>
    </div>
  );
}
