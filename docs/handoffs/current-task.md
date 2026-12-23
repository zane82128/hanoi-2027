# Current task handoff — 分享權限雙連結

## 狀態與授權
使用者已確認計畫並多次明確授權：立即在 main 完成四階段實作、個別可 build 的 commits、測試、lint、build、Code Review、正式部署及部署後驗證。執行時不需再次詢問或等待。這次 handoff turn 僅新增本文件，沒有修改產品程式碼。

**目前實作進度：4/4，正式部署及部署後唯讀驗證完成。** 先前 Session 的歷史狀態為僅完成盤點與規劃。本 Session 的四階段實作、驗證與切換進度見下方紀錄。

## 目標與規格來源
- [原始交接規格](../prototype/分享權限雙連結-Codex實作交接.md)：需求及八項驗收的權威來源。
- [已確認實作計畫](../prototype/分享權限雙連結-實作計畫.md)：完整架構、資料表、四階段步驟、測試及部署順序，直接閱讀此文件而非重寫計畫。
- [互動 HTML 原型](../prototype/fen-xiang-quan-xian-shuang-lian-jie-shi-yi.html)：兩連結、成員管理、通知及模擬登入。只參考互動流程，使用專案元件重新實作。規格明確禁止既有 viewer 再點編輯連結自行升權；原型 JS 對此有相反行為，應以交接規格為準。
- [現行設計系統](../misty-forest/DESIGN.md)、[歷史實作紀錄](../misty-forest/implementation-plan.md)、[UI Guide](../UI-Guide.html)。

## 已確認的主要決策
- 查看連結匿名唯讀；編輯連結 Google 登入後自動加入具名成員，之後首頁可直接開啟。兩連結独立，無 email 邀請或批准流程。新成員加入通知 owner，重複加入不重複通知，移除後重新加入是新事件；降級 viewer 不會自行升權。
- 新增 owner-only `tripShareSettings`、token-keyed `tripViewLinks` 唯讀投影及 `tripEditLinks` 對照，沿用 `tripMembers`，新增 owner-only 聯絡資料及 `tripNotifications`。新 token 使用 32 bytes 隨機值；公開文件絕不能洩漏編輯 token、成員私有資料、分帳或活動。詳見計畫 §2，email 放 owner-only contacts，避免只靠 UI 隱藏。
- 舊公開連結實際只有 trip ID，遷移後保留匿名唯讀直到關閉；private 保持私人，舊具名成員角色不變，未具名的舊公開編輯者需重新使用編輯連結。保留日常旅程功能、資料及分帳。舊一次性 email 邀請停用。
- 延續 Misty Forest 與現有 Modal/動畫。所有資料寫入由 Firestore Security Rules 驗證，角色及 token 失效需即時生效。遷移必須可重跑且避免真實資料覆蓋。

## 程式碼定位（已檢查）
| 路徑 | 現況／下一步 |
|---|---|
| `src/features/trips/tripModels.ts` | 實際 `sharing` 欄位 private/view/edit、`tripShareLink` 只有 ?trip=ID；需 v2 模型與 token URL |
| `src/features/trips/trips.ts` | witness: `watchTrip`/`watchOwnedTrips`、create、update revision + activity transaction、delete、favorites；需投影一致性 |
| `src/features/trips/tripCompanions.ts` | 現有成員 ID `${tripId}_${uid}`，role view/edit，`createInvite`/`acceptInvite` 7 日一次性邀請，watchMember/Companions/Memberships；新增可重用連結交易加入 |
| `src/features/trips/TripMembers.tsx` | 既有成員管理及活動、email 邀請、InvitePage；重用元件、改入口 |
| `src/features/trips/Planner.tsx` | 約 138–139 行仍有 sharing=edit 非成員編輯 fallback；562 行仍三選一 select；更多、分享及設定需更新 |
| `src/features/trips/TripList.tsx` | 首頁訂閱已加入成員、舊分享/收藏；需新權限與入口 |
| `src/main.tsx` / `src/app/App.tsx` | ?trip=ID 正規化 #trip/ID；#invite/ID 舊邀請；新增 view/edit token 路由 |
| `src/services/sharedItinerary.ts` | Firebase Google popup、verified email/provider 檢查、auth listener；重用 |
| `firestore.rules` | 47–48 行公開 get、61 行非成員公開 edit fallback；現有 ownerOf/collaborator/editorOf 保護 split/活動等；新增 v2 rules，保留舊遷移過渡後移除 fallback |
| `src/features/split/` | 已存在完整分帳，使用具名角色；必須回歸驗證 |

