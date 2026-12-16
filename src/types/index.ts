export type ActiveTab = 'map' | 'checklist' | 'expenses' | 'notes';

export type PlaceCategory = 'food' | 'sightseeing' | 'shopping' | 'cafe' | 'other';

export interface Place {
  id: string;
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
  votes: string[];
  createdBy: string;
  createdAt: number;
}

export interface ItineraryPlan {
  id: string;
  name: string;
  description?: string;
  daysCount: number;
  createdBy: string;
  createdAt: number;
}

export interface ItineraryItem {
  id: string;
  planId?: string;
  day: number;
  order: number;
  time?: string;
  placeId?: string;
  customTitle?: string;
  transportNote?: string;
  bookingUrl?: string;
  isBooked: boolean;
  updatedBy: string;
  updatedAt: number;
}

export type ChecklistScope = 'shared' | 'personal';

export interface ChecklistItem {
  id: string;
  title: string;
  scope: ChecklistScope;
  ownerUid?: string;
  category: string;
  isDone: boolean;
  completedBy?: string;
  createdAt: number;
}

export type ExpenseCurrency = 'JPY' | 'TWD';
export type SplitType = 'equal' | 'full_other' | 'custom';

export interface ExpenseItem {
  id: string;
  title: string;
  amount: number;
  currency: ExpenseCurrency;
  exchangeRate: number;
  paidByUid: string;
  paidByName: string;
  splitType: SplitType;
  splits: Record<string, number>;
  category: string;
  date: string;
  note?: string;
  createdAt: number;
}

export interface ShoppingItem {
  id: string;
  itemName: string;
  storeName?: string;
  estimatedJpy: number;
  quantity: number;
  forWhom?: string;
  isBought: boolean;
  createdBy: string;
  createdAt: number;
}

export type NoteType = 'flight' | 'hotel' | 'voucher' | 'jp_card' | 'general';

export interface NoteItem {
  id: string;
  type: NoteType;
  title: string;
  content: string;
  jpText?: string;
  linkUrl?: string;
  code?: string;
  presetId?: string;
  updatedBy: string;
  updatedAt: number;
}

export interface MemberLocation {
  lat: number;
  lng: number;
  accuracy?: number;
  statusText?: string;
  isLive: boolean;
  updatedAt: number;
}

export interface TripMember {
  uid: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  isPlaceholder?: boolean;
  location?: MemberLocation;
  updatedAt: number;
}

export const FUKUOKA_CENTER = {
  lat: 33.5902,
  lng: 130.4017,
};

export const PLACE_CATEGORIES: {
  value: PlaceCategory;
  label: string;
  pinColor: string;
  pinIconDark?: boolean;
  badgeBg: string;
  badgeText: string;
}[] = [
  {
    value: 'food',
    label: '美食',
    pinColor: '#A6897C',
    badgeBg: 'bg-[#A6897C]/15',
    badgeText: 'text-[#6D564B]',
  },
  {
    value: 'cafe',
    label: '咖啡',
    pinColor: '#7A6E65',
    badgeBg: 'bg-[#7A6E65]/15',
    badgeText: 'text-[#544B44]',
  },
  {
    value: 'sightseeing',
    label: '景點',
    pinColor: '#87A3B1',
    badgeBg: 'bg-[#87A3B1]/20',
    badgeText: 'text-[#406591]',
  },
  {
    value: 'shopping',
    label: '購物',
    pinColor: '#BABBD7',
    pinIconDark: true,
    badgeBg: 'bg-[#BABBD7]/35',
    badgeText: 'text-[#4C4D70]',
  },
  {
    value: 'other',
    label: '其他',
    pinColor: '#406591',
    badgeBg: 'bg-[#D3E5F3]/75',
    badgeText: 'text-[#406591]',
  },
];

export const CHECKLIST_CATEGORIES = ['證件', '預約', '衣物', '電器', '其他'] as const;

export const EXPENSE_CATEGORIES = ['餐飲', '交通', '住宿', '購物', '門票', '其他'] as const;

export interface PresetJpCard {
  id: string;
  title: string;
  content: string;
  jpText: string;
}

export const DEFAULT_JP_CARDS: PresetJpCard[] = [
  {
    id: 'preset-jp-dining-2',
    title: '2 位用餐',
    content: '不好意思，我們兩位用餐。',
    jpText: 'すみません、2名です。',
  },
  {
    id: 'preset-jp-taxfree',
    title: '詢問免稅',
    content: '請問這裡可以辦理免稅嗎？',
    jpText: '免税（めんぜい）できますか？',
  },
  {
    id: 'preset-jp-card',
    title: '詢問刷卡',
    content: '請問可以使用信用卡嗎？',
    jpText: 'クレジットカードは使えますか？',
  },
  {
    id: 'preset-jp-diet',
    title: '飲食禁忌',
    content: '我對以下食材過敏／不吃，可以幫我去掉嗎？',
    jpText: 'アレルギーがあります。抜きでお願いします。',
  },
  {
    id: 'preset-jp-bill',
    title: '結帳請給我帳單',
    content: '不好意思，麻煩結帳。',
    jpText: 'お会計（かいけい）お願いします。',
  },
  {
    id: 'preset-jp-luggage',
    title: '寄放行李',
    content: '不好意思，可以先寄放行李嗎？',
    jpText: '荷物を預かっていただけますか？',
  },
];

export const STARTER_SHARED_CHECKLIST: { title: string; category: string }[] = [
  { title: '填寫 Visit Japan Web（入境審查與海關申報）', category: '證件' },
  { title: '確認去回程機票與電子登機證', category: '預約' },
  { title: '確認福岡飯店訂房編號與入住時間', category: '預約' },
  { title: '購買日本 eSIM / 確認漫遊方案', category: '電器' },
  { title: '預約熱門餐廳或特色列車（如由布院之森）', category: '預約' },
  { title: '兌換日幣現金＆綁定西瓜卡 / ICOCA', category: '其他' },
];

export const STARTER_PERSONAL_CHECKLIST: { title: string; category: string }[] = [
  { title: '護照（確認效期大於 6 個月）', category: '證件' },
  { title: '海外回饋信用卡（2 張以上備用）', category: '證件' },
  { title: '行動電源與充電線（隨身登機）', category: '電器' },
  { title: '折疊傘與好走的步行鞋', category: '衣物' },
  { title: '常備藥品與個人保養品', category: '其他' },
];

export function getCategoryMeta(category: PlaceCategory) {
  return PLACE_CATEGORIES.find((c) => c.value === category) ?? PLACE_CATEGORIES[4];
}

export function buildGoogleMapsSearchUrl(name: string, lat: number, lng: number): string {
  const query = name.trim()
    ? `${name.trim()} ${lat.toFixed(6)},${lng.toFixed(6)}`
    : `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

export function isFukuokaCoord(lat: number, lng: number): boolean {
  return lat >= 33.1 && lat <= 34.0 && lng >= 129.9 && lng <= 131.2;
}

export function isKyushuCoord(lat: number, lng: number): boolean {
  return lat >= 31.0 && lat <= 34.2 && lng >= 129.4 && lng <= 132.1;
}
