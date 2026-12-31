import type { ShoppingItem } from '../types';

/** Hard per-photo limit (~95 KB, well below Firestore's 1 MB document ceiling) */
export const SHOPPING_PHOTO_MAX_BYTES = 95 * 1024;

/** Conservative App-level safety cap (50 MB = ~5% of Firebase Spark 1 GB free tier) */
export const SHOPPING_PHOTO_BUDGET_BYTES = 50 * 1024 * 1024;

/** Firebase Spark free tier total Firestore storage reference (1 GiB) */
export const FIRESTORE_FREE_STORAGE_BYTES = 1024 * 1024 * 1024;

/** Soft warning thresholds relative to the 50 MB App safety cap */
export const SHOPPING_PHOTO_WARN_RATIO = 0.6;
export const SHOPPING_PHOTO_DANGER_RATIO = 0.85;

/** Reject unreasonably huge raw files before decoding in browser memory */
const MAX_INPUT_FILE_BYTES = 25 * 1024 * 1024;

export interface CompressedImageResult {
  dataUrl: string;
  byteSize: number;
  width: number;
  height: number;
}

export interface ShoppingPhotoUsage {
  photoCount: number;
  totalBytes: number;
  boughtPhotoCount: number;
  boughtBytes: number;
  budgetBytes: number;
  budgetPct: number;
  freeTierPct: number;
  status: 'ok' | 'warn' | 'danger' | 'full';
  isFull: boolean;
}

export function estimateDataUrlBytes(dataUrl?: string): number {
  if (!dataUrl) return 0;
  // Base64 Data URLs are ASCII, so string length equals UTF-8 byte size in Firestore
  return dataUrl.length;
}

export function formatStorageBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function computeShoppingPhotoUsage(items: ShoppingItem[]): ShoppingPhotoUsage {
  let photoCount = 0;
  let totalBytes = 0;
  let boughtPhotoCount = 0;
  let boughtBytes = 0;

  for (const item of items) {
    if (!item.imageDataUrl) continue;
    const size = item.imageSizeBytes ?? estimateDataUrlBytes(item.imageDataUrl);
    photoCount += 1;
    totalBytes += size;
    if (item.isBought) {
      boughtPhotoCount += 1;
      boughtBytes += size;
    }
  }

  const ratio = totalBytes / SHOPPING_PHOTO_BUDGET_BYTES;
  const budgetPct = Math.min(100, Number((ratio * 100).toFixed(2)));
  const freeTierPct = Number(((totalBytes / FIRESTORE_FREE_STORAGE_BYTES) * 100).toFixed(3));

  let status: ShoppingPhotoUsage['status'] = 'ok';
  if (totalBytes >= SHOPPING_PHOTO_BUDGET_BYTES) {
    status = 'full';
  } else if (ratio >= SHOPPING_PHOTO_DANGER_RATIO) {
    status = 'danger';
  } else if (ratio >= SHOPPING_PHOTO_WARN_RATIO) {
    status = 'warn';
  }

  return {
    photoCount,
    totalBytes,
    boughtPhotoCount,
    boughtBytes,
    budgetBytes: SHOPPING_PHOTO_BUDGET_BYTES,
    budgetPct,
    freeTierPct,
    status,
    isFull: status === 'full',
  };
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('無法讀取這張圖片，請換一張 JPG / PNG / WebP 照片試試。'));
    };
    img.src = objectUrl;
  });
}

function canvasToDataUrl(canvas: HTMLCanvasElement, quality: number): string {
  const webp = canvas.toDataURL('image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Compresses a user-selected image file into a compact WebP/JPEG Data URL strictly <= 95 KB
 * so every shopping document stays tiny and safe within Firestore free-tier storage.
 */
export async function compressShoppingImage(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('請選擇圖片檔案（JPG、PNG、WebP 或手機照片）。');
  }
  if (file.size > MAX_INPUT_FILE_BYTES) {
    throw new Error('原始圖片檔案過大（超過 25 MB），請選擇一般手機照片。');
  }

  const img = await loadImageElement(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  if (!srcW || !srcH) {
    throw new Error('圖片尺寸無效，請重新選擇照片。');
  }

  const maxEdges = [560, 440, 340];
  const qualities = [0.74, 0.6, 0.48, 0.36];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('此瀏覽器不支援圖片壓縮，請更新瀏覽器後再試。');
  }

  let bestResult: CompressedImageResult | null = null;

  for (const maxEdge of maxEdges) {
    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));
    canvas.width = width;
    canvas.height = height;

    // Fill white background so transparent PNGs render cleanly as JPEG/WebP thumbnails
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of qualities) {
      const dataUrl = canvasToDataUrl(canvas, quality);
      const byteSize = estimateDataUrlBytes(dataUrl);
      bestResult = { dataUrl, byteSize, width, height };
      if (byteSize <= SHOPPING_PHOTO_MAX_BYTES) {
        return bestResult;
      }
    }
  }

  throw new Error(
    `圖片壓縮後仍超過單張上限（${formatStorageBytes(SHOPPING_PHOTO_MAX_BYTES)}），請裁切或換一張較單純的商品照。`
  );
}