## 前次 Session 的基準 Git 狀態（歷史）
- Repo：`C:/Users/zane82128/OneDrive/Desktop/project/joural_page`，branch `main`，HEAD 與本地 `origin/main` 均為 `b4387e43067d19f112e23f5eb9617012311f1058`，沒有雙連結相關 commit。
- 相關基準：`b4387e4` 分帳最後階段，`183196a` 明細、`dea8160` 記一筆、`f51f9dc` 總覽、`ab0301f` 資料模型；`a0256fb` 旅伴管理、`3f2fe96` 旅伴部署驗證紀錄。
- `git diff --stat` 僅顯示使用者原有 `AGENTS.md` 修改（11 additions）。未追蹤 `.agents/`、`skills-lock.json`、`update.md`、兩個原型 HTML、兩個原始交接 MD、雙連結已確認計畫 MD，以及本 handoff 檔。不要隨意 stage 或刪除使用者文件；按計畫明確 stage 產品檔案及必要規劃文件。
- 原型/計畫為本地未追蹤文件，換 Session 後仍應使用同一工作目錄讀取。

## 前次 Session 的測試與部署證據（歷史）
- 雙連結本輪只執行讀取及 Git 盤點，未執行測試、lint、build、Code Review、Firebase 部署或 GitHub Pages 部署；未宣稱新功能通過。
- 前一分帳任務（歷史基準）有 npm test 40/40、lint/build、Emulator 分帳/旅伴/日期排序/回歸及 Playwright MCP 四尺寸驗證。Firebase rules 已部署，分帳前端推送 `b4387e4`，當時 Actions run `51303602736` 尚在等待結果；本次未重新確認正式站狀態。不能用歷史結果代替雙連結驗證。
- 既有測試 `tests/companions.check.mjs`、`tests/day-order.check.mjs`、`tests/route-loading.check.mjs`、`tests/guide-flow.check.mjs`、`tests/ai-import-worker.check.mjs`、`tests/split-permissions.check.mjs`、`tests/split-collaboration.check.mjs`、`tests/split-ui.check.mjs` 及 npm test。Emulator 及 Vite 是否運行應重新查詢；先前 demo config `demo-hanoi` 127.0.0.1:9099/8080，Vite 4187，使用 test Google credential。禁止對正式旅程做寫入 fixture。

## 已知風險與阻礙
- 尚無已證實技術阻礙。實作停滯是先前回合沒有繼續執行，非使用者缺少確認。
- Firestore rules 無法直接檢查瀏覽器 URL query。匿名 projection 與原 trip 必須使用相互檢查的原子 transaction，測試規則 expression/access limits（前一分帳曾碰 1000-expression 限制）；不得把 edit token 寫入公開 trip 或 projection。
- 批次 migration 的正式管理憑證與工具需要重新確認；過去可用 Firebase CLI 對 `brohonaitrip` 發布（cache 中 firebase-tools CLI），但沒有確認目前是否可執行 Admin bulk migration。前端部署使用 GitHub Pages main workflow；切換順序詳計畫 §3，獨立驗證已遷移/未遷移與舊 PWA 快取。若真的無移轉權限才回報阻礙，不能默認把私人資料公開。
- 已確認計畫其中的 `activeViewToken` 為唯讀投影指標、不是 edit token；要驗證普通成員無權改該指標，匿名 view route 不取用 root trip。舊連結保留的例外必須在 rules 受遷移狀態限制。

