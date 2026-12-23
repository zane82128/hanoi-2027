# Misty Forest — 全站視覺重構 Implementation Plan

> 2026-12-22｜設計已確認，Misty Forest 正式實作與回歸測試已完成，正式部署及公開站驗證已完成。核取方塊供後續 Session 追蹤。

**Goal**：建立全球旅行規劃的自然美學與無卡片時間軸，維持完整功能及資料。

**Architecture**：React 19、TypeScript、Vite、Firebase、Cloudflare Worker、Lucide、CSS、既有 Web Animation/View Transition。以 scope 和語意 token 管理主題，沿用元件資料及操作狀態。

**Spec**：[DESIGN.md](DESIGN.md) · [現行 UI Guide](../UI-Guide.html)。

## 1. 工作邊界

- 使用者確認後才開始正式重構。保留 DB schema、API、登入、分享權限、商業邏輯、資料寫入、草稿控制與 PWA。
- 保留首頁、登入、行程、旅程資料、更多、所有浮層、AI 匯入（AI-only）、AI安排、分享/匯出、收藏、日期/旅程/當日設定、預算及舊 Hanoi 靜態路由。
- 全球目的地適用，背景為主題氛圍；旅程照片須正確、保留授權。無主題切換功能。重用現有技術與素材，新增依賴前評估必要性。
- 先建立基準，分階段可獨立驗證；測試使用 Firebase Demo Emulator，正式站驗證以公開唯讀或授權測試旅程為主。

## 2. 檔案與責任

| 檔案 | 預計修改 |
|---|---|
| src/app/App.tsx / src/main.tsx | 全域主題 scope / stylesheet import；保留 hash route、舊 Hanoi、budget 入口 |
| src/styles/theme.css（建議新增） | 唯一 Misty Forest tokens、背景 layer、通用 surface、type、spacing、focus |
| src/styles/styles.css | 舊全域 CSS alias 到語意 token，保留 legacy、budget、print 行為 |
| public/images/misty-forest.webp（待核准新增） | 取用獨立自然背景 WebP，必要時追加橫版 |
| public/image-credits.html | 補充生成背景來源與用途，原素材授權保留 |
| src/features/trips/Planner.tsx | AccountMenu、TripRoute、TripWorkspace 的 shell、導航、更多、錯誤/載入、設定容器，原 callback 保留 |
| src/features/trips/TripList.tsx | Dashboard / Login / TripCard / 排序、建立、收藏、三點選單的視覺 |
| src/features/trips/plannerLayout.css | 首頁、列表、導覽、表單、更多、AI 及 responsive |
| src/features/trips/TripDays.tsx | DaySwipeStage、DayCover、DayNavigation、DayDetails、TimelineStop、DayEditor、EditDialog、StopEditorDialog、DaySettingsDialog、TransferDialog 的呈現層 |
| src/features/trips/tripDays.css | 無卡片時間軸、分類 icon、日期、照片、浮層，保留 interaction selectors |
| src/features/trips/TripToolbarMenu.tsx | More、TripExportChoices、Account / TripCard 浮層及回焦 |
| src/features/trips/TripFavorites.tsx | 收藏圖示及共同樣式 |
| src/features/guide/TripPlaces.tsx | PlacesPanel、GuideSections、GuideCard、GuideDetails、地點編輯/研究 |
| src/features/guide/tripGuide.css | 搜尋、分類、2/3/4–6欄、缺圖/長名、詳情 |
| src/features/guide/TripGuideResearch.tsx / ExternalGuideImport.tsx | AI研究、進度、其他 AI 補查工具的表面與提示 |
| src/features/ai/AiTripImport.tsx / AiPlaceSchedule.tsx | AI-only、quota、preview、位置安排視覺和狀態 |
| src/shared/components.tsx / stopCategories.ts | 共用照片、連結、圖示與分類；只抽取真正重複的呈現 |
| src/shared/motion.ts / gestures.ts / src/styles/motion.css | 保留原 WAAPI/View Transition、FLIP、swipe、長按、reduced motion；適配無卡片 row 幾何 |
| src/features/budget/Budget.tsx / src/features/hanoi/ItineraryEditor.tsx | 必要局部呈現與全域 token 相容 |
| tests/trip.spec.ts / guide-flow.check.mjs / ai-import-worker.check.mjs | 更新必要 selector、增加視覺與手勢回歸案例 |

