# HANOI 2027

2027/01/02–01/07 越南北部旅行手冊。使用 React、TypeScript、Vite、Tailwind CSS 與 Lucide，網站可在 GitHub Pages 靜態託管。

## 專案目錄

前端由 GitHub Pages 提供，Firestore 儲存共編旅程，Cloudflare Worker 負責 AI API 與外部搜尋。

```text
joural_page/
├── src/
│   ├── main.tsx          # React 入口
│   ├── app/              # 網站入口、導覽與首頁
│   ├── features/
│   │   ├── trips/        # 旅程列表、每日行程、共編、收藏、匯出
│   │   ├── guide/        # 旅遊背景資料、卡片、詳細資料及來源整理
│   │   ├── ai/           # AI 匯入、AI 安排地點介面
│   │   ├── budget/       # 預算、匯率、備份
│   │   └── hanoi/        # 原版河內行程編輯器
│   ├── services/         # Firebase 與 Worker API 連線
│   ├── shared/           # 共用元件、資料整理與瀏覽器儲存工具
│   ├── styles/           # 全站樣式
│   └── data/             # 河內旅遊資料與本機預覽用 JSON
├── worker/
│   ├── index.mjs         # API 路由、限流與錯誤回應
│   ├── ai/               # GPT-OSS、行程匯入與安排地點的 Prompt／驗證
│   ├── guide/            # Wikipedia、照片、背景資料搜尋與核對
│   ├── auth/             # Firebase 登入憑證驗證
│   └── wrangler.toml     # Cloudflare 部署設定
├── public/               # 可直接讀取的圖片、攝影授權
├── tests/                # 瀏覽器、Worker API、共編流程測試
├── .github/workflows/    # GitHub Pages 自動部署
├── firestore.rules       # Firestore 存取權限
└── firebase.json         # Firebase 部署與模擬器設定
```

### 常見修改的位置

| 想修改的功能 | 檔案 |
| --- | --- |
| AI 安排地點的按鈕、說明、錯誤提示 | [src/features/ai/AiPlaceSchedule.tsx](src/features/ai/AiPlaceSchedule.tsx) |
| AI 安排地點的 Prompt 與地理檢查 | [worker/ai/placeSchedule.mjs](worker/ai/placeSchedule.mjs) |
| GPT 模型與呼叫參數 | [worker/ai/groq.mjs](worker/ai/groq.mjs) |
| AI 匯入旅程的 Prompt | [worker/ai/itineraryImport.mjs](worker/ai/itineraryImport.mjs) |
| 旅程背景卡片、詳細資料彈窗 | [src/features/guide/TripPlaces.tsx](src/features/guide/TripPlaces.tsx) |
| 背景資料的搜尋與照片來源 | [worker/guide/guideSources.mjs](worker/guide/guideSources.mjs) |
| 背景資料整理與批次核對 | [src/features/guide/TripGuideResearch.tsx](src/features/guide/TripGuideResearch.tsx)、[worker/guide/guideResearch.mjs](worker/guide/guideResearch.mjs) |
| 每日行程編輯、封面、時間軸 | [src/features/trips/TripDays.tsx](src/features/trips/TripDays.tsx)、[src/features/trips/tripDays.css](src/features/trips/tripDays.css) |
| 行程類別、自動辨識規則 | [src/shared/stopCategories.ts](src/shared/stopCategories.ts) |
| 旅程保存、分享、刪除 | [src/features/trips/trips.ts](src/features/trips/trips.ts) |
| 網站全域樣式 | [src/styles/styles.css](src/styles/styles.css) |

## 本機開發

使用 Node.js 24。Windows PowerShell 若限制 npm.ps1，將下列 npm 換成 npm.cmd。

```sh
npm ci
npm run dev
```

## 更新旅遊資料

正式的 HANOI 2027 行程和其他旅程都在 Firestore。登入後可從「我的旅程」點選行程旁的「編輯」。HANOI 2027 的原始六天 JSON 在 `src/data/itinerary/`，供本機無 Firebase 環境時預覽。航班、住宿、景點、美食與旅遊指南在 `src/data/trip.ts`。

