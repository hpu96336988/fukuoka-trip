# API 與外部服務管控清單（API Inventory）

本文件記錄 **福岡行（Fukuoka Trip）PWA** 所串接的所有外部 API、計費與免費額度基準、金鑰管理位置、程式碼呼叫點與安全管控建議，方便日後定期盤點與控管費用。

> **安全原則**：本文件僅記錄環境變數名稱與設定規範，**嚴禁填入任何真實 API Key、專案 ID 或個人帳號資訊**。真實金鑰僅存放於本機 `.env`（已加入 `.gitignore`）及 GitHub Repository Secrets。

---

## 1. API 總覽表

| 編號 | API / 外部服務 | 所屬平台 | 是否需要金鑰 | 環境變數 | 計費模式 | 離線降級機制 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Firebase Authentication** | Google / Firebase | 是 | `VITE_FIREBASE_API_KEY` 等 | 免費額度（Google 登入基本免費） | 保留本機登入態（IndexedDB） |
| 2 | **Cloud Firestore** | Google / Firebase | 是 | `VITE_FIREBASE_PROJECT_ID` 等 | 免費額度（每日讀 5 萬／寫 2 萬／刪 2 萬） | `persistentLocalCache` 本機持久快取 |
| 3 | **Google Maps JavaScript API** | Google Cloud | 是 | `VITE_GOOGLE_MAPS_API_KEY` | 按載入次數計費（具每月免費額度） | 缺 Key 或載入失敗時顯示友善降級頁 |
| 4 | **Google Places API (Maps JS `places` 函式庫)** | Google Cloud | 是 | `VITE_GOOGLE_MAPS_API_KEY` | 按搜尋／詳情呼叫次數計費（具每月免費額度） | 可改手動點擊地圖或手動輸入地點 |
| 5 | **Open Exchange Rates API** | open.er-api.com | 否 | 免 Key | 免費公開 API | `localStorage` + Workbox 快取（預設值 `0.215`） |
| 6 | **Open-Meteo Forecast API** | open-meteo.com | 否 | 免 Key | 免費公開 API（非商業合理使用） | `localStorage` + Workbox 快取 |
| 7 | **Google Fonts CDN** | Google | 否 | 免 Key | 免費 | Workbox 快取／退回系統預設黑體 |
| 8 | **Google Maps 外部導航連結** | Google Maps Web | 否 | 免 Key | 完全免費（純 URL 跳轉） | N/A |

---

## 2. 各 API 詳細紀錄與呼叫位置

### 2.1 Firebase Authentication（Identity Toolkit / Secure Token）
- **底層端點**：`identitytoolkit.googleapis.com`、`securetoken.googleapis.com`、`<PROJECT_ID>.firebaseapp.com/__/auth/handler`
- **環境變數**：
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_APP_ID`
- **程式碼位置**：
  - `src/lib/firebase.ts`（初始化 `getAuth` 與 `GoogleAuthProvider`）
  - `src/contexts/AuthContext.tsx`（`onAuthStateChanged`、`signInWithPopup`、`signInWithRedirect`、`getRedirectResult`、`signOut`）
- **管控設定**：
  - **Firebase Console → Authentication → Settings → Authorized domains** 須包含：
    - `<GITHUB_USER>.github.io`
    - `<PROJECT_ID>.firebaseapp.com`
    - `<PROJECT_ID>.web.app`
    - `localhost`
  - **Google Cloud Console → 憑證 → Firebase Web API Key → 網站限制** 須包含：
    - `https://<GITHUB_USER>.github.io/*`
    - `https://<PROJECT_ID>.firebaseapp.com/*`
    - `https://<PROJECT_ID>.web.app/*`
    - `http://localhost:5173/*`

### 2.2 Cloud Firestore
- **底層端點**：`firestore.googleapis.com`
- **存取集合（Collections）**：`places`、`itinerary`、`checklists`、`expenses`、`shopping`、`notes`、`members`
- **程式碼位置**：
  - `src/lib/firebase.ts`（`initializeFirestore` 搭配 `persistentLocalCache` + `persistentMultipleTabManager`）
  - `src/hooks/useFirestoreCollection.ts`（即時監聽 `onSnapshot`、`deleteField` 欄位清除、`writeBatch` 批次寫入）
  - `src/contexts/AuthContext.tsx`（`members` 集合同步、白名單先行驗證、預先旅伴帳目合併與旅伴即時位置／打卡同步）