原則上不改 src/services/sharedItinerary.ts、src/services/aiImport.ts、tripModels.ts、trips.ts、worker、firestore.rules。若發現與視覺重構直接相關的問題，先定位原因再評估最小修改。

## 3. 實作順序

### Phase 0 基準與安全 fixture（P0）

- [x] 確認設計、讀取 DESIGN.md、AGENTS.md、Motion/CSS 程式與 git 狀態，保留使用者其他工作。
- [ ] Emulator 建立進行中、未來、已完成、空旅程、無日期、私人、共編、唯讀、收藏、缺圖、超長中文/英文/越南文、住宿/航班及非亞洲目的地。
- [ ] 先跑 npm run lint、npm run build、npm test、node --test tests/ai-import-worker.check.mjs、node --test tests/guide-flow.check.mjs（需要 Demo Emulator + Vite）。記錄既有錯誤。
- [ ] Playwright MCP 擷取320/390/768/1280/1440基準、重要 Modal/資料頁/錯誤狀態、LCP/CLS、資源及 scrollWidth。先建立驗收情境，避免更動真實旅程。

完成條件：可重現基準及既有功能狀態。

### Phase 1 Tokens / 背景 / 共用外觀（P0，依賴0）

- [x] 建立 theme.css，使用 DESIGN.md 語意 tokens。既有 --green、--paper 等可先 alias 到新變數，逐步整理重複規則。
- [x] 導入獨立 WebP 背景（約40KB）、素材出處、實色 fallback；Planner shell 與首頁獨立背景 layer，細緻霧罩、pointer-events:none、不中斷捲動。桌面裁切與長頁底色銜接。
- [x] Heading、body、數字、按鈕、icon、focus、input/select、surface/filter、toast、空/錯誤/載入統一；保持現有原生語意與事件。
- [ ] 比較思源宋/黑系統 fallback，若需新增 WOFF2 確認授權、unicode-range、字形/字重、CLS與效能後才引入。
- [ ] 測320/390/768/1440、200%文字、離線/封鎖背景；對比、44px互動區及 keyboard focus；print不加入背景，舊路由、budget 不退化。lint/build 及相關測試。

完成條件：主題層唯一，背景和字體效能可接受，原頁功能完整。

### Phase 2 首頁、登入、導航（P1，依賴1）

- [x] TripList 保留 watchOwnedTrips、favorites、compareTrips、featuredId；重排唯一 h1、AI/plus、featured photo、日期與其他旅程縮圖列；menu 與 trip navigation anchor 分開。
- [ ] 0、1、20+旅程、無圖及非越南目的地；進行中外框和文字、原排序、分享與管理保留。照片來源與 credit 保留。
- [x] 登入以唯一 Google CTA、自然背景、簡短提示呈現；保留 busy、失敗、未配置、未允許及 offline fallback。
- [x] Planner top/bottom nav 保留現有三頁籤、safe area、返回、AccountMenu、route；桌面採水平排列。此次不增加地圖頁。
- [ ] Playwright 實際走查登入/登出、建立、收藏、分享、設定、刪除確認、日期排序；320–1440px，Emulator/有合法測試帳戶時真實 OAuth。

完成條件：首頁、登入符合示意及品牌，原權限管理與入口完整。

### Phase 3 Cardless Timeline / 日期（核心，P0/P1，依賴1、2 shell）

- [x] 定位 TimelineStop 外層 li / data-motion-id、planner-stop-content、gesture-actions、disclosure。保留 stable ID、pointer ref / data-swipe-row 及事件；重排呈現。
- [x] 去除正常狀態的大色塊與票券邊框，建立單列 marker 與連續軸線、時間、icon、標題/描述、縮圖及 chevron 的 minmax grid。時間自由文字照原 stop.time；維持每項可單獨編輯、刪除與排序。
- [x] 航班/交通與住宿以原實際資料做細分隔或緊湊附註，不合併或推測功能資料。DayCover 變成薄霧地名與日期標題；相片來源保留，主題背景不能標為特定地點。
- [x] DayNavigation 保留前後天、當日設定、選日、新增與邊界；DaySwipeStage 預覽與目前日期共用同 formatter 及一致幾何。桌面目的地左/行程右，若會影響滑動則採共用 track 保持整體。
- [x] 測長文字、時間範圍、無時間、空欄位、無照片、40筆項目、展開詳情、縮圖移至下一行的320px狀態。
- [ ] 驗證雙擊240ms、長按350ms、滑動76px、35px回彈門檻、左右/反向/快速拖、短距、pointercancel、lost capture、多指、垂直捲動與封面切天；interactive child 不被穿透。
- [x] 保留顯式刪除、7秒復原原ID/索引、長按排序、原 change/apply/auto-save；重整資料；雙帳戶共編衝突需沿用原狀態提示。
- [x] Playwright MCP 觀察開始/途中/結束、連續軸線、日期 preview 及排序/新增/刪除回彈；跑 lint/build/E2E、guide-flow.check.mjs。