## 已執行的四階段計畫（歷史交接條目）
1. 讀 AGENTS.md、既有計畫及相關 Skills（verification-before-completion、requesting-code-review，視 UI/motion/debug 階段讀相應 skill），先確認 Git 狀態和環境，再開始 Phase 1 實際寫程式。
2. `feat(sharing): add dual-link models and migration`，型別、投影、規則、migration dry-run 與 Emulator；lint/build/測試後 commit。
3. `feat(sharing): resolve anonymous view and persistent editor links`，路由、Google 登入、自動加入/通知交易、角色即時撤銷；驗證後 commit。
4. `feat(sharing): replace sharing selector with dual-link settings`，設定、成員與原分享入口；手機/桌面驗證後 commit。
5. `feat(sharing): add owner member-join notifications`，鈴鐺、已讀、通知操作；完整回歸、實際 Playwright MCP、獨立 Code Review，修正後 commit。
6. 所有階段本機 commit 獨立 build；依計畫一次 push 避免中間版本自動上架，正式 Firebase rules/遷移/GitHub Pages 順序依計畫 §3，監控至部署成功並實際驗證正式站。更新 UI Guide HTML/PDF、計畫、驗收紀錄、部署 SHA/Actions run。若需補 docs-only commit 可 skip ci。

## 最終驗收（原始驗收條件）
詳原始交接的八項及計畫 §5：B 匿名唯讀且關閉連結失效；A 登入自動加入及 owner 通知；直接開 app 與重複連結不重複通知；降級立即唯讀不可升權；移除與通知移除有效；重設舊編輯連結立即失效且既有成員不受影響；後端拒絕非授權操作；舊三種 sharing 遷移正確且一次性提示。還須測競態、投影即時同步、刪除、分帳角色、現有功能回歸、手機/桌面，跑完整測試/lint/build，且部署成功後回報查驗證據。

## Phase 1 實作紀錄
- 新增 v2 token 模型、owner-only settings、唯讀 projection、edit token 對照、原子建立/更新/刪除與 Admin SDK migration。
- 編輯 token 對照額外保存 ownerUid，供後續受規則驗證的原子通知使用。
- Demo Emulator 已啟動，sharing-migration.check.mjs、sharing-dual-link.check.mjs、npm run lint、npm run build 均 exit 0。build 有既有 chunk size warning。尚未部署。
- 後續 Phase 2–4、完整回歸、review、部署仍待完成。


## Phase 2 實作紀錄
- 新增 view/edit/legacy 路由、唯讀頁面、Google 登入自動加入、原子成員/聯絡資料/活動/通知交易。
- Emulator sharing-dual-link.check.mjs 及 Playwright sharing-routes.check.mjs 成功；匿名唯讀、通知去重、降級不可升權、關閉即時生效。npm run lint、npm run build exit 0。
- 尚待 Phase 3 設定介面、Phase 4 通知操作、完整回歸與部署。


## Phase 3 實作紀錄
- 旅程設定內完成雙連結、關閉/重開、編輯重設確認、遷移提示、複製及選取 fallback，整合具名成員與 owner-only email。
- 更多、首頁及旅伴視窗入口導向設定；取消 v2 email 邀請入口。
- Playwright sharing-settings.check.mjs 通過 320/390/768/1440px 實際開關、重設及無水平溢出，npm run lint、npm run build exit 0。


## Phase 4 實作紀錄
- 通知鈴鐺、未讀、已讀、定位成員、依 joinEventId 原子移除及已處理狀態完成。
- 獨立 Code Review 已發現跨旅程 projection 覆寫、加入通知綁定、legacy 撤銷等問題，已修正並重新驗證直接 SDK 權限。
- Playwright sharing-notifications.check.mjs 通過。npm test 40/40、lint/build、companions、route-loading、split-permissions、split-collaboration、AI worker 與 dual-link/route checks 已通過。其餘回歸繼續執行。
- 正式 migration dry-run：brohonaitrip，private=0/view=0/edit=2/migrated=0。尚未執行任何正式寫入或部署。正式切換必須遵守已確認順序；firestore.rules 預設 legacySharingEnabled=false。


