# HANOI 2027 維護指引

- `src/data/trip.ts` 儲存旅遊資料及分類。`src/App.tsx` 組合各區，`src/components.tsx` 提供共用標題、圖片、地圖連結及篩選。
- `src/Budget.tsx` 維護預算與版本化 JSON 格式。`src/storage.ts` 負責瀏覽器儲存。預算以每筆指定的人數計算。手動匯率表示 1 TWD 等於多少 VND。
- `src/sharedItinerary.ts` 與 `supabase/itinerary.sql` 管理公開讀取、Google 帳號名單與逐日版本控制。資料庫以版本條件更新，前端輪詢只接受較新版本。公開建置變數僅可放 Supabase 的專案 URL 與 publishable key。
- 時間軸時間可省略，未確認欄位用 `null`，未決定的店家清單可保持空陣列。標示暫定交通安排。
- 採用繁體中文內文及原文地名，保留攝影、留白與清楚的行程資訊。確保互動元件有鍵盤焦點及至少 44px 的觸控區。
- 靜態素材透過 `import.meta.env.BASE_URL` 取用。使用 WebP 並保留替代文字、載入失敗提示和授權紀錄。
- 執行 `npm run lint`、`npm run build` 和 `npm test`。公開建立 repo 或推送旅遊資料前，先取得使用者確認。