完成條件：無卡片設計在可編輯與唯讀下皆成立，全部既有互動正確。

### Phase 4 旅程資料 / AI 工具（P1，依賴1，可與3分開）

- [x] GuideSections 保留 region/scheduled/recommendation、filter/query；GuideCard 緊湊等高圖像、缺圖 icon、長名2行且可查看完整名稱；390px三欄、320px或200%文字二欄、大屏4–6欄。
- [x] 保留新增、編輯、刪除、照片來源、相關網址、跳轉 day、安排推薦、AI研究/只補照片/外部 GPT 或 Gemini 補查，維持完成/未完成、照片示意狀態。
- [x] TripGuideResearch、ExternalGuideImport、AiTripImport、AiPlaceSchedule 套共同表面、progress/info/status、原始文字、preview。Quota 只顯示實際值或最後回應，不新增請求、不恢復免AI功能。保留取消、冷卻、Retry-After 與錯誤。
- [ ] 用 mock API 和 emulator 實際測搜尋分類、資料跳轉、照片、地點編輯/刪除、AI匯入、確認建立；worker tests通過。

完成條件：資料查找效率提升，視覺統一且全部研究與編輯入口完整。

### Phase 5 所有浮層、更多、全域狀態、舊路由（P1，依賴1、3、4）

- [x] EditDialog、StopEditorDialog、DaySettingsDialog、TransferDialog、DayNavigation、Planner editorDialog、GuideDetails、TripToolbarMenu、TripExportChoices 使用共用規範，保留 showModal、closeDialog、Escape/outside、focus return、draft guard/body lock。
- [x] 欄位 label/placeholder、日期時間、地點、備註、上下/複製/移動/刪除、完成/取消留存；scroll region 與 sticky footer，mobile 鍵盤及 safe area。
- [x] More Menu 保留分享、匯出/格式子頁、設定、AI、收藏、特殊旅遊資料與原權限條件；確保文字下載、PDF、clipboard fallback、選單先關閉再執行。
- [x] Loading、Empty、Error、Toast、SaveBar、同步狀態與 Budget/Hanoi 靜態路由逐一走查，避免殘留舊色或突然的不同表面。
- [x] 清理不再使用的 CSS，保留仍使用的 gesture/legacy/print selector；Playwright測全部開關、快速切換、Tab/Escape、scroll、欄位、權限。

完成條件：所有次要與主要 UI 一致，功能與資料驗收通過。

### Phase 6 Motion、效能、完整回歸（P0，依賴全部）

- [x] 遵循 DESIGN.md Motion，修正實際重現的 layout jump、動畫衝突、背景過場、FLIP與快速切換；reduced-motion關閉位移/裝飾動畫。
- [ ] Playwright MCP 覆核320/375/390/768/1024/1280/1440、200%文字、手機鍵盤、safe area、觸控與桌面鍵盤；必要時實體手機驗證。
- [x] 跑 npm run lint、npm run build、npm test、node --test tests/ai-import-worker.check.mjs、node --test tests/guide-flow.check.mjs；確認 PWA、invite、重新整理、保存、同步衝突、AI、匯出、預算、舊 Hanoi 路由。
- [ ] 效能：背景<=100KB（提案40KB），縮圖lazy、固定比例，三次冷載入 median LCP 退化<=10%或200ms取較寬、CLS<=0.1；無持續重繪。
- [x] Code review：資料、權限、手勢 root、布局/focus、CSS scope、dead code、依賴、授權、長資料；requesting-code-review 未安裝時採人工或獨立審查替代，修正後重驗。
- [x] 更新 UI Guide 及實作後設計規範、前後圖、驗收結果。僅在使用者確認並授權正式發版時提交、推送、部署。確認 workflow 成功及正式站實際載入。

## 4. 驗收矩陣