- **安全與用量管控**：
  - 安全規則範本見 `firestore.rules`，以 `request.auth.token.email in [...]` 白名單嚴格限制僅旅伴可讀寫。
  - 即時位置分享內建 `15 秒／移動 15 公尺` 雙重節流寫入（每小時最多約 180 次寫入），且完全使用瀏覽器原生 Geolocation API，**不消耗任何額外 Google Maps / Places API 費用**。
  - 雙人使用量極低，遠低於免費額度（每日 50,000 reads / 20,000 writes / 20,000 deletes）。

### 2.3 Google Maps JavaScript API
- **端點**：`https://maps.googleapis.com/maps/api/js`（透過 `@vis.gl/react-google-maps` 載入）
- **環境變數**：`VITE_GOOGLE_MAPS_API_KEY`（選填 `VITE_GOOGLE_MAPS_MAP_ID`）
- **程式碼位置**：
  - `src/components/map/MapTab.tsx`（`APIProvider`、`Map`、`AdvancedMarker`、`Polyline` 路線連線）
- **省配額設計**：
  - `src/App.tsx` 保持 `MapTab` 常駐掛載，切換其他分頁再切回地圖**不會**重複載入 Google Maps，大幅減少 Dynamic Maps 載入次數。

### 2.4 Google Places API (New)（Maps JS `places` 函式庫）
- **環境變數**：`VITE_GOOGLE_MAPS_API_KEY`（與 Maps JS 共用，需在 GCP 專案啟用 **Places API (New)**）
- **程式碼位置與呼叫方法**：
  - `src/components/map/PlacesSearchBox.tsx` & `src/components/map/MapTab.tsx`：
    - `AutocompleteSuggestion.fetchAutocompleteSuggestions`（含 `300ms` debounce、`AutocompleteSessionToken` 節費、日本地區篩選與選取後防重複觸發）
    - `Place.fetchFields`（使用者從搜尋選取或直接點擊 Google Maps 原生 POI 圖示時觸發，明確限定欄位：`displayName`, `formattedAddress`, `location`, `googleMapsURI`, `types`, `regularOpeningHours`, `rating`, `userRatingCount`, `nationalPhoneNumber`, `websiteURI`）
  - `src/components/map/ImportPlacesModal.tsx`：
    - `Place.searchByText`（僅在使用者手動上傳 CSV 或貼上純文字店名批次匯入時觸發，限定 4 個基礎欄位並間隔 `240ms` 節流）
- **管控建議**：
  - 於 Google Cloud Console 對此金鑰設定 **API 限制**，僅勾選 `Maps JavaScript API` 與 `Places API (New)`。
  - 設定 **網站限制**：`https://<GITHUB_USER>.github.io/*` 與 `http://localhost:5173/*`。

### 2.5 Open Exchange Rates API（免 Key）
- **端點**：`https://open.er-api.com/v6/latest/JPY`
- **程式碼位置**：`src/contexts/CurrencyContext.tsx`、`vite.config.ts`（Workbox `exchange-rate-cache`，3 秒逾時退回快取）
- **請求頻率管控**：
  - 自動讀取 `localStorage` 快取，僅在首次開啟或距離上次更新超過 **2 小時**，或使用者手動點「重新整理」時才發送請求。
  - 離線或 API 異常時自動沿用最後一筆快取匯率（無快取時預設 `0.215`）。

### 2.6 Open-Meteo Forecast API（免 Key）
- **端點**：`https://api.open-meteo.com/v1/forecast?latitude=33.5902&longitude=130.4017&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FTokyo`
- **程式碼位置**：`src/hooks/useWeather.ts`、`vite.config.ts`（Workbox `weather-api-cache`，3 秒逾時退回快取）
- **請求頻率管控**：
  - 僅在初始化掛載時抓取一次未來 5 日預報，並存入 `localStorage` 與 Workbox 快取（6 小時），離線時沿用快取資料。

