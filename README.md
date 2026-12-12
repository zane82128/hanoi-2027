# HANOI 2027

2027/01/02–01/07 越南北部旅行手冊。使用 React、TypeScript、Vite、Tailwind CSS 與 Lucide，網站可在 GitHub Pages 靜態託管。

## 本機開發

使用 Node.js 24。Windows PowerShell 若限制 npm.ps1，將下列 npm 換成 npm.cmd。

```sh
npm ci
npm run dev
```

## 更新旅遊資料

在 `src/data/trip.ts` 維護行程、航班、住宿、景點、美食與旅遊指南。

- 每日行程修改 `days`。每個時間軸項目包含標題、可選的時間、景點 ID 和備註。時間未知可省略。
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

## 啟用 Google 登入共編

1. 在 Supabase 專案的 SQL Editor 執行 `supabase/itinerary.sql`。
2. 在 SQL Editor 加入旅伴的 Google 電子郵件。按需要重複執行此語句。移除名單中的地址會立即撤銷該帳號的儲存權限。

```sql
insert into private.itinerary_editors (email)
values ('traveler@example.com')
on conflict do nothing;
```

3. 在 Google Cloud 建立 Web OAuth 用戶端。將 Supabase 提供的 Auth Callback URL 加入 Google 的 Authorized redirect URIs，並在 Supabase Authentication → Sign In / Providers → Google 填入取得的 Client ID 和 Client Secret。如果 Google OAuth 應用程式在 Testing 模式，需在 Google 的測試使用者名單加入旅伴。
4. 在 Supabase Authentication → URL Configuration 設定 Site URL 和允許的轉址 `https://zane82128.github.io/hanoi-2027/`。需要本機測試時另加入本機 Vite URL。
5. 在 GitHub 的 Settings → Secrets and variables → Actions → Variables，加上 `VITE_SUPABASE_URL` 與 `VITE_SUPABASE_PUBLISHABLE_KEY`。使用 Supabase 的公開 publishable key，請勿使用 secret 或 service role key。本機預覽可使用相同變數名稱放入 `.env.local`。
6. 重新執行 Pages 部署。首次儲存前，各天使用 `src/data/trip.ts` 的原始內容。

任何訪客可讀取目前行程，名單內的 Google 帳號登入後可儲存。每一天各有版本號，遇到同時修改時會保留先成功的版本。前景頁面約每 15 秒更新，切回分頁也會重新取得資料。預算及行前清單維持個人瀏覽器使用。GitHub Pages 兩個變數留空時，網站會顯示原始行程。