| ID | 驗收標準 | 測試方法 |
|---|---|---|
| DS-01 | 全域 tokens 一致，主要及次要畫面無舊藍色或大分類色塊殘留；危險/警告仍可辨識 | 截圖與CSS審查 |
| DS-02 | 背景與UI分離、長頁/離線/失敗有實色底、全球目的地正常 | 非山林城市、長清單、offline/block image |
| DS-03 | 主文字4.5:1、非文字控制3:1、操作至少44×44、focus與aria-label | 合成背景對比、鍵盤、尺寸 |
| HOME-01 | 進行中置頂、排序及收藏去重、缺圖、日期與各管理動作 | 固定日期、0/1/20+ trip、emulator |
| AUTH-01 | Google登入登出、取消失敗、權限、邀請回跳、未配置fallback | Emulator、測試OAuth |
| DAY-01 | 無彩色卡片、連續軸線、短/長項目/特殊類別/資料正確，無溢出 | 320/390/768/1440、200% zoom、40筆 |
| DAY-02 | Day切換跟手、反向、邊界、日期始終同格式 | pointer/CDP、多frame |
| STOP-01 | 單/雙擊、長按、垂直捲動與左右滑不衝突 | touch/mouse/pointercancel/快速操作 |
| STOP-02 | 顯式刪除及7秒復原、原ID及索引、順序持久化、共編衝突 | reload、雙client |
| GUIDE-01 | 分類/搜尋/缺圖/新增編輯刪除/跳轉/照片來源 | 長名、mobile/desktop |
| AI-01 | 真實quota、unknown/loading/429/error/cache與AI-only匯入 | mock headers/Worker、無額外請求 |
| AI-02 | Google Maps安排、批次研究、外部補查及照片 | 既有API/fixture |
| DIALOG-01 | 全浮層開關、焦點、欄位及取消確認；鍵盤不過滾穿透 | mobile/desktop實際操作 |
| MORE-01 | 依權限顯示、兩種匯出選項、檔內容一致、PDF排除背景 | role matrix/download/print media |
| MOTION-01 | 快速操作不中斷、無閃爍、reduced-motion正常 | 多frame/快速連點 |
| LEGACY-01 | PWA/預算/邀請/舊Hanoi路由及離線 | npm test、回歸 |
| PERF-01 | 背景及首屏符合預算，無持續重繪與明顯布局偏移 | 3次冷載入/Resource Timing/CLS |
| RELEASE-01 | 確認後才實作、核准部署後確認版本 | git/Actions/正式站 |

## 5. 技術風險

| 風險 | 解法 |
|---|---|
| 背景裁切使文字難以讀取 | 獨立高不透明霧罩、實際合成對比、長頁實色 |
| Cardless 重排影響 gesture/FLIP | stable data-motion-id、保留 row/ref/actionWidth；測 pointer lifecycle |
| 軸線/照片在刪除重排時跳動 | 固定比例及行內 marker，沿用 FLIP/animateRemoval |
| 手機鍵盤擋住確認、scroll穿透 | native dialog、原 body lock、單 scroll region、safe area、visualViewport |
| 玻璃 blur 過重與動畫卡頓 | 高 opacity、有界限 shadow、transform/opacity、靜態背景 |
| 中文字體太大或越南文缺字 | 系統fallback優先，確認授權、字元覆蓋、WOFF2與CLS |
| 舊 CSS 相互覆蓋或 print/legacy 退化 | scope token、舊alias、逐路由驗證 |
| 觸及資料儲存/權限/同步 | 保留回呼與 API、不改 schema，雙 client 驗證 |
| 背景或菜色被誤當實景 | 原創背景只作主題；實際照片和示意/來源區分 |
| 正式網路或 OAuth 無法存取 | Emulator 驗證，重試公開路徑，限制明記 |

預估約6–10工程日，依實際響應式和手勢迭代調整。Phase 3 核心可在共用基礎完成後優先確認；Phase 4 與 Phase 3 可各自驗收，Phase 5/6 統整一致性。

## 6. 本階段完成紀錄

- [x] Playwright MCP 本機手機與桌面實際操作及截圖。
- [x] Design MCP 搜尋與真實產品畫面研究。
- [x] Design System、全站版面、Motion、responsive 規範。
- [x] 原創背景與6頁高擬真預覽（HTML/PNG）。
- [x] 檔案範圍、依賴、階段、驗收矩陣及風險。
- [x] Chrome確認六張390×844完整顯示及自我審查。
- [x] 使用者確認後進入正式實作。

