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

export interface ChecklistLink {
  label: string;
  url: string;
}

export interface ChecklistItem {
  id: string;
  title: string;
  scope: ChecklistScope;
  ownerUid?: string;
  category: string;
  dueHint?: string;
  effortHint?: string;
  links?: ChecklistLink[];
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
  imageDataUrl?: string;
  imageSizeBytes?: number;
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

export const CHECKLIST_CATEGORIES = [
  '證件',
  '預約',
  '金融',
  '網路',
  '衣物',
  '電器',
  '其他',
] as const;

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

export interface StarterChecklistEntry {
  title: string;
  category: string;
  dueHint: string;
  effortHint: string;
  links?: ChecklistLink[];
}

export const STARTER_SHARED_CHECKLIST: StarterChecklistEntry[] = [
  {
    title: '檢查兩人護照效期是否大於 6 個月（不足請立即辦理換發）',
    category: '證件',
    dueHint: '現在立刻',
    effortHint: '檢查 1 分鐘；換發需 10–14 工作天',
    links: [
      { label: '外交部領務局', url: 'https://www.boca.gov.tw/' },
      { label: '護照預約填表', url: 'https://ppass.boca.gov.tw/' },
      { label: '線上申換護照', url: 'https://epass.boca.gov.tw/' },
    ],
  },
  {
    title: '核對去回程機票姓名拼音、日期、起降航廈與行李限重',
    category: '預約',
    dueHint: '出發前 4–6 週',
    effortHint: '約 10 分鐘',
    links: [
      { label: '桃園機場官網', url: 'https://www.taoyuan-airport.com/' },
      { label: '福岡機場官網', url: 'https://www.fukuoka-airport.jp/' },
    ],
  },
  {
    title: '預約熱門餐廳（活烏賊料亭、牛腸鍋、燒鳥／居酒屋、特色咖啡等）',
    category: '預約',
    dueHint: '出發前 3–4 週',
    effortHint: '約 1 小時',
    links: [
      { label: 'Tabelog 福岡', url: 'https://tabelog.com/tw/fukuoka/' },
      { label: 'TableCheck 訂位', url: 'https://www.tablecheck.com/zh-TW/japan' },
      { label: 'HotPepper 福岡', url: 'https://www.hotpepper.jp/SA91/' },
    ],
  },
  {
    title: '確認是否加購回程託運行李額度（伴手禮如羊羹較重）',
    category: '預約',
    dueHint: '出發前 2–3 週',
    effortHint: '約 10 分鐘',
    links: [
      { label: '桃機行李／危禁品規定', url: 'https://www.taoyuan-airport.com/luggage_carry' },
      { label: '民航局搭機規定', url: 'https://www.caa.gov.tw/' },
    ],
  },
  {
    title: '投保海外旅平險＋旅遊不便險（班機延誤、行李遺失、海外突發疾病）',
    category: '金融',
    dueHint: '出發前 1–2 週',
    effortHint: '線上約 15 分鐘（最晚起飛前 1 天）',
    links: [
      {
        label: '富邦產險旅平險',
        url: 'https://www.fubon.com/insurance/b2c/content/prod_travel/index1.html',
      },
      { label: '國泰產險官網', url: 'https://www.cathay-ins.com.tw/' },
    ],
  },
  {
    title: '購買日本上網 eSIM / 實體 SIM 卡或申請原門號漫遊',
    category: '網路',
    dueHint: '出發前 1–2 週',
    effortHint: '約 15 分鐘（實體卡需 3–5 天寄送）',
    links: [
      { label: 'DJB 日本 eSIM', url: 'https://esim.djbcard.com/' },
      { label: '中華電信國際漫遊', url: 'https://www.cht.com.tw/home/campaign/roamingplan/index' },
    ],
  },
  {
    title: '兌換日幣現金（傳統市場、屋台、部分老店只收現金）',
    category: '金融',
    dueHint: '出發前 1 週',
    effortHint: '臨櫃／外幣 ATM 約 30 分鐘',
    links: [
      { label: '台銀牌告匯率', url: 'https://rate.bot.com.tw/xrt?Lang=zh-TW' },
      { label: '台銀線上結匯', url: 'https://fctc.bot.com.tw/' },
    ],
  },
  {
    title: '預約去程＆回程機場交通（清晨班機需特別確認機場接送或首班車）',
    category: '預約',
    dueHint: '出發前 1 週',
    effortHint: '約 15 分鐘',
    links: [
      { label: '桃園機場捷運', url: 'https://www.tymetro.com.tw/' },
      { label: '福岡機場交通指南', url: 'https://www.fukuoka-airport.jp/access/' },
    ],
  },
  {
    title: '確認飯店入住／退房時間、是否可免費寄放行李與訂房編號',
    category: '預約',
    dueHint: '出發前 1 週',
    effortHint: '約 10 分鐘',
    links: [{ label: '福岡市地鐵中文官網', url: 'https://subway.city.fukuoka.lg.jp/cha_trad/' }],
  },
  {
    title: '預購景點票券或交通券（如太宰府／特色列車／團隊景點）',
    category: '預約',
    dueHint: '出發前 1–2 週',
    effortHint: '約 20 分鐘',
    links: [
      { label: '西鐵太宰府套票', url: 'https://www.ensen24.jp/kippu/tc/' },
      { label: '福岡地鐵官網', url: 'https://subway.city.fukuoka.lg.jp/cha_trad/' },
    ],
  },
  {
    title: '準備共同公用物品：折疊行李袋、電子行李秤、轉接／多孔快充頭',
    category: '其他',
    dueHint: '出發前 1 週',
    effortHint: '網購需 2–4 天',
  },
  {
    title: '採買裝備：電子行李秤（控管託運與廉航手提 7kg 限重）',
    category: '電器',
    dueHint: '出發前 2 週',
    effortHint: '網購預留 2–4 天',
  },
  {
    title: '採買裝備：折疊行李袋（裝冬衣與伴手禮擴充行李空間）',
    category: '其他',
    dueHint: '出發前 2 週',
    effortHint: '網購預留 2–4 天',
  },
  {
    title: '採買裝備：多孔快充頭 65W+（日本雙扁插 100V 通常免轉接）',
    category: '電器',
    dueHint: '出發前 2 週',
    effortHint: '網購預留 2–4 天',
  },
  {
    title: '採買裝備：1 公升透明夾鏈袋（手提 100ml 以下液體／乳液用）',
    category: '其他',
    dueHint: '出發前 2 週',
    effortHint: '網購或賣場約 10 分鐘',
  },
  {
    title: '採買裝備：防撞酒瓶氣泡袋＋密封袋（託運清酒／燒酎防破防漏）',
    category: '其他',
    dueHint: '出發前 2 週',
    effortHint: '網購預留 2–4 天',
  },
  {
    title: '確認日本免稅「先付後退」新制（託運前先刷機場海關機台，消耗品境內勿拆封）',
    category: '金融',
    dueHint: '出發前 1 週',
    effortHint: '閱讀 5 分鐘；回程建議提早 3 小時到機場',
    links: [
      { label: '日本觀光廳免稅官網', url: 'https://www.mlit.go.jp/kankocho/tax-free/index.html' },
    ],
  },
  {
    title: '確認台灣入境免稅酒類上限（每人 1.5 公升免稅，超量走紅線檯申報；酒類與羊羹一律託運）',
    category: '證件',
    dueHint: '出發前 1 週',
    effortHint: '閱讀 3 分鐘',
    links: [
      { label: '入境行李稅放辦法', url: 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=G0350035' },
    ],
  },
  {
    title: '準備常備藥包（感冒藥、腸胃藥、止痛藥、OK 繃、暈車藥）',
    category: '其他',
    dueHint: '出發前 1 週',
    effortHint: '採買約 30 分鐘',
    links: [{ label: '日本海關入境規定', url: 'https://www.customs.go.jp/' }],
  },
  {
    title: '填寫 Visit Japan Web（入境審查＋海關申報）並截圖 QR Code',
    category: '證件',
    dueHint: '出發前 3–7 天',
    effortHint: '約 15–20 分鐘（每人皆須填寫）',
    links: [{ label: 'Visit Japan Web 官網', url: 'https://www.vjw.digital.go.jp/' }],
  },
  {
    title: '下載離線 Google Maps 福岡地圖與常用 App（Google 翻譯、乘換案內、GO 計程車）',
    category: '網路',
    dueHint: '出發前 2–3 天',
    effortHint: '約 10 分鐘',
    links: [
      {
        label: 'Google 離線地圖教學',
        url: 'https://support.google.com/maps/answer/6291838?hl=zh-Hant',
      },
      { label: 'Yahoo! 乘換案內', url: 'https://transit.yahoo.co.jp/' },
    ],
  },
  {
    title: '辦理去程航空公司線上報到＆儲存電子登機證／行程單離線檔',
    category: '預約',
    dueHint: '出發前 24–48 小時',
    effortHint: '約 10 分鐘',
    links: [{ label: '桃機出境航班查詢', url: 'https://www.taoyuan-airport.com/flight_depart' }],
  },
  {
    title: '辦理回程航空公司線上報到＆備份電子登機證（留意手提 7kg 秤重與退稅先查驗再託運）',
    category: '預約',
    dueHint: '回程前 1 天',
    effortHint: '約 10 分鐘',
    links: [{ label: '福岡機場官網', url: 'https://www.fukuoka-airport.jp/' }],
  },
  {
    title: '再次確認當地 5 天天氣預報與熱門餐廳當天是否營業／訂位無誤',
    category: '其他',
    dueHint: '出發前 1–2 天',
    effortHint: '約 10 分鐘',
    links: [
      { label: 'tenki.jp 福岡市天氣', url: 'https://tenki.jp/forecast/9/43/8210/40130/' },
      { label: '日本氣象廳預報', url: 'https://www.jma.go.jp/bosai/forecast/' },
    ],
  },
  {
    title: '出門前檢查：關瓦斯、拔除不必要插頭、倒垃圾、鎖門窗',
    category: '其他',
    dueHint: '出發當天',
    effortHint: '約 5 分鐘',
  },
];

export const STARTER_PERSONAL_CHECKLIST: StarterChecklistEntry[] = [
  {
    title: '護照正本（出門前務必雙重確認！）',
    category: '證件',
    dueHint: '前一天／當天',
    effortHint: '1 分鐘',
  },
  {
    title: '手機內存護照影本照片、機票／飯店憑證、旅平險保單與 VJW QR Code',
    category: '證件',
    dueHint: '出發前 2–3 天',
    effortHint: '約 10 分鐘',
    links: [{ label: 'Visit Japan Web', url: 'https://www.vjw.digital.go.jp/' }],
  },
  {
    title: '海外高回饋信用卡（2 張以上分開放，確認已開通海外刷卡＆簡訊／App 驗證）',
    category: '金融',
    dueHint: '出發前 1 週',
    effortHint: '約 10 分鐘',
  },
  {
    title: '日幣現金＋少量台幣（回台交通用）＋零錢小包（日本硬幣多）',
    category: '金融',
    dueHint: '出發前 2–3 天',
    effortHint: '約 5 分鐘',
    links: [{ label: '台銀即時匯率', url: 'https://rate.bot.com.tw/xrt?Lang=zh-TW' }],
  },
  {
    title: '綁定並加值手機交通卡（iPhone Suica / ICOCA）或攜帶實體卡',
    category: '金融',
    dueHint: '出發前 3–7 天',
    effortHint: '約 10 分鐘',
    links: [
      { label: 'Apple 交通卡教學', url: 'https://support.apple.com/zh-tw/108381' },
      { label: '福岡地鐵官網', url: 'https://subway.city.fukuoka.lg.jp/cha_trad/' },
    ],
  },
  {
    title: '確認信用卡海外回饋權益切換＆福岡地鐵感應乘車規則（同卡同載具單日封頂 ¥640，實體卡與手機勿混用）',
    category: '金融',
    dueHint: '出發前 3–7 天',
    effortHint: '約 5 分鐘',
    links: [{ label: '福岡地鐵中文官網', url: 'https://subway.city.fukuoka.lg.jp/cha_trad/' }],
  },
  {
    title: '檢查 eSIM 安裝教學並先掃描 QR Code（抵日後再開啟數據漫遊）',
    category: '網路',
    dueHint: '出發前 1 天',
    effortHint: '約 5 分鐘',
    links: [{ label: 'DJB eSIM 參考', url: 'https://esim.djbcard.com/' }],
  },
  {
    title: '行動電源（限隨身登機，不可託運！機上禁止使用並確認標示 Wh）',
    category: '電器',
    dueHint: '出發前 1 天',
    effortHint: '充飽電約 3 小時',
    links: [
      { label: '桃機行動電源規定', url: 'https://www.taoyuan-airport.com/luggage_carry' },
      { label: '民航局安全規定', url: 'https://www.caa.gov.tw/' },
    ],
  },
  {
    title: '手機充電線、快充頭（日本為雙扁插頭 100V，台灣雙孔通常免轉接）',
    category: '電器',
    dueHint: '出發前 1–2 天',
    effortHint: '5 分鐘',
  },
  {
    title: '耳機（機上／搭車用）＋相機＆記憶卡＆備用電池（鋰電池限隨身）',
    category: '電器',
    dueHint: '出發前 1–2 天',
    effortHint: '5 分鐘',
  },
  {
    title: '換洗衣物＆貼身衣物（冬季採洋蔥式穿搭：發熱衣＋針織／大學 T）',
    category: '衣物',
    dueHint: '出發前 2–3 天',
    effortHint: '約 30–60 分鐘',
  },
  {
    title: '防風保暖外套（福岡冬季海風冷、室內暖氣強，好穿脫最重要）',
    category: '衣物',
    dueHint: '出發前 2–3 天',
    effortHint: '5 分鐘',
    links: [{ label: 'tenki.jp 福岡穿衣參考', url: 'https://tenki.jp/forecast/9/43/8210/40130/' }],
  },
  {
    title: '圍巾、手套、毛帽、厚襪子（可備幾包暖暖包）',
    category: '衣物',
    dueHint: '出發前 2–3 天',
    effortHint: '5 分鐘',
  },
  {
    title: '好走防滑的步行鞋（日均走 1–1.5 萬步，避免穿全新未磨合鞋）',
    category: '衣物',
    dueHint: '出發前 1 天',
    effortHint: '1 分鐘',
  },
  {
    title: '個人保濕保養品、護唇膏、護手霜（日本冬天非常乾燥）',
    category: '其他',
    dueHint: '出發前 2–3 天',
    effortHint: '10 分鐘',
  },
  {
    title: '個人處方藥、眼鏡／隱形眼鏡＆保養液（液體隨身限 100ml 以下）',
    category: '其他',
    dueHint: '出發前 2–3 天',
    effortHint: '10 分鐘',
    links: [
      { label: '日本海關規定', url: 'https://www.customs.go.jp/' },
      { label: '手提液體規定', url: 'https://www.taoyuan-airport.com/luggage_carry' },
    ],
  },
  {
    title: '折疊傘、輕便環保購物袋（日本購物袋需付費）',
    category: '其他',
    dueHint: '出發前 1–2 天',
    effortHint: '5 分鐘',
  },
  {
    title: '隨身小包（裝護照方便免稅、手機、信用卡、日幣、面紙）',
    category: '其他',
    dueHint: '出發前 1 天',
    effortHint: '5 分鐘',
  },
  {
    title: '行李打包秤重確認（預留 4–6kg 空間給羊羹／藥妝伴手禮）',
    category: '其他',
    dueHint: '出發前 1 天',
    effortHint: '15 分鐘',
  },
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

/**
 * Normalize user-entered external URLs:
 * - Empty string -> { url: undefined }
 * - Missing scheme (e.g. "tabelog.com/...") -> auto-prepends "https://"
 * - Rejects non-http(s) schemes (e.g. "htps://", "javascript:", "line://") or malformed domains
 */
export function normalizeExternalUrl(raw?: string): { url?: string; error?: string } {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return { url: undefined };
  if (/\s/.test(trimmed)) {
    return { error: '網址不可包含空白字元' };
  }

  let candidate = trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    if (!/^https?:\/\//i.test(trimmed)) {
      return { error: '網址請以 https:// 或 http:// 開頭' };
    }
  } else {
    candidate = `https://${trimmed}`;
  }

  try {
    const parsed = new URL(candidate);
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      !parsed.hostname ||
      !parsed.hostname.includes('.')
    ) {
      return { error: '請輸入有效的網址（例：https://example.com）' };
    }
    return { url: candidate };
  } catch {
    return { error: '請輸入有效的網址（例：https://example.com）' };
  }
}

export function isFukuokaCoord(lat: number, lng: number): boolean {
  return lat >= 33.1 && lat <= 34.0 && lng >= 129.9 && lng <= 131.2;
}

export function isKyushuCoord(lat: number, lng: number): boolean {
  return lat >= 31.0 && lat <= 34.2 && lng >= 129.4 && lng <= 132.1;
}
