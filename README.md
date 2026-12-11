# 福岡行 · Fukuoka Trip 共編旅遊 PWA

專為**雙人（或小團體）福岡自由行**打造的 Mobile-First 跨裝置即時共編旅遊網頁應用程式（PWA）。採用日式簡約、低飽和度莫蘭迪海系 **「海邊拾貝（Beachcombing）」** 視覺風格，結合 Firebase 即時同步與離線持久快取，讓旅伴在手機與電腦上都能順暢規劃行程、查詢地圖、分帳記帳與離線查閱重要資訊。

- **API 管控清單**：請見 [API_INVENTORY.md](./API_INVENTORY.md)

---

## 目錄

- [功能總覽與使用方式](#功能總覽與使用方式)
- [後台與權限設定路徑速查](#後台與權限設定路徑速查)
- [視覺設計：海邊拾貝色票](#視覺設計海邊拾貝色票)
- [技術架構與專案結構](#技術架構與專案結構)
- [Firestore 資料結構](#firestore-資料結構)
- [本機開發與部署指南](#本機開發與部署指南)
- [常見問題與排查](#常見問題與排查)

---

## 功能總覽與使用方式

### 1. 全域功能與 PWA 離線使用
- **Google 白名單登入**：登入前先行驗證 Firestore 白名單權限；未授權帳號會顯示「無權限存取此行程」。
- **統一「設定與管理」抽屜（各分頁頂部 `⚙ 設定`／個人頭像按鈕）**：
  - 集中管理 **個人顯示暱稱、旅伴名單（新增／改名／合併預先旅伴帳目）、匯率鎖定偏好、購物免稅基準（含稅 ¥5,500／未稅 ¥5,000）、後台管理快捷連結與帳號登出**。
- **加入手機主畫面（PWA）**：
  - **iOS Safari**：點底部「分享」→「加入主畫面」。
  - **Android Chrome**：點瀏覽器選單 →「安裝應用程式」。
  - 內建 Service Worker 靜態資源／字型快取、Firestore `persistentLocalCache` 與離線狀態提示橫幅，搭地鐵或無網路時仍可瀏覽已載入的行程、記事與匯率快取，恢復連線自動同步。
- **懸浮日幣匯率換算器（右上角 `¥` 按鈕）**：
  - 自動抓取即時匯率（JPY ⇄ TWD）並快取於 `localStorage`。
  - 支援 **「手動鎖定自訂匯率」**（例如填入實際換匯成本 `0.212`），鎖定後會同步自動帶入「分帳記帳」表單。
  - 內建快捷金額（`¥1,000`、`¥5,000`、`¥10,000`）與 **「免稅計算開關（扣除 10% 消費稅 ÷ 1.1）」**。

### 2. 分頁一：地圖行程（Map & Itinerary）
- **全螢幕福岡互動地圖**：預設中心為博多／天神（`33.5902, 130.4017`），切換分頁時地圖保持常駐不重複重新載入；右下角附 **「我在這／旅伴位置」**、「回到福岡中心」與「定位目前位置」快捷按鈕。
- **旅伴即時定位與打卡標註**：
  - 支援 **即時位置分享**（開啟後自動以 `15 秒／移動 15 公尺` 節流同步至地圖，呈現海藍脈衝光暈）與 **單次打卡「我在這裡」**（最省電，可附帶狀態文字如「集合等你」「排隊中」）。
  - 旅伴頭像直接顯示於地圖上，點擊頭像可查看狀態、更新時間、與自己的直線距離，並一鍵 **開啟 Google Maps 導航去找對方**；隨時可關閉或一鍵清除自己的位置標記（僅白名單旅伴可見）。
- **直接點擊地圖原生店家／景點圖示（POI）**：像使用 Google Maps 一樣，直接點選地圖上的餐廳、車站、超商或景點，即可查看星等評價、營業狀態、一週營業時間、電話與官網，並一鍵加入口袋名單或開啟 Google Maps 導航。
- **Places 搜尋與預覽**：輸入日本店名或景點，選取後於地圖預覽上述完整資訊並支援 **一鍵加入口袋名單**。
- **福岡即時天氣條**：顯示今日氣溫區間與降雨機率，點擊展開未來 5 日浮層預報。
- **篩選與天數切換**：
  - 切換「全部口袋名單」或 `Day 1 / Day 2 / Day 3...`（可點擊 `+ 天數` 動態擴充，切換天數時地圖自動縮放至當日所有行程範圍）。
  - 口袋名單模式支援依區域（全區域／僅福岡／九州）、分類（美食、咖啡、景點、購物、其他）以及 **「雨天備案」** 篩選。
- **批次匯入地點**：
  - 展開底部抽屜後點擊搜尋列旁的 **`匯入收藏`**，支援上傳 Google Takeout 匯出的 `.csv` 檔案或直接貼上店名清單（一行一筆），自動透過 Google Maps 補齊座標並略過重複地點。
- **路線與圖釘互動**：
  - `Day N` 模式以 `#406591` 編號圖釘（`1 → 2 → 3`）搭配虛線連線呈現當日動線。
  - 點擊地圖空白處會先放置暫存圖釘與確認條（防止縮放誤觸），確認後即可新增私房景點。
  - 點擊任一圖釘顯示詳情卡，支援「想去」投票、排入指定天數行程、編輯／刪除（若地點已排入行程會自動保留名稱轉為純文字行程，不產生孤兒項目）與 **開啟 Google Maps 導航**。
- **底部清單抽屜**：單段展開／收合設計（點擊標題列或上下滑動），在 `Day N` 模式以時間軸虛線呈現行程表，支援上下調整順序、設定時間、交通備註、關鍵字搜尋地點與切換「已預約」徽章。

### 3. 分頁二：行前準備（Checklist）
- **視覺化進度條**：即時計算目前清單的完成比例（`已完成 / 總數`）。
- **雙子分頁**：
  - **共同待辦（`shared`）**：旅伴即時同步，打勾後自動記錄並顯示完成者名稱。
  - **個人清單（`personal`）**：依登入者 UID 隔離，僅自己可見。
- 支援分類標籤（證件、預約、衣物、電器、其他）、**行內直接編輯文字**、**刪除後即時復原 Toast** 與 **一鍵匯入福岡行前常用清單**。

### 4. 分頁三：分帳記帳（Expenses）
- **總花費與自動結算卡**：顯示旅程總花費（JPY 與折合 TWD），並依每筆消費的付款人、匯率與分攤比例，自動算出 **「誰應該給誰多少台幣／日幣」**。
- **旅伴名單管理**：透過統一「設定」管理旅伴暱稱與佔位旅伴，支援 **「一鍵將預先旅伴帳目合併至真實登入帳號」**。
- **彈性記帳表單**：支援 JPY／TWD 切換（自動帶入匯率抽屜的啟用匯率，允許單筆微調），以及 **平分**、**對方全額負擔**、**自訂金額** 三種分攤方式；消費明細依日期分組並顯示每人分攤金額。

### 5. 分頁四：旅途記事（Notes & Info）
分為三個子分頁：
1. **重要資訊**：
   - **航班資訊卡**與 **飯店住宿卡**（淺藍置頂卡片，飯店卡附帶 **「放大給司機看」** 按鈕，日文地址採用道地日文字形渲染）。
   - **預約憑證與快捷連結**：支援一鍵複製訂位編號／取票碼或開啟外部連結。
   - **實用日文大字卡**：內建 6 組常用語（2 位用餐、詢問免稅、詢問刷卡、飲食禁忌、結帳、寄放行李），皆支援**點擊編輯客製化**與自由新增；點擊任一卡片即以 `#424041` 深色滿版大字顯示，方便直接出示給司機或店員。
2. **購物免稅**：
   - 記錄品項、店家、預估日幣單價、數量與自用／代購對象，勾選已購買。
   - 內建 **日本免稅門檻進度條**，支援切換 **「含稅標價（門檻 ¥5,500）」**（預設，對應日本門市含稅標價）與 **「未稅標價（門檻 ¥5,000）」**，可依「全部未購買」、「勾選試算」或「指定店家」即時試算差額與預估退稅金額。
3. **自由記事**：旅伴即時共編的卡片式備忘錄。

---

## 後台與權限設定路徑速查

> **提示**：登入 App 後，在 **「設定 → 後台管理快捷路徑」** 即可直接一鍵點擊前往自己專案的各個後台頁面；以下為手動導覽路徑參考（`<PROJECT_ID>` 請代換為您的 Firebase / GCP 專案 ID）：

### 1. Firebase Console

| 設定項目 | 手動選單路徑（中文 / 英文） | 用途說明 |
| :--- | :--- | :--- |
| **旅伴 Email 白名單（Firestore 規則）** | [Firebase Console](https://console.firebase.google.com/) → 選取專案 → 左側 **建構（Build）** → **Firestore Database** → 上方 **規則（Rules）** | 修改 `isAllowedUser()` 內的 Email 陣列以新增或移除旅伴權限，改完按右上角 **發佈（Publish）**（約 10–30 秒生效；本機範本見 `firestore.rules`） |
| **Google 登入授權網域** | 左側 **建構（Build）** → **Authentication** → 上方 **Settings（設定）** → **授權網域（Authorized domains）** | 加入部署網域（`<GITHUB_USER>.github.io`、`<PROJECT_ID>.firebaseapp.com`、`<PROJECT_ID>.web.app`、`localhost`） |
| **登入方式（Google 開關）** | 左側 **Authentication** → **Sign-in method（登入方式）** → **Google** | 啟用 Google 登入供應商 |
| **檢視／手動編輯資料庫** | 左側 **Firestore Database** → 上方 **資料（Data）** | 直接瀏覽或管理 7 個 Collection（`places`、`itinerary`、`checklists`、`expenses`、`shopping`、`notes`、`members`） |
| **查詢 Firebase Web 設定值** | 左上角齒輪 **專案設定（Project settings）** → **一般（General）** → 下方「您的應用程式」 | 查詢 `VITE_FIREBASE_*` 各欄位設定值 |

### 2. Google Cloud Console

| 設定項目 | 手動選單路徑（中文 / 英文） | 用途說明 |
| :--- | :--- | :--- |
| **API 金鑰與網站限制（最重要）** | [Google Cloud 控制台](https://console.cloud.google.com/) → 左上角 **☰ 導覽選單** → **API 和服務（APIs & Services）** → **憑證（Credentials）** → **API 金鑰** | 管理 Firebase 與 Google Maps 兩把金鑰的「網站限制（HTTP 參照網址）」與「API 限制」 |
| **API 每日呼叫用量監控** | **☰ 導覽選單** → **API 和服務** → **資訊主頁（Dashboard）** | 檢視 Maps JS API、Places API、Identity Toolkit 等每日請求量與錯誤率 |
| **Google Maps 自訂地圖樣式（選填）** | **☰ 導覽選單** → **Google 地圖平台** → **地圖管理（Map Management）** | 若建立低飽和海霧地圖樣式，將取得的 Map ID 填入 `VITE_GOOGLE_MAPS_MAP_ID` |
| **帳單與預算警報** | **☰ 導覽選單** → **帳單（Billing）** → **預算與快訊（Budgets & alerts）** | 設定每月預算警報門檻，防止意外產生超額費用 |

> **兩把 Google Cloud API 金鑰的「網站限制」對照**：
> - **Firebase Web API Key**（名稱通常為 `Browser key (auto created by Firebase)`）：
>   - `https://<GITHUB_USER>.github.io/*`
>   - `https://<PROJECT_ID>.firebaseapp.com/*`（**必加**，否則 Google 登入彈窗會報 `The requested action is invalid.`）
>   - `https://<PROJECT_ID>.web.app/*`
>   - `http://localhost:5173/*`
> - **Google Maps API Key**：
>   - 網站限制：`https://<GITHUB_USER>.github.io/*`、`http://localhost:5173/*`
>   - API 限制：建議僅勾選 `Maps JavaScript API` 與 `Places API`

### 3. GitHub Repository

| 設定項目 | 手動選單路徑 | 用途說明 |
| :--- | :--- | :--- |
| **環境變數金鑰（Secrets）** | Repo 上方 **Settings** → 左側 **Secrets and variables** → **Actions** → **Repository secrets** | 存放 8 組 `VITE_*` 真實金鑰供自動建置注入（輪換金鑰後須同步更新此處） |
| **GitHub Pages 發佈來源** | Repo 上方 **Settings** → 左側 **Pages** → **Build and deployment** | 將 Source 設為 **GitHub Actions** |
| **自動部署紀錄與手動觸發** | Repo 上方 **Actions** → **Deploy Fukuoka Trip PWA to GitHub Pages** | 查看建置／部署狀態，或按右上角 **Run workflow** 手動重跑部署 |

### 4. 本機專案設定檔位置一覽

| 檔案路徑 | 用途 | 是否上傳 GitHub |
| :--- | :--- | :--- |
| `.env` | 本機開發用真實 API 金鑰（已由 `.gitignore` 忽略） | 否（嚴禁提交） |
| `.env.example` | 環境變數欄位範本 | 是 |
| `firestore.rules` | Firestore Email 白名單規則範本（修改後須至 Firebase Console 貼上並按「發佈」） | 是 |
| `API_INVENTORY.md` | 全專案 8 項外部 API、呼叫點、配額與安全管控清單 | 是 |
| `tailwind.config.js` | 海邊拾貝色票、WCAG AA 高對比字色與進場動畫定義 | 是 |
| `vite.config.ts` | 本機固定埠 `5173`、GitHub Pages `base` 路徑與 PWA Workbox 快取設定 | 是 |
| `.github/workflows/deploy.yml` | GitHub Actions 監聽 `main` 分支自動建置與部署流程 | 是 |

---

## 視覺設計：海邊拾貝色票

| 色票名稱 | Tailwind Token | 色碼 | 主要用途 |
| :--- | :--- | :--- | :--- |
| 漁網深藍 | `net-blue` | `#406591` | 主按鈕、導覽列選中態、每日編號圖釘與虛線路線、懸浮 `¥` 按鈕 |
| 礁石暗黑 | `rock-dark` | `#424041` | 主要文字色、全螢幕「日文大字卡」背景 |
| 泡沫白沫 | `sea-foam` | `#D3E5F3` | 選中膠囊標籤、航班／飯店置頂卡底色、進度條底槽 |
| 海水淺藍 | `sea-blue` | `#87A3B1` | 進度條填充色、地圖「景點」圖釘 |
| 沙灘拾貝 | `sand-shell` | `#9B9289` | 裝飾與輔助底色（美食圖釘 `#A6897C`、咖啡圖釘 `#7A6E65`） |
| 貝殼內紫 | `shell-purple` | `#BABBD7` | 地圖「購物」圖釘、「雨天備案」徽章、「想去」投票底色 |
| 陶土紅 | `terracotta` | `#C27D78` | 警示、刪除按鈕與欠款卡片邊框 |
| 高對比文字深階 | `sand-ink` / `sea-ink` / `terracotta-ink` | `#6E665E` / `#4D6F82` / `#A35550` | 符合 WCAG AA 對比度的輔助小字、折算金額與欠款數字 |

---

## 技術架構與專案結構

- **前端**：React 19 + TypeScript + Vite 8 + Tailwind CSS 3 + `lucide-react`
- **PWA**：`vite-plugin-pwa`（Workbox `generateSW`）
- **後端與同步**：Firebase Authentication + Cloud Firestore（`persistentLocalCache`）
- **地圖與搜尋**：`@vis.gl/react-google-maps` + Google Maps JavaScript API + Places API
- **部署**：GitHub Actions + GitHub Pages

```text
├── .github/workflows/deploy.yml   # main 分支自動建置並部署至 GitHub Pages
├── firestore.rules                # Firestore Email 白名單安全規則範本
├── API_INVENTORY.md               # 全專案外部 API、配額與金鑰管控文件
├── public/                        # PWA 圖示與 favicon
└── src/
    ├── lib/firebase.ts            # Firebase 初始化與離線持久快取設定
    ├── contexts/
    │   ├── AuthContext.tsx        # Google 登入、白名單驗證與旅伴合併管理
    │   ├── CurrencyContext.tsx    # 即時匯率 API、localStorage 快取與自訂鎖定
    │   └── UiContext.tsx          # 全域自訂確認視窗、Toast 通知與離線橫幅
    ├── hooks/
    │   ├── useFirestoreCollection.ts  # 通用 Firestore onSnapshot、deleteField 與 writeBatch
    │   └── useWeather.ts          # Open-Meteo 福岡 5 日天氣預報與快取
    ├── types/index.ts             # 6 大 Collection 型別定義與預設常用資料
    └── components/
        ├── AuthGate.tsx           # 登入頁與白名單拒絕畫面
        ├── BottomNav.tsx          # 底部 4 大主分頁導覽列
        ├── PageHeader.tsx         # 頂部頁首與統一設定入口
        ├── SettingsModal.tsx      # 統一設定抽屜（暱稱、旅伴、匯率、免稅、後台捷徑、登出）
        ├── CurrencyDrawer.tsx     # 懸浮 ¥ 按鈕與雙向匯率／免稅抽屜
        ├── ChecklistTab.tsx       # 分頁二：行前準備
        ├── ExpensesTab.tsx        # 分頁三：分帳記帳與自動結算
        ├── NotesTab.tsx           # 分頁四：旅途記事、大字卡與購物免稅
        └── map/
            ├── MapTab.tsx         # 分頁一：互動地圖、路線與底部抽屜
            ├── PlacesSearchBox.tsx    # Google Places 自動補全搜尋框
            ├── WeatherWidget.tsx  # 福岡即時天氣精簡條與 5 日浮層預報
            ├── PlaceFormModal.tsx # 新增／編輯地點表單
            ├── ItineraryFormModal.tsx # 新增／編輯每日行程表單（含地點搜尋）
            ├── LocationShareModal.tsx # 旅伴即時位置分享、單次打卡與狀態標註
            └── ImportPlacesModal.tsx  # 批次匯入 Google Takeout CSV／店名清單
```

---

## Firestore 資料結構

共使用 6 個核心頂層 Collection（另以 `members` 儲存已登入旅伴的顯示名稱供分帳使用）：

| Collection | 用途 | 關鍵欄位 |
| :--- | :--- | :--- |
| `places` | 口袋名單 | `name`, `category`, `area`, `lat`, `lng`, `googleMapsUrl`, `isRainyBackup`, `votes[]` |
| `itinerary` | 每日行程表 | `day`, `order`, `time`, `placeId` / `customTitle`, `transportNote`, `isBooked` |
| `checklists` | 行前準備 | `title`, `scope` (`shared` / `personal`), `ownerUid`, `category`, `isDone`, `completedBy` |
| `expenses` | 分帳記帳 | `title`, `amount`, `currency`, `exchangeRate`, `paidByUid`, `splitType`, `splits`, `date` |
| `shopping` | 購物免稅 | `itemName`, `storeName`, `estimatedJpy`, `quantity`, `forWhom`, `isBought` |
| `notes` | 旅途記事 | `type` (`flight` / `hotel` / `voucher` / `jp_card` / `general`), `title`, `content`, `jpText`, `code`, `linkUrl`, `presetId` |
| `members` | 旅伴資料與位置 | `uid`, `displayName`, `email`, `photoURL`, `isPlaceholder`, `location` (`lat`, `lng`, `statusText`, `isLive`, `updatedAt`) |

---

## 本機開發與部署指南

### 本機開發
1. 安裝相依套件：
   ```bash
   npm install
   ```
2. 複製環境變數範本並填入真實金鑰（`.env` 已列入 `.gitignore`，切勿提交至 GitHub）：
   ```bash
   cp .env.example .env
   ```
3. 啟動本機開發伺服器（固定使用埠 `5173`，對應 Google Maps API Key 白名單）：
   ```bash
   npm run dev
   ```
4. 執行型別檢查與正式建置：
   ```bash
   npm run build
   ```

### GitHub Pages 自動部署
- 推送至 `main` 分支時，`.github/workflows/deploy.yml` 會自動執行 `npm ci`、`npm run build` 並透過 `actions/deploy-pages` 發佈。
- 所有 `VITE_*` 金鑰須設定於 GitHub Repository Secrets（路徑見上方速查表）。
- Workflow 會自動注入 `VITE_BASE_PATH=/${{ github.event.repository.name }}/`，確保靜態資源與 PWA Manifest 路徑在子目錄下皆正確。

---

## 常見問題與排查

1. **Google 登入彈窗顯示 `The requested action is invalid.`**
   - 請至「Google Cloud Console → API 和服務 → 憑證」，開啟 Firebase Web API Key，確認網站限制已同時加入 `https://<PROJECT_ID>.firebaseapp.com/*` 與 `https://<GITHUB_USER>.github.io/*`。
2. **旅伴登入顯示「無權限存取此行程」**
   - 請至「Firebase Console → Firestore Database → 規則」，將對方的 Gmail 加入 `isAllowedUser()` 陣列並點 **發佈（Publish）**。
3. **Edge / 瀏覽器登入完又跳回登入頁**
   - 通常是瀏覽器「追蹤預防」或廣告攔截擴充功能阻擋跨網域 OAuth 驗證。可點擊網址列左側鎖頭關閉此網站的追蹤預防，或點擊登入頁下方的「改用重新導向方式登入」。
4. **更新後網頁仍看到舊畫面**
   - 因啟用 PWA 快取，電腦版請按 `Ctrl + Shift + R`（macOS `Cmd + Shift + R`）強制重新整理，手機版關閉分頁／App 後重新開啟即可套用新版。