正式網站首次開啟 ERR_CONNECTION_RESET，重試已確認390與1280px登入頁正常且無橫向溢出；需登入的現況功能使用同 repo 本機版本，未寫入正式資料。requesting-code-review Skill 目前未安裝，採自我審查替代。本輪沒有正式實作、真實OAuth/API、實體手機驗證或部署。


### 補充視覺需求（Phase 3）

- [x] 行程縮圖使用 CSS mask 交集柔化四周，保留中央圖像清晰與可操作區；驗證桌面、手機及不支援 mask 的一般圓角 fallback，保留照片來源及可讀性。

## 7. 實作進度紀錄（本 Session）

- [x] 主要程式碼：新增 src/styles/theme.css、public/images/misty-forest.webp 與背景授權紀錄；共用綠系語意 token、表單、導航、浮層、提示、首頁、登入、無卡片時間軸、縮圖霧化、資料網格及舊功能樣式。
- [x] 保留原 API、schema、資料與手勢事件；調整 TimelineStop 的時間欄位呈現及摘要文字，背景獨立。
- [x] 第一輪 npm run build / lint / npm test（28/28）/ worker（2/2）/ guide-flow（1/1）通過。
- [x] Playwright MCP 操作本機測試帳號的登入、首頁、帳戶選單、AI Import、行程、日期選擇、Activity Editor、Day Settings、More、Trip Settings、AI Scheduler、資料頁、地點詳情與編輯，擷取390與1280px畫面。
- [x] requesting-code-review 獨立審查發現桌面登入欄位、帳號文字對比、無動作列保留空欄、桌面時間軸配置問題。已修正，最終驗證通過。
- [x] 最終 responsive / 回歸測試（320/390/768/1280/1440、40筆、長文字、空日期、雙向日期滑動、桌面跨日及 print media、reduced motion）；正式站部署另列。
- [ ] 真實 Google OAuth、實體手機及真實 AI API 回應若環境不具備，於報告明確註記未驗證。

重要技術決策：使用 existing CSS 的藍色色值替換成語意 token，原語意危險色保留；背景自然霧層與真實地點影像分開呈現；原資料流、違規/權限機制不修改。桌面時間軸左右欄依同一 day swipe track 配置。縮圖使用 mask-composite，保留一般圓角 fallback。

### 最終驗收紀錄

- 第二輪 npm test 28/28、Worker 2/2、guide-flow 1/1、lint通過。追加桌面 print-only media 限制之後，以 Playwright 驗證桌面滑動日期、列印內容顯示、列印區 block layout 及 reduced-motion。
- 長文字與40筆東京行程以320、390、768、1280、1440px檢查，scrollWidth 等於 viewport；空白日期與快速左右滑動正常，日期預覽未出現西元字串。
- 兩輪獨立 requesting-code-review：已處理桌面登入、帳號文字對比、無操作列、桌面構圖，以及列印媒體範圍問題。原資料、API與權限程式未變。
- 最終實際截圖：手機、桌面（歷史截圖保留於 Git）。UI Guide 已同步更新。
- 40KB背景及建置產物確認。未取得前版同環境三次 LCP 基準、實體手機或實際 Google/OAuth、真實 AI API 回應，相關驗收保留待驗，未聲稱完整通過。正式站部署結果另附。

### 正式部署

- [x] 程式版本 fd85d53 已推送 main；GitHub Actions build / deploy 成功：https://github.com/zane82128/hanoi-2027/actions/runs/51056935590
- [x] Playwright MCP 正式站 390、768、1440px 登入及公開行程、日期切換（1月2日週六至1月3日週日）、資料頁實際載入成功。三種尺寸均無橫向溢出；新背景 HTTP 載入成功，40534 bytes。
- 正式站僅進行唯讀操作。真實 OAuth、AI API、實體手機及 LCP 比較仍待驗。


## 8. 歷史紀錄：B+C 首頁及 A 透明導覽

- [x] 已實作 B+C 首頁及行程、資料、更多共用完全透明導覽；首頁後續已由第 10 節主旅程儀表板取代。保留資料、API、排序、權限、手勢及手機底部導覽。
- [x] 最終 npm run build、lint、npm test 28/28、AI worker 2/2、guide-flow 1/1 通過；原 Firebase chunk 大於 500KB 警告仍存在。
- 實際畫面：歷史首頁、行程及資料截圖（保留於 Git）。


