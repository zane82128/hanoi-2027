# HANOI 2027 維護指引

適用於本 repo 的所有 Agent。產品介面稱「我的旅程」，內文用繁體中文並保留原文地名。

## 按任務讀取

| 要找什麼 | 文件 |
|---|---|
| 本機啟動、架構入口、部署指令 | [README](README.md) |
| 需求、流程與驗收條件 | [PRD](docs/PRD.md) |
| 視覺與互動、設計稿交付 | [DESIGN](docs/DESIGN.md) |
| 已定案的取捨與歷史變更 | [DECISIONS](docs/DECISIONS.md) |
| 工作優先序與開放問題 | [TASKS](docs/TASKS.md) |
| 目前版本與跨工具交接 | [HANDOFF](docs/HANDOFF.md) |
| 測試方式、證據與未驗證項目 | [QA](docs/QA.md) |

先讀本檔及 HANDOFF，再讀與任務直接相關的段落。先查 Git 狀態和實際程式碼。遇到已核准需求、設計稿與實作不一致，記錄差異並向擁有者確認需要改變的決策。

## 維護約束

- 依擁有者既有工作方式在 main 分階段做可獨立建置的 commit。保留既有未提交內容，僅納入本次範圍。推送 main 會啟動正式前端部署，依當次授權執行。公開建立 repo 或推送旅遊資料前先取得使用者確認。
- Firebase 專案維持 Spark。權限變更驗證 Firestore Security Rules 及實際角色，詳 [DECISIONS](docs/DECISIONS.md#d-01-分享權限)。Vite 只放公開 Firebase Web 設定，AI 與同步憑證存 Worker secrets。AI 產物先預覽再套用。
- Firestore 的 `trips` 是正式旅程來源。原始六天 JSON 和 `src/data/trip.ts` 提供河內旅遊資料及本機預覽。時間可省略，未知旅遊欄位沿用資料型別的 `null` 或空陣列，暫定交通要標示。
- `src/features/budget/Budget.tsx` 與 `src/shared/storage.ts` 維護瀏覽器本機預算與版本化備份。舊河內預算以每筆指定人數計算，手動匯率為 1 TWD 等於多少 VND。旅程共用分帳位於 `src/features/split/`。
- 靜態素材使用 `import.meta.env.BASE_URL`，延用 WebP、替代文字、載入失敗處理和授權紀錄。使用既有設計與至少 44px 的觸控區、可見鍵盤焦點。

## Skills、工具與驗證

按任務讀取適用的 SKILL.md。規格用 product-planning，換 Session 用 agent-handoff，故障用 systematic-debugging，重要改動用對應設計、審查與驗證技能。組合技能時按工作順序使用。只呼叫有助於本次工作的 MCP，回報實際使用的工具。

程式碼修改跑 lint、build、既有 Playwright 和受影響的專項測試。重大 UI 變更使用 Playwright MCP 檢查桌面、手機與實際互動。執行效能或瀏覽器診斷時使用 Chrome DevTools MCP，工具缺席時記錄實際採用的方法。僅改文件時查連結、前後一致性與 Git 範圍。驗證結果依 [QA](docs/QA.md) 寫明版本、範圍和缺口。
