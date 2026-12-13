# HANOI 2027

2027/01/02–01/07 越南北部旅行手冊。使用 React、TypeScript、Vite、Tailwind CSS 與 Lucide，網站可在 GitHub Pages 靜態託管。

## 本機開發

使用 Node.js 24。Windows PowerShell 若限制 npm.ps1，將下列 npm 換成 npm.cmd。

```sh
npm ci
npm run dev
```

## 更新旅遊資料

每日行程在 `src/data/itinerary/`。航班、住宿、景點、美食與旅遊指南在 `src/data/trip.ts`。

- 行程以日期分成六個 JSON 檔，`day-01.json` 到 `day-06.json`。Google 登入功能啟用前，repo 維護者可使用「在 GitHub 編輯本日行程」直接開啟選定日期的編輯器。
- 修改 `destination`（目的地）、`summary`（摘要）、`notes`（備註）、`reservation`（預訂狀態，選填），或在 `stops` 依序編排行程。`stops` 各項需填 `title`，可選填 `time`、`place`（既有景點 ID）、`note`。時間未知時可省略。
- 修改原始 JSON 並提交至 `main` 後，GitHub Actions 會自動部署。啟用 Firebase 共編後，已有共編資料的日期以 Firestore 為準。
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

開發模式可接本機模擬器。設定 `VITE_FIREBASE_EMULATORS=true` 與專案 ID、API key、App ID，並執行 `npx firebase-tools emulators:start --only auth,firestore --project <projectId>`。本機驗證可使用以 `demo-` 開頭的測試專案 ID，避免寫入正式資料。

1. 在 [Firebase Console](https://console.firebase.google.com/) 用 Google 帳號建立 Spark 專案，註冊 Web App。取得 Firebase Web 設定中的 `projectId`、`apiKey` 與 `appId`。
2. 在 Authentication 啟用 Google 登入，並在 Settings → Authorized domains 加入 `zane82128.github.io`。若需本機登入測試，另加 `localhost`。
3. 建立 Cloud Firestore 的預設資料庫。從 Console 的 Rules 分頁發布 `firestore.rules`。若已設定 Firebase CLI，也可執行 `npx firebase-tools deploy --only firestore:rules --project <projectId>`。
4. 在 GitHub 的 Settings → Secrets and variables → Actions → Variables 加入 `VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_API_KEY`、`VITE_FIREBASE_APP_ID`，重新執行 Pages 部署。本機可使用相同變數名稱放進 `.env.local`。Firebase Web 設定可公開，服務帳戶金鑰不可放進前端或 repo。

網站允許訪客查閱行程，使用已驗證的 Google 帳號登入即可儲存。第一次儲存某一天時，Firestore 會建立 `itinerary/day-01` 到 `itinerary/day-06` 其中對應的文件。首次儲存前會顯示 repo 的原始行程。正開啟同一天的訪客會收到更新。兩人同時儲存同一天時，Firestore 交易與版本檢查會防止後續提交覆蓋已儲存的內容。