- [x] 追加驗證單一進行中且無照片旅程、30筆行程、scrollY 700 手機固定底部和桌面 sticky 頁籤、更多功能與 reduced-motion；修正無圖示重疊，保留長主圖標題的背景對比。


- [x] 首頁日期區間精簡重複年份，天數不拆行；實際 Playwright 320/390/768/1440 重驗，lint/build 通過。


### 沉浸式首頁正式部署

- [x] 程式版本 d00d4c8，GitHub Actions build 與 deploy 均成功：https://github.com/zane82128/hanoi-2027/actions/runs/51073638660
- [x] Playwright MCP 正式站 390、768、1440px：新 CSS index-B0tv2kvN.css、線條 Logo、透明首頁及行程 header、置中旅程標題、透明返回按鈕、1月3日週日日期切換、資料與更多匯出選單，無橫向溢出。
- [x] 最新版 npm test 28/28、lint、build 通過。正式站以公開旅程唯讀驗證；登入後首頁使用本機 Firebase demo，真實 OAuth/AI 及實體手機未重驗。
- 本輪使用 requesting-code-review、verification-before-completion、review-animations、mobile-app-design 指引，以及 Playwright MCP。frontend-design 與 ui-ux-pro-max 未出現在當前可用 Skill 清單；沿用已確認的既有設計規範與預覽。


## 9. 效能優先與首頁還原（2026-12-23）

- [x] 正式站 Playwright MCP Resource Timing，390px 冷啟動登入畫面約1995ms（另有500ms採樣等待），TTFB 500ms、DCL 1095ms、LCP 1856ms；公開旅程暖啟動約2026ms、TTFB 97ms、DCL 124ms，Firestore channel 開始於207ms、旅程圖片於1583ms開始。單次採樣不能當統計基準。
- [x] 初次下載 JS 350KB（傳輸）約1.15MB 解壓後；最大 Firestore chunk 591KB、傳輸179KB，CSS 21KB傳輸、背景40KB；本次無外部中文字體資源（document.fonts 無下載字體）。既有 WebP 封面 28–272KB；未更換真實地點照片。已確認首次冷載入一筆50ms long task，暖載入無 long task；未建立 GPU mask/blur 的獨立量化基準。
- [x] 以先前正式站重現：返回首頁再進入同旅程，loader 2173/382/267ms；內部資料頁與日期切換沒有 loader。原因為卸載元件、重新建立訂閱、等待 server snapshot。保留工作階段的首頁訂閱及最近旅程的即時訂閱；自己的旅程可從已確認的 owner query snapshot 直接初始化，並繼續伺服器訂閱，拒絕 pending writes 和 Firebase cache 初始資料；換帳號與失效時清除狀態。未變更 Firestore rules 或 API。
- [x] Auth SDK 初始化與 Firestore SDK 下載並行，登入驗證不必等待 Firestore 模組；Service Worker 預快取已雜湊 bundle 使用正常 HTTP cache，其他非雜湊資源繼續 reload。PWA 離線 shell 測試通過。
- [x] 首頁主圖全寬、柔化霧邊、降低深色遮罩、加大單旅程封面、縮小圖片來源圖示但保留44px觸控區；320/390/768/1440px 五筆旅程無橫向溢出。viewport-fit=cover、色彩一致的 theme-color/manifest、頂部安全區；系統 status bar 實際控制依平台。
- [x] 本機 Firebase demo 已登入重載 347ms（單次），換帳號未顯示舊資料、私人旅程拒絕；三次首頁與旅程往返無載入提示。新 regression test `tests/route-loading.check.mjs` 通過；Playwright MCP 測試了新增入口、更多、兩向日期切換及資料。28個既有 Playwright 測試、AI Worker 2/2、Guide Flow 1/1、lint/build 通過。
- [x] requesting-code-review 指出帳戶切換、訂閱失效、pending write 和安全區風險，已處理並使用測試驗證。
- [x] 正式站新版本效能與部署確認。

實際頁面：歷史手機及桌面首頁截圖（保留於 Git）。量測用公開旅程與本機 demo；正式帳號 OAuth、實體手機安全區及 GPU 渲染效能仍待實機驗證。

### 正式站驗證（082fed9）