## 最終回歸與 Code Review
- 完整 npm test 40/40；AI worker 2/2；Companions、Day order、Route loading、Guide flow、Split permissions/collaboration/UI、Sharing migration/dual-link/routes/settings/notifications 通過。
- 第二次獨立 review 指出的跨旅程投影測試、token 類型隔離、通知旅程識別、已刪除旅程處理及匿名列印已修正。
- 已更新 UI Guide HTML/PDF，16 頁 PDF 末兩頁實際渲染查驗完成。
- 正式遷移 dry-run 已證明 Firebase CLI 帳戶有讀取管理權限；正式切換尚待執行。

## 正式切換進度
- 2026-12-23 15:11 UTC 前已成功發布 brohonaitrip 過渡版 Firestore rules（legacySharingEnabled=true）。
- 已 push main 8c8c6694040c070becf4256e8ea75c19fcedae1d。GitHub Pages workflow 等候上架；尚未執行正式 migration。

- GitHub Pages run 51365215990 完成 success；正式 migration 暫待並行加入競態修正版。
- 額外競態測試先重現 Firestore permission-denied，修正為一次重新確認有效 token 與成員的交易後，並行加入、重設舊 token、具名 viewer 仍可讀取全部通過；已刪除旅程通知處理與舊事件不誤刪新成員也通過。npm lint/build exit 0。


## 正式部署及部署後驗證完成
- main 依序 commits 6b4d2bd、cc43cc7、4cc9719、1fc4b1b；審查及修正 8c8c669、0a2ccc7。
- 正式 GitHub Pages 前端：0a2ccc7e9507c95d7ef0f45c9c7132b5cfbb1cdd，run 51365688900 success（先前 51365215990 亦 success）。https://github.com/zane82128/hanoi-2027/actions/runs/51365688900
- 正式 Firebase brohonaitrip 過渡 rules → 前端 → migration → 最終 rules 順序執行，兩次 rules 均顯示 compiled/released/deploy complete。
- 正式 migration execute 結果 private=0/view=0/edit=2；遷移後及最終 rules 發布後各 dry-run：private=0/view=0/edit=0/migrated=2/missing=0。沒有漏遷移。
- scripts/verify-sharing-production.mjs 唯讀驗證結果：verifiedTrips=2、anonymousProjections=2、rootAccessDenied=true、settingsAccessDenied=true、anonymousEditLinkDenied=true、readOnlyReload=true。兩趟原公開旅程均遷移為 viewer projection，原 root、owner settings 和編輯 token 對照在匿名 HTTP 請求中均返回 403。正式站 Chromium 390px 實際查看與刷新成功；測試並未修改正式旅程。第一次以歷史 Hanoi2027PublicTrip1 測試失敗，Admin 唯讀盤點證實此 ID 在遷移前已不存在，正式驗證改用兩筆實際資料。
- 完整舊功能及雙連結 Emulator/Playwright 回歸均通過。正式站驗證的瀏覽器首次遇到 ERR_CONNECTION_RESET，重試後成功，兩次驗證結果一致。
- 正式網址：https://zane82128.github.io/hanoi-2027/
- UI Guide HTML/PDF 已更新。PDF 16 頁，末兩頁渲染確認正常。
- 本機原有 AGENTS.md 修改及未追蹤原型/資料保留。
- 限制：目前工具清單無獨立 Playwright MCP；實際 Chromium 使用既有 Playwright 測試套件。正式驗證限唯讀，具名加入/通知、權限變更及寫入測試於 demo Emulator 執行。

最終重跑 npm test 40/40（21.2 秒）、lint exit 0；補測遷移提示持久化、重設 token 後舊對照拒絕、跨旅程覆寫等皆通過。正式部署 verifier 已保存於 scripts/verify-sharing-production.mjs。