- HANOI 2027 的新版文件為 `trips/Hanoi2027PublicTrip1`，既有 `#itinerary` 網址會開啟新版。每個旅程的 `/edit` 雜湊路徑會明確進入編輯模式，且仍需資料庫寫入權限。
- 景點新增至 `attractions`，使用唯一 ID、指定分類及提供介紹。門票與開放時間未知時填 `null`。
- 餐廳新增至 `restaurants`，使用 `foodCategories` 中既有分類。可填照片 ID、推薦餐點、價位、地址、地圖搜尋詞和備註。
- 航班修改 `flights`。起飛與抵達分別使用當地時間。住宿更新 `lodging`，待確認欄位用 `null`。
- 圖片存放於 `public/images/<照片 ID>.webp`。更換時一併更新圖片說明及 `public/image-credits.html` 的原作者、來源、授權與修改紀錄。
- 預算、匯率與清單僅儲存於目前瀏覽器。預算可匯出 JSON 備份，匯入時確認後會取代目前的預算。

## 驗證

```sh
npm run lint
npm run build
npx playwright install chromium
npm test
```

Playwright 以 production build 模擬 `/hanoi-2027/` 路徑，測試四種視窗尺寸。截圖寫入 `test-results`。

## GitHub Pages

取得公開發布同意後，建立名為 `hanoi-2027` 的 GitHub repository，設定 origin 並推送 `main`。在 Settings → Pages，選擇 GitHub Actions 為部署來源。GitHub Actions 工作流程可在 Actions 手動執行，也會於推送 `main` 時執行。

預期網址為 `https://<github-username>.github.io/hanoi-2027/`。網站使用相對 base 與錨點連結，可直接重新整理含錨點的網址。請將護照號碼、訂位代碼、金鑰和其他私人資料保留在 repo 之外。

## 啟用 Firebase 共編

「我的旅程」可建立獨立旅程，最多 60 天，每天最多 40 個行程項目。新旅程預設為私人。旅程擁有者可調整分享權限，持共編連結且透過 Google 登入的人可編輯和調整天數。多人同時儲存時，版本檢查會避免覆蓋更新。匯出 PDF 使用瀏覽器的「另存為 PDF」，純文字下載包含整趟旅程。

建立者可在旅程列表刪除自己的旅程，包括移轉的 HANOI 2027。確認後會永久刪除行程，Firestore 會保留不可公開查閱的識別碼封存記錄，防止舊分享連結被重新使用。

開發模式可接本機模擬器。設定 `VITE_FIREBASE_EMULATORS=true` 與專案 ID、API key、App ID，並執行 `npx firebase-tools emulators:start --only auth,firestore --project <projectId>`。本機驗證可使用以 `demo-` 開頭的測試專案 ID，避免寫入正式資料。