- GitHub Actions build / deploy 成功：https://github.com/zane82128/hanoi-2027/actions/runs/51130099803
- 同一 Playwright MCP 腳本，390px，新版冷載入登入約1812ms、LCP 1396ms、DCL 963ms、TTFB 491ms；無 long task。公開旅程暖載入單次約2504ms，Firestore channel 有多次等待（227/934/1099ms），故不能宣稱首次直接開啟旅程變快。
- 正式公開旅程返回首頁再開啟三次，內容出現時間25/27/16ms，均未產生 loader，原本約2173/382/267ms loader；既有過場結束約280ms。資料/日期切換仍無 loader。首次測試連線重置，重試通過。
- 最新 npm test 28/28、route-loading 1/1、lint/build 通過；實體手機、真實登入帳號與 GPU 仍需實機量測。


## 10. 首頁主旅程儀表板

- [x] `Planner.tsx`：首頁上方操作 slot，`TripList.tsx` 以 portal 保留原新增/AI 回呼與面板。
- [x] 依當地時間問候及日期；沿用原旅程排序、主旅程條件、出發倒數及進行中狀態。其他旅程四類分組，空類別不渲染。
- [x] `theme.css` 清晰圓角主圖、局部深綠漸層、大標題、倒數膠囊、箭頭及暖霧白精簡列表。保留照片來源、更多操作和無照片綠色 fallback。
- [x] Playwright MCP 本機 demo 320/390/768/1440px 五筆旅程無橫向溢出；單一進行中無照片及長名稱、更多（含桌面主圖）、新增、AI 面板、日期切換、資料及更多均操作通過。修正長標題空間、圖示對比及選單堆疊。
- [x] 最新 npm test 28/28、lint/build、route-loading 1/1、AI worker 2/2、guide-flow 1/1 通過。維持原權限、資料與即時訂閱，未新增套件。獨立 Code Review 已處理發現事項。
- [x] 正式部署及公開網站確認。

實際 demo 截圖：[手機](featured-dashboard-mobile.png)、[桌面](featured-dashboard-desktop.png)、[單一](featured-dashboard-single.png)。正式帳號首頁無法以真實 Google 登入測試；採 Firebase demo 驗證。照片沿用實際素材，因此和示意圖的構圖色澤會因旅程照片不同。

- 補充 demo 驗證空首頁及僅有已結束/待安排行程，正確分組且沒有主封面。
- 正式版本 c7dac99：GitHub Actions build/deploy 成功 https://github.com/zane82128/hanoi-2027/actions/runs/51267947982。Playwright MCP 390/768/1440px 確認新版 CSS/JS、公開旅程往返無 loader、無溢出。


## 11. 文件整理（2026-12-23）