### 2.7 Google Fonts 與 Google Maps 導航連結（免 Key）
- **Google Fonts**：於 `index.html` 載入 `Noto Sans TC` 與 `Noto Sans JP`（已加入 Workbox 字型快取），免費無配額限制。
- **Google Maps 導航連結**：於 `src/types/index.ts`（`buildGoogleMapsSearchUrl`）組裝 `https://www.google.com/maps/search/?api=1&query=...`，由瀏覽器直接開啟 Google Maps App／網頁，不消耗任何 API 配額。

---

## 3. 環境變數與 GitHub Secrets 清單

所有需要管控的環境變數（對應 `.env.example` 與 GitHub Repository Secrets）：

| 環境變數名稱 | 所屬服務 | 存放位置 |
| :--- | :--- | :--- |
| `VITE_FIREBASE_API_KEY` | Firebase Web App | 本機 `.env` / GitHub Secrets |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Auth | 本機 `.env` / GitHub Secrets |
| `VITE_FIREBASE_PROJECT_ID` | Firebase / Firestore | 本機 `.env` / GitHub Secrets |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase | 本機 `.env` / GitHub Secrets |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase | 本機 `.env` / GitHub Secrets |
| `VITE_FIREBASE_APP_ID` | Firebase | 本機 `.env` / GitHub Secrets |
| `VITE_FIREBASE_MEASUREMENT_ID` | Firebase Analytics | 本機 `.env` / GitHub Secrets |
| `VITE_GOOGLE_MAPS_API_KEY` | Google Maps JS + Places | 本機 `.env` / GitHub Secrets |
| `VITE_GOOGLE_MAPS_MAP_ID`（選填） | Google Maps 自訂海霧地圖樣式 | 本機 `.env` / GitHub Secrets |
| `VITE_BASE_PATH`（選填） | Vite / GitHub Pages 路徑 | GitHub Actions 自動注入 `/<REPO_NAME>/` |

---

## 4. 費用與安全管控檢查清單

登入 App 後可由 **「設定 → 後台管理快捷路徑」** 直接開啟所屬專案主控台進行以下檢查：

- **Google Cloud 憑證管理**
  - [ ] 確認兩把 API Key 皆已開啟 **網站（HTTP 參照網址）限制**（僅允許自己的部署網域與 `localhost:5173`）
  - [ ] 確認 Google Maps API Key 僅開放 **Maps JavaScript API** 與 **Places API (New)**（避免被拿去呼叫高價 Routes / Geocoding / Gemini 等未授權 API）
- **Google Cloud 配額硬上限（最重要：真正擋掉爆表扣款！）**
  - > ⚠️ **注意**：「預算快訊（Budgets & alerts）」只會寄通知信，**不會自動停用 API**；要確保絕不被用爆，必須手動調低 **每日配額上限（Quotas）**。
  - 路徑：**Google Cloud Console → Google 地圖平台 → 配額（Quotas）**（或 **API 和服務 → 已啟用的 API 和服務 → 點選個別 API → 配額與系統限制**）
  - [ ] **Maps JavaScript API**（Map loads per day）：調降至雙人自由行足夠且絕對在免費額度內的上限（例如每日 `100`–`200` 次）
  - [ ] **Places API (New)**（Requests per day / per minute）：依 Autocomplete、Place Details、Text Search 調降每日上限（例如每日 `100`–`200` 次、每分鐘 `10`–`20` 次）
- **Google Cloud 帳單與預算快訊**
  - [ ] 設定每月預算警報（例如 NT$ 100 / US$ 5 的 50%、90%、100% 通知），作為第二層監控
- **Firebase 方案與存取安全**
  - [ ] 確認 Firebase 專案維持在 **Spark 免費方案**（無綁定計費上限自動鎖死，超額只會暫時停擺不會扣款）；若升級 Blaze，務必檢視 Firestore 每日讀寫用量與安全規則白名單 Email 是否僅包含授權旅伴
  - [ ] 確認 `firestore.rules` 白名單規則已「發佈（Publish）」，避免任何人未授權讀寫資料庫
- **Google Cloud API 用量監控與旅後封存**
  - [ ] 旅遊結束後如長期不再使用地圖搜尋，可直接於憑證頁暫時停用 `VITE_GOOGLE_MAPS_API_KEY`（App 具備降級畫面，其餘記事／分帳／清單功能仍可正常使用）
- **GitHub Repository Secrets**
  - [ ] 若輪換任何 API Key，請同步更新本機 `.env` 與 GitHub Secrets 並重新觸發部署
