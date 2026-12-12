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
- 修改進入 `main` 後，GitHub Actions 會自動部署新版網站。啟用共編時，前景頁面約每 15 秒直接取得所選日期的新版 JSON。
- 景點新增至 `attractions`，使用唯一 ID、指定分類及提供介紹。門票與開放時間未知時填 `null`。
- 餐廳新增至 `restaurants`，使用 `foodCategories` 中既有分類。可填照片 ID、推薦餐點、價位、地址、地圖搜尋詞和備註。
- 航班修改 `flights`。起飛與抵達分別使用當地時間。住宿更新 `lodging`，待確認欄位用 `null`。
- 圖片存放於 `public/images/<照片 ID>.webp`。更換時一併更新圖片說明及 `public/image-credits.html` 的原作者、來源、授權與修改紀錄。
- 預算、匯率與清單僅儲存於目前瀏覽器。預算可匯出 JSON 備份，匯入時確認後會取代目前的預算。

## 驗證

```sh
npm run lint
npm run build
node --test tests/worker.test.mjs
npx playwright install chromium
npm test
```

Playwright 以 production build 模擬 `/hanoi-2027/` 路徑，測試四種視窗尺寸。截圖寫入 `test-results`。

## GitHub Pages

取得公開發布同意後，建立名為 `hanoi-2027` 的 GitHub repository，設定 origin 並推送 `main`。在 Settings → Pages，選擇 GitHub Actions 為部署來源。GitHub Actions 工作流程可在 Actions 手動執行，也會於推送 `main` 時執行。

預期網址為 `https://<github-username>.github.io/hanoi-2027/`。網站使用相對 base 與錨點連結，可直接重新整理含錨點的網址。請將護照號碼、訂位代碼、金鑰和其他私人資料保留在 repo 之外。

## 啟用網站內 Google 登入編輯

共用資料只有 repo 的六個 JSON 檔。Cloudflare Worker 負責 Google 登入、帳號名單與帶檔案 SHA 的 GitHub 寫入。每次修改會留在 Git 歷史。

1. 登入 Cloudflare，從 repo 根目錄執行 `npx wrangler deploy --config worker/wrangler.toml`，取得 Worker URL。
2. 建立 Google Web OAuth 用戶端，將 `https://<worker-host>/auth/callback` 加入 Authorized redirect URIs。若 OAuth 應用程式處於 Testing，將旅伴加入 Google 的測試使用者名單。
3. 在 Worker 設定秘密 `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`、`SESSION_SECRET`、`EDITOR_EMAILS` 和 `GITHUB_TOKEN`。使用至少 32 位元組的隨機登入簽章密鑰。編輯名單填旅伴的 Google 電子郵件，以逗號或空白分隔。GitHub token 使用只授權此 repo、Contents 讀寫的 fine-grained PAT。可用 `npx wrangler secret put <名稱> --config worker/wrangler.toml` 輸入各值。
4. 在 GitHub 的 Settings → Secrets and variables → Actions → Variables 加入 `VITE_ITINERARY_API_URL`，值是 Worker 的公開 URL。重新執行 Pages 部署。
5. 用名單內的 Google 帳號登入，在網站上儲存一筆修改，再從另一個瀏覽器確認 GitHub 上的 JSON 更新。

各項秘密只存在 Worker。前端建置只取得 Worker URL。行程及提交歷史目前是公開 repo 的一部分。
