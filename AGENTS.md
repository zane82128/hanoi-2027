# HANOI 2027 維護指引

- 專案目錄與常見修改位置見 README.md。功能模組位於 src/features，API 連線位於 src/services，Worker 按 ai、guide、auth 分類。

- 正式旅程使用 Firestore 的 `trips` 集合。HANOI 2027 為 `trips/Hanoi2027PublicTrip1`。原始六天 JSON 和 `src/data/trip.ts` 提供本機預覽及河內旅遊資料。`src/app/App.tsx` 管理入口，`src/features/trips/Planner.tsx` 提供查看及編輯模式。
- `src/features/budget/Budget.tsx` 維護預算與版本化 JSON 格式。`src/shared/storage.ts` 負責瀏覽器儲存。預算以每筆指定的人數計算。手動匯率表示 1 TWD 等於多少 VND。
- `src/services/sharedItinerary.ts` 使用 Firebase Google 登入與 Firestore 即時同步，儲存時以交易檢查版本。`firestore.rules` 開放公開查閱，允許已驗證的 Google 使用者編輯，並檢查更新版本。Vite 變數只放 Firebase 的公開 Web 設定。
- AI 匯入由 `src/features/ai/AiTripImport.tsx` 與 `worker/index.mjs` 負責。前端僅使用 Worker URL，Groq API Key 必須存為 Worker secret。未確認預覽前不寫入旅程。
- 時間軸時間可省略，未確認欄位用 `null`，未決定的店家清單可保持空陣列。標示暫定交通安排。
- 採用繁體中文內文及原文地名，保留攝影、留白與清楚的行程資訊。確保互動元件有鍵盤焦點及至少 44px 的觸控區。
- 靜態素材透過 `import.meta.env.BASE_URL` 取用。使用 WebP 並保留替代文字、載入失敗提示和授權紀錄。
- 執行 `npm run lint`、`npm run build` 和 `npm test`。公開建立 repo 或推送旅遊資料前，先取得使用者確認。