- UI Guide 使用現行 c7dac99 本機實際瀏覽器畫面，更新 16 個頁面及操作區、8 個分類與 9 頁 PDF。舊設計圖片和過時原型移除；歷史已追蹤檔案可由清理前版本 [878eeb6](https://github.com/zane82128/hanoi-2027/tree/878eeb6/docs) 查閱。
- 現行導覽入口：[文件索引](../README.md)。

## 12. Date Picker 整天拖曳排序（2026-12-23）

- [x] 日期選擇改為置中對話框：Day、日期、標題、縮圖、選取標記，保留選日功能；唯讀者隱藏拖曳圖示。
- [x] `TripDays.tsx`：六點抓取、指標捕獲、垂直排序、選擇與 Escape 取消、鍵盤上下移動、長列表邊緣捲動、拖曳插入線、背景捲動鎖定、圖片 fallback。沿用 `useListMotion` 與 motion tokens；reduced motion 保留直接操作。
- [x] `Planner.tsx`：依 ID 完整重排行程日、optimistic order、原 transaction 自動儲存、失敗復原、版本檢查與 7 秒限時復原。已有草稿請先儲存；避免意外儲存其他修改。原當日設定移動功能保留。
- [x] Playwright MCP 測試 320/390/768/1440px 無溢出，實際操作交換 1/2 和 1/3、復原、關閉，並擷取三個狀態。獨立 code review 修正拖曳焦點、舊 FLIP 動畫中斷、抓取圖示對齊及頂部剪裁。
- [x] `tests/day-order.check.mjs` 驗證 mouse、touch、鍵盤、取消、復原、離線失敗復原、自動捲動、重載後排序及唯讀訪客。完整 Day 物件不變。既有 28 個 Playwright、route-loading、AI Worker、guide-flow、lint/build 通過。
- [x] UI Guide 18 個介面、9 分類、10 頁 PDF，新增日期排序拖曳與完成畫面。
- [x] 正式部署及唯讀驗證。

- [x] 正式部署 8cfbc6e，GitHub Actions 成功：https://github.com/zane82128/hanoi-2027/actions/runs/51276244786
- [x] 正式網站 Playwright MCP 390/768/1440px：新版日期視窗、六天資料、單一選取標記、訪客無排序控制、日期切換正確、無橫向溢出。寫入、離線復原及版本衝突使用本機 Firebase emulator 驗證。

## 13. 旅伴管理（2026-12-23）
- [x] Firestore 成員、邀請、活動、在線狀態集合與安全規則；私人旅程可供指定成員存取，明確成員權限優先於舊公開編輯權限。保留既有公開連結行為。一次性邀請 7 天有效，可指定 Google 電子郵件，接受時原子寫入成員與加入活動。
- [x] `TripMembers.tsx` 與 `tripCompanions.ts`／CSS：頭像群組、成員角色、邀請、撤銷、活動紀錄、加入邀請頁；30 秒心跳、90 秒在線判定。舊連結的非成員不加入旅伴名單及在線狀態；要完整撤銷存取須使用私人分享權限。限定電子郵件邀請由建立者複製連結傳送。
- [x] `Planner.tsx` 訂閱伺服器確認成員權限、撤銷私人旅程存取；`TripList.tsx` 合併加入旅程與收藏；`trips.ts` 行程寫入與 actor/revision 活動紀錄同一 transaction。明確成員強制原子活動紀錄，舊版建立者及公開連結客戶端保留規則相容性。歷史修改內容摘要由客戶端產生，Google 身分及 revision/time 由規則驗證。
- [x] `tests/companions.check.mjs` 三帳號真實 Emulator 驗證：建立者、編輯者、唯讀者；邀請接受、共編、成員登入首頁、活動紀錄、權限變更與撤銷、繞過活動寫入拒絕、重用邀請拒絕、錯誤 email 拒絕。既有 28 Playwright、日期排序、route-loading、guide-flow、AI worker、lint/build 通過。
- [x] Playwright MCP 320/390/768/1440px 實際瀏覽與操作邀請、成員、活動視窗，無溢出；接受邀請亦實測。UI Guide 22 個截圖、11 分類、12 頁 PDF。
- [x] 正式 Firebase `brohonaitrip` Firestore rules 編譯成功並發布。
- [x] 正式網站部署 a0256fb，GitHub Pages build/deploy 成功：https://github.com/zane82128/hanoi-2027/actions/runs/51291944400。Playwright MCP 390/768/1440px 正式站驗證邀請登入入口、公開旅程六個日期可正常操作、訪客不可查看旅伴名單、無版面溢出。真實 Google 登入及正式旅程寫入未進行，三帳號資料寫入均於 Emulator 測試。

## 14. 旅程分帳（2026-12-23）
- 詳細已確認的資料表、四介面與分階段測試見 [分帳功能實作計畫](../prototype/分帳功能-實作計畫.md)。`tripSplit` 獨立帳本、虛擬成員、記帳鎖匯率、整數分攤、私有收據、付款結清與復原。
- [x] 五階段 main 本機 commits，逐階段 build。40/40 Playwright，lint/build，Emulator 三分帳測試及既有回歸皆通過。Playwright MCP 四尺寸、四介面實際截圖及 UI Guide（26 畫面、14 頁 PDF）。
- [ ] Firebase rules 與正式 Pages 部署及唯讀驗證。


### 分享與權限雙連結
四階段完成具名成員及唯讀公開 projection、獨立查看與編輯 token、設定及加入通知。測試環境驗證 320/390/768/1440px、角色撤銷、重設、重入、跨旅程投影隔離、通知去重與舊加入事件隔離，以及既有分帳、AI、日期排序與 PWA。正式部署結果詳見 docs/handoffs/current-task.md。

正式切換完成：GitHub Pages run 51365688900 success，前端 0a2ccc7；Firestore 最終 rules 已發布。正式兩旅程遷移完成，二次 dry-run 無舊格式殘留，正式瀏覽器兩匿名查看連結與刷新正常、直接匿名 root/settings/edit token 拒絕。
