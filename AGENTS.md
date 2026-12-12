# HANOI 2027 維護指引

- 每天的行程存於 `src/data/itinerary/day-01.json` 至 `day-06.json`。`src/data/trip.ts` 提供這些行程及其他旅遊資料、分類。`src/App.tsx` 組合各區，`src/components.tsx` 提供共用標題、圖片、地圖連結及篩選。
- `src/Budget.tsx` 維護預算與版本化 JSON 格式。`src/storage.ts` 負責瀏覽器儲存。預算以每筆指定的人數計算。手動匯率表示 1 TWD 等於多少 VND。
- `src/sharedItinerary.ts` 使用 Firebase Google 登入與 Firestore 即時同步，儲存時以交易檢查版本。`firestore.rules` 開放公開查閱，允許已驗證的 Google 使用者編輯，並檢查更新版本。Vite 變數只放 Firebase 的公開 Web 設定。
- 時間軸時間可省略，未確認欄位用 `null`，未決定的店家清單可保持空陣列。標示暫定交通安排。
- 採用繁體中文內文及原文地名，保留攝影、留白與清楚的行程資訊。確保互動元件有鍵盤焦點及至少 44px 的觸控區。
- 靜態素材透過 `import.meta.env.BASE_URL` 取用。使用 WebP 並保留替代文字、載入失敗提示和授權紀錄。
- 執行 `npm run lint`、`npm run build` 和 `npm test`。公開建立 repo 或推送旅遊資料前，先取得使用者確認。