1. 在 [Firebase Console](https://console.firebase.google.com/) 用 Google 帳號建立 Spark 專案，註冊 Web App。取得 Firebase Web 設定中的 `projectId`、`apiKey` 與 `appId`。
2. 在 Authentication 啟用 Google 登入，並在 Settings → Authorized domains 加入 `zane82128.github.io`。若需本機登入測試，另加 `localhost`。
3. 建立 Cloud Firestore 的預設資料庫。從 Console 的 Rules 分頁發布 `firestore.rules`。若已設定 Firebase CLI，也可執行 `npx firebase-tools deploy --only firestore:rules --project <projectId>`。
4. 在 GitHub 的 Settings → Secrets and variables → Actions → Variables 加入 `VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_APP_ID`，重新執行 Pages 部署。本機可使用相同變數名稱放進 `.env.local`。Firebase Web 設定可公開，服務帳戶金鑰不可放進前端或 repo。

新版行程儲存在 `trips` 集合。訪客與 Google 使用者的存取以各旅程的分享模式為準。多人同時儲存時，Firestore 交易與版本檢查會防止後續提交覆蓋已儲存的內容。舊 `itinerary` 集合由管理員保留作為移轉備份。

## 啟用 AI 匯入

「我的旅程」可讓 Google 登入者把旅遊筆記送給 Groq 的 GPT-OSS 120B。每次最多 6,000 字元。遇到 AI 限流或整理失敗時，保留原始筆記並提示稍後重試。使用者可先預覽與修改，再匯入為新的私人旅程。

1. 在 Groq Console 的免費專案建立 API Key。
2. 登入 Cloudflare Workers 後，執行 `npx wrangler deploy --config worker/wrangler.toml`。
3. 執行 `npx wrangler secret put GROQ_API_KEY --config worker/wrangler.toml`，在提示時貼入金鑰。若要啟用旅程背景資料的網頁補搜，另外執行 `npx wrangler secret put TAVILY_API_KEY --config worker/wrangler.toml`。Tavily 未設定時仍可使用維基百科與 ChatGPT／Gemini 批次匯入。

AI 安排地點會由 Worker 解析 Maps 連結，使用 Groq 內建網路搜尋核對公開地點資訊，再以 GPT-OSS 120B 判斷是否適合目前旅程。明確的地理位置衝突會提早拒絕。

背景資料從每日行程盤點地點和區域，先建立卡片，再查找維基百科與 Wikimedia Commons。需要核對的來源集中送給 GPT-OSS 120B，超出 token 預算時拆批。遇到限流會等待並續跑；未完成的草稿可在原分頁重新載入後接續整理。缺少來源的地點可透過 ChatGPT／Gemini 批次補查。舊的 Tavily 補搜 API 仍保留相容性。

已儲存的查詢狀態保存在旅程地點資料中。舊旅程可照常開啟。只讀旅伴可查看資料，編輯者可重試未完成項目或把推薦加入行程草稿。

整合驗證可先以 `demo-` 專案啟動 Firebase 模擬器和 Vite（port 4187，並設定 `VITE_AI_IMPORT_URL=http://127.0.0.1:4187/import`），再執行 `node tests/guide-flow.check.mjs`。測試會模擬 AI 回應與限流，不扣正式額度。
4. 在 GitHub Actions 新增前端變數 `VITE_AI_IMPORT_URL`，填入 Worker URL 加上 `/import`，再重新部署 Pages。未設定時，網站不顯示 AI 入口。

Worker 驗證 Firebase Google 登入、限制每個帳號每分鐘 5 次 AI 請求（背景來源搜尋另有每分鐘 12 次限制），以及檢查 Groq 回傳格式。網站顯示 Groq 上次回應的共用每分鐘 Token 餘額。可執行 `node --test tests/ai-import-worker.check.mjs` 驗證這些行為。

### 查看連結憑證隔離

查看連結憑證保存在擁有者專用的 `tripShareSettings`。匿名瀏覽器持有效連結時只會讀取 `tripViewLinks` 的公開欄位。擁有者儲存時會同步更新公開資料，編輯者儲存時會在同一筆交易寫入版本活動及同步待辦。Cloudflare Worker 會處理待辦，並每分鐘重試，匿名快照監聽器會直接收到更新。Worker 使用專用 Firebase Auth 帳號，Firestore 規則只允許它讀取待同步旅程、發布規則驗證過的公開資料，以及清除待辦。

正式切換前先使用獨立 Firebase 專案驗證。正式切換需要同時安排 Worker、Firestore 規則、遷移及前端發布。遷移會移除舊旅程文件上的 `activeViewToken`，保留隨機查看連結。曾使用旅程 ID 作為憑證的舊連結會失效，擁有者可在分享設定複製新的隨機連結。重新啟用查看連結時也會產生新憑證。

- 先預檢並確認 `isolated` 計數。使用 `node scripts/migrate-sharing.mjs --project=<projectId> --isolate-view-tokens`。
- 正式切換時先在 Worker 設定 `FIREBASE_WEB_API_KEY` 與 `TRIP_VIEW_RELAY_REFRESH` 並發布，再於短暫維護期間發布新規則、以相同命令加上 `--execute` 遷移並發布前端。新規則會在遷移完成前擋住仍含舊憑證的成員讀取。確認預檢的 `isolated` 為 0 後結束維護。
- 整合驗證需要啟動 Auth 和 Firestore 模擬器。執行 `firebase emulators:exec --project demo-hanoi --only auth,firestore "node tests/sharing-dual-link.check.mjs && node tests/sharing-migration.check.mjs"`。
