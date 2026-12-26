# QA 與驗證證據

## 怎麼驗

| 情境 | 驗證入口 |
|---|---|
| 基本回歸與 PWA | `npm run lint`、`npm run build`、`npm test`。依 [Playwright 設定](../playwright.config.ts) 跑 375×812、390×844、768×1024、1440×900。手機模擬以 Chromium 為基準。 |
| 分享、遷移與分帳權限 | [Firebase Emulator 說明](../README.md#查看連結憑證隔離)。用 demo 專案執行 [分享規則](../tests/sharing-dual-link.check.mjs)、[遷移](../tests/sharing-migration.check.mjs)、[分帳權限](../tests/split-permissions.check.mjs)。分別檢查擁有者、編輯者、具名查看者及匿名端，包含直接 Firestore 存取。 |
| 創建、暱稱、日序及 UX | 按 [測試目錄](../tests/) 內腳本的前置條件啟動 Vite 與 Auth／Firestore Emulator，執行 `trip-cover`、`companions`、`day-order`、`mobile-ux` 專項。UX 交接指定尺寸為 360×800、390×844。 |
| AI | `node --test tests/ai-import-worker.check.mjs` 與 [資料整理 UI 測試](../tests/guide-flow.check.mjs)。檢查配額、取消、預覽、套用與復原。 |
| 正式站 | 確認 Pages run、實際網域與上架版本。使用 [唯讀分享 verifier](../scripts/verify-sharing-production.mjs) 或核准的現場操作。Google OAuth 成功以選定帳號後到達旅程首頁且重新整理後狀態正確為準。 |

重大 UI 檢查記下裝置、尺寸、角色、操作和觀察。標記實機與模擬的差異。性能檢查記錄同條件的前後配置與量測。正式站專案資料與測試資料分開，只在當次授權範圍內進行寫入。

## 可追溯的既有結果

| 版本／環境 | 已執行與結果 | 範圍限制 |
|---|---|---|
| `fbeb836` 本機及 Emulator | Build、lint、Playwright 40/40、分享規則、遷移及 AI Worker 測試通過。分享測試包含編輯後匿名監聽更新及大文件。 | 40 項套件涵蓋上述四個 viewport，不等同 360×800 UX 專項。 |
| `fbeb836` 正式 | [Pages 部署成功](https://github.com/zane82128/hanoi-2027/actions/runs/51896252038)。3 筆旅程完成憑證隔離，2 個匿名查看投影可讀與重整，匿名讀取原始旅程、設定與編輯對照被拒。暫時資料確認定時 Worker 更新投影、清除待辦並完成清理。 | 正式測到定時重試路徑。無真實帳號後續登入與立即同步的驗證證據。 |
| `612d002` 本機及正式 | 本機 build、lint、Playwright 40/40 通過。[Pages 部署成功](https://github.com/zane82128/hanoi-2027/actions/runs/51902074272)，新版在 Chrome 開啟 Google 帳號選擇。 | 正式自動化 popup 測試曾逾時。選完帳號成功進入 App 尚無確認。 |

待補本輪可引用的驗證結果包含 360×800 UX 專項、真實 OAuth、正式建立者及受邀者首入暱稱與分帳顯示、正式新成員通知與實際記帳、AI 安排完整操作，以及正式編輯者即時同步。歷史或模擬器的結果可追溯至既有紀錄，需依版本和環境解讀。

驗證紀錄格式為「版本／環境、指令或實際操作、角色與尺寸、結果／證據、未測範圍」。本次文件修改只執行文件一致性及 Git 範圍檢查。
