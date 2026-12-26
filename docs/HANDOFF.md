# 跨工具交接

基準 `main`／`612d002`。盤點時本地 `origin/main` 同步，工作區已有 AGENTS.md 修改與未追蹤工具資料、UX 草稿及原型。正式前端為 GitHub Pages，[部署紀錄](https://github.com/zane82128/hanoi-2027/actions/runs/51902074272)。此輪交付範圍為七份文件，設計修訂基準見 [DESIGN](DESIGN.md)。

## 實作入口

| 範圍 | 路徑 |
|---|---|
| 進站、分享網址與 PWA | [main](../src/main.tsx)、[App](../src/app/App.tsx)、[PWA 設定](../pwa.config.ts) |
| 旅程、行程及共編 | [trips](../src/features/trips/)、[Firebase 連線](../src/services/sharedItinerary.ts)、[Firestore 規則](../firestore.rules) |
| 地點、AI、共用分帳 | [guide](../src/features/guide/)、[ai](../src/features/ai/)、[split](../src/features/split/)、[Worker](../worker/) |

歷史 [分享專案交接](handoffs/current-task.md) 和 [原型計畫](prototype/) 保留歷程。舊 token 指標、一次性邀請、歷史河內文件 ID 或舊進度應對照現行規則、路由與最新 Git 證據。未追蹤原型及擁有者本機提供的交接附件，其他 Agent 需要時由擁有者提供可共享版本。

## 分工與交付

| 角色 | 輸入 → 交付 |
|---|---|
| 擁有者 | 提供目標、確認 PRD 與設計版本、決定產品取捨及發布範圍。 |
| ChatGPT | 將觀察與需求整理成 PRD ID、主流程／例外、驗收與待決策。可用精簡交接包獨立審查實作。 |
| MagicPath、Figma、Muse | 依 PRD ID 和 DESIGN 提供具版本的可點原型、設計標註或實測記錄。外部工具可用性逐次確認，Muse 目前沒有指定必用的整合途徑。 |
| Codex | 讀 Git、程式碼及核准稿，實作、測試並回報差異。修改 TASKS 的狀態、QA 的證據及本頁基準，重大已核准取捨記 DECISIONS。 |

交接時指定讀寫範圍和發布授權。沒有共享工具或 MCP 時交付 Markdown 摘要與經核准的匯出檔。只傳任務需要的 repo 相對路徑和可共享證據，移除帳號資料、分享憑證及秘密。

> 給下一位 Agent：依 AGENTS.md，在 main 核對基準 commit 與工作區。處理「任務 ID／狀態」，讀指定 PRD ID 與已核准設計「連結／版本／畫面 ID」。權限和寫入範圍為「範圍」。用 QA 的指定情境驗收，回報 commit、執行結果、差異及待確認項目。

目前接續焦點是 [TASKS](TASKS.md) 的正式 Google 登入結果。可靠證據需要擁有者或獲准測試帳號完成 OAuth；待驗狀態列於 [QA](QA.md)。
