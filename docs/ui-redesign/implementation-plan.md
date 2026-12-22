# 網站 UI/UX 優化與重新設計 Implementation Plan

> 2026-12-22，提案待確認。核取方塊供後續實作追蹤。本階段僅研究與規劃。

**目標**：降低五個指定介面的文字負擔，以攝影、繁中文字體及資訊層級建立一致的成熟旅遊產品。

**架構**：沿用 React 19、TypeScript、Vite、Firebase、Cloudflare Worker、Lucide、現有 CSS 與 Motion System。局部調整呈現層，保留資料流、路由、權限、儲存與 PWA。

## 1. 現況與驗證

![Playwright MCP 實際操作基準畫面](baseline.jpg)

以本機 Vite 4187、Firebase Emulator 8080/9099、示範 HANOI 2027、TOKYO 2027 操作。Codex MCP 清單未直接註冊 Playwright，已使用本機既有快取 Playwright MCP CLI，經 JSON-RPC browser_run_code_unsafe 操作 Chrome，無新增安裝。390×844、1280×900 兩尺寸實際開啟首頁、AI Import、輸入文字、進入旅程、雙擊開啟 Activity Editor、取消、展開 More Menu 及左右拖動 Activity Card，擷取畫面和 DOM。兩尺寸匯入容器未出現頁面水平溢出。登入頁已在手機截圖。滑動使用滑鼠 pointer，實體觸控、桌面登入、排序持久化、真實 Google OAuth、Groq 成功與失敗回應及刪除未於本次基準測試驗證，列入後續驗收。正式旅程未被修改。

| 元件 | 實際觀察 | 問題 |
|---|---|---|
| Trip Dashboard / Login Page | 深藍 Header、淺藍背景、重複標題、兩個文字按鈕、同尺寸無封面旅程卡；登入僅小面板 | 缺品牌焦點，旅程辨識度低 |
| AI Import | 初次顯示 Groq 每分鐘 Token 餘額、共用額度會在 Groq 回應後顯示；已有條件式 progress | 技術文字太多，無百分比 |
| Activity Card | 右拖露出地圖，左拖露出編輯與刪除 | 右側編輯動作重複；應保留地圖 |
| Activity Editor | 雙擊可開置中 dialog，傳統縱向表單及下方操作 | 分組與層級弱 |
| More Menu | 手機底部 popover、桌面頂部 popover，分享、兩種匯出、目的地、權限、AI、設定 | 功能零散，長文字增加負擔 |

### 架構及資料

- Planner.tsx 管理 AccountMenu、TripRoute、TripWorkspace、頁籤、權限、草稿、儲存、分享、匯出。TripList.tsx 管理 auth、建立、刪除、收藏、排序；tripStatus/compareTrips 使用進行中優先、未來由近至遠、已結束由近至遠。TripCard 三點選單含分享、旅程設定、刪除或取消收藏。
- AiTripImport.tsx 管理6000字輸入、AI/local fallback、預覽、警告、快取、建立旅程；src/services/aiImport.ts 的 TokenQuota 有 limit、remaining、receivedAt，requestAI 驗證 X-AI-Token-Limit / Remaining；worker/index.mjs 轉傳 Groq header。首次開啟無額度 API，共用額度會被其他人消耗。
- TripDays.tsx 的 TimelineStop、DayEditor、StopEditorDialog、EditDialog、DaySwipeStage 管理手勢及編輯。src/shared/gestures.ts actionWidth=76、gestureSlop=10；雙擊240ms、長按350ms、回彈門檻35px。removeStop 有自動儲存、7秒復原最近一筆。原編輯視窗有刪除確認。
- TripToolbarMenu.tsx 使用 details/summary、外部點擊關閉、Escape 回焦；Planner.runExport 關閉選單再操作。tripExport.ts 下載文字，window.print() 列印 PDF。
- src/styles/styles.css 全域設計、plannerLayout.css、tripDays.css 局部樣式；motion.css、motion.ts 既有 transitionView、closeDialog、FLIP、reduced-motion。motion-fast 100、micro 160、standard 180、layout 240、modal 280、sheet 320ms。
- public/images 有帶來源的既有河內、寧平、下龍灣等 WebP；DayCover 的 dayCover() 選擇地區照片及已連結景點照片。現有 Trip 資料模型無通用封面欄位。

## 2. 設計研究

### 使用者參考圖片

附圖一的構圖以攝影作為焦點，首頁只有一個大標題，照片卡片底部集中名稱、時間和價格；詳情頁滿幅照片、大襯線標題，小型 icon/標籤與線性操作列；第三頁日期、時間、人數各自分區，重要 CTA 固定底部。暖白與不同灰度表面、單一珊瑚色操作焦點，讓內容比控制元件突出。本產品採用該層級、攝影及版面比例，依原藍色品牌轉化。附圖二的技術名稱與表單資訊權重相同，應轉成簡潔數值視覺。

### Design MCP 真實產品案例

實際呼叫 Refero 搜尋 travel upcoming trip cards/login、itinerary edit/action menu、usage progress，取得並檢視以下真實 UI 截圖。

| 案例 | 實際觀察 | 本站應用 |
|---|---|---|
| [Tripsy 旅程清單](https://images.refero.design/screenshots/149/mobile/944941fc-df1a-4fbd-9cbb-cdb3dfe3ce34.jpg) | 年份分隔、小照片、旅程名及日期分層、新增加號 | 密集旅程採縮圖列、最近旅程作焦點 |
| [Tripsy 旅程摘要](https://images.refero.design/screenshots/149/mobile/0d03920c-67c0-44d8-a4f4-3b103eaad28b.jpg) | 航班獨立區塊、住宿與行程小 icon、分組白色表面 | 編輯欄位分組，區塊大小反映重要度 |
| [Omio 空旅程](https://images.refero.design/screenshots/178/mobile/64f15c94-9da1-4d48-9ec8-1b771fd2a1da.jpg) | 插畫集中、簡短空狀態、底部 icon 導覽 | 登入與空旅程可具品牌圖像 |
| [Telegram 使用量](https://images.refero.design/screenshots/46/mobile/31bc5bff-e684-4830-9463-c580b703f7e8.jpg) | 圖表及數值突出，浮出提示補充細節 | 百分比與線性剩餘量，Token 細節隱於資訊按鈕 |
| [Telegram 操作確認](https://images.refero.design/screenshots/46/mobile/bad3a5f7-478b-417a-899a-92296b3ed8fd.jpg) | 危險動作紅色、獨立取消 | 破壞性操作分離，匯出清楚選項 |

已閱讀 brainstorming、frontend-design、ui-ux-pro-max、ui-styling、web-design-guidelines（含規則）、writing-plans、refero-design-usage、improve-animations、choreograph。ui-ux-pro-max 執行 design-system 搜尋 travel organizer editorial mobile，結果偏 Aurora 與敘事式長動畫，與工具日常使用情境不符；採用其攝影、字體層級、觸控可用性和效能原則。frontend-design 強調單一特色與必要文字；動畫技能指引採現有時間規範、交互中斷與適度的動態回饋。參考截圖只支持視覺觀察，無法推導真實產品動畫時間。

## 3. 三種設計方向

| 方案 | 構圖差異 | 視覺 | 效率 | 開發 / 維護 |
|---|---|---|---|---|
| A 旅遊誌 | 首頁一張主要旅程大封面，其餘縮圖列；登入照片與大標題；編輯平面分組 | 高、接近附圖的攝影旅遊感 | 高 | 中 / 低 |
| B 行程工作台 | 日期優先的近期清單、等寬兩欄縮圖格、窄導覽、置中登入 | 清楚但品牌情緒較弱 | 很高，尤其大量旅程 | 低至中 / 低 |
| C 圖像收藏冊 | 大小交錯的瀑布格、沉浸式照片入口、圖示操作網格 | 圖像效果強，缺圖會破壞一致性 | 中，捲動距離較長 | 高 / 中高 |

**推薦 A，以 B 的密集列表補足其他旅程。** 主旅程是視覺焦點，其他行程搜尋效率高，編輯介面仍是可靠的工具。既有照片及元件可直接重用，沒有通用封面資料也可處理。方案為待確認提案。

## 4. 設計規格

### Design Tokens

在 planner scope 宣告，避免舊 Hanoi 頁、Budget、列印與其他無關版面受全域影響。

| Token | 值 | 用途 |
|---|---|---|
| --planner-canvas | #E9EFF4 | 基底 |
| --planner-surface | #F8FAFC | 表面 |
| --planner-raised | #FFFFFF | 浮層與輸入 |
| --planner-ink | #18344F | 主文字 |
| --planner-muted | #52687B | 日期副資訊 |
| --planner-action | #285C87 | CTA、焦點 |
| --planner-border | #C9D7E2 | 分隔 |
| --planner-active | #B08A38 | 進行中金色外框 |
| --planner-danger | #A93639 | 危險動作 |

保留現有行程類別色。間距 4/8/12/16/20/24/32px、行動圖示觸控區 >=44px、主要按鈕48px，照片弧度16px、表單12px、dialog20px。mobile 外距16–20px、tablet24px、desktop32px。一般文字 AA 4.5:1、控制與可見焦點3:1，狀態同時用文字/icon，不能只靠顏色。

### Typography System

- 大標題30–34px/1.25/600、旅程標題24–28px/1.2，使用 Noto Serif TC fallback、英數 Georgia，保留旅遊誌感。
- dialog/普通標題22px/1.35/700、卡片17–19px/1.4/650。
- Noto Sans TC、Microsoft JhengHei、system-ui 作正文與表單，16px/1.55/400–500；標籤13–14px/1.45/600，輔助13px/1.45。
- 日期時間百分比 tabular-nums，檢驗 CJK、越南文、長旅程名、320px及200%放大。
- 先用現有系統 fallback 比較 Windows/Android/iOS；需要更一致字體才評估 Noto Serif TC/Sans TC，確認 OFL 授權、WOFF2 子集、unicode-range、font-display:swap、fallback metrics。無必要新增字體或套件；新增首屏關鍵資源壓縮目標 <=100KB。字體來源授權及實際載入效能於實作時驗證。

### 4.1 Trip Dashboard / Login Page

    [品牌 icon]                         [頭像]
    我的旅程                   [AI ✨] [＋]
    ┌──────────────────────────────────┐
    │          主要旅程實景封面          │
    │          HANOI 2027           […] │
    └──────────────────────────────────┘
    1月2日–1月7日 / 6天      距出發11天
    其他旅程
    [縮圖] TOKYO 2027                  […]
           3月15日–3月16日 / 2天

    登入
    [品牌 icon]
    [            旅行照片                ]
    我的旅程
    用 Google 登入，開始規劃。
    [ G           使用 Google 登入       ]

- Header 改淺色表面，保留品牌 icon、帳號頭像；只一個主標題。新增使用 plus icon（aria-label 新增旅程），AI 使用短 AI+Sparkles，主要操作清楚。仍沿用互斥 create/import panel state。
- 進行中的旅程金色細框及「旅程進行中 · Day x/y」，若無則下一趟旅程主卡；全過去則正常密集列表。保持 compareTrips 排序、收藏合併去重。
- 主卡照片16:9，其他縮圖76–88px、卡片高約92–108px；>=768px 主卡/列表並列或雙欄，>=1200px最大內容寬1120px。點卡片進入旅程，三點選單在 anchor 外，保留所有動作及權限。
- 使用已有相關地點 imageUrl 或已授權的地區圖，延用 dayCover 選擇策略，餐點示意不可當城市封面；缺圖或失效採 Compass/CalendarDays 藍底圖形。保留 photoCredit/來源、首張 eager、其餘 lazy、固定 aspect-ratio。無需新增資料欄位、Google Photos API 或 AI 查圖。
- 登入採一張已有授權旅遊照片、簡短標題與明確 Google CTA；桌面左右分欄。保留 authBusy、登入錯誤、未配置、無權限、空旅程、載入以及既有 Hanoi fallback；Google 登入及回跳路由不改。

### 4.2 AI Import

    AI 匯入行程                         [×]
    AI 額度                        75% ⓘ
    ━━━━━━━━━━━━━━━━━━━━━──────────────
    旅遊筆記
    ┌──────────────────────────────────┐
    │ 例如：1/2 09:30 還劍湖           │
    │                                  │
    └──────────────────────────────────┘
    請移除訂位代碼等私人資料      0/6000
    [ ✨ AI 整理                        ]

- 75% 僅為示意，runtime 使用實際 remaining/limit*100，floor 整數、>0且<1顯示「<1%」，progress max=limit value=remaining。資訊按鈕 touch/click/keyboard 開關，顯示 remaining/limit、共用 Groq 額度、上次回應時間；progress 有 accessible name。
- 未取得顯示「待取得」與空 track；請求中無快照「取得中…」；有快照標更新中；合法 header 更新；<20% 顯示額度偏低，0 顯示額度不足與稍後重試提示；429 無 header 顯示暫時限流；網路/非法 header 顯示無法取得或明確標「上次回應」的歷史值。禁止把 unknown 當0、假定定時回滿、輪詢或額外呼叫 Groq。
- 保持 API、Token 解析、快取及限流。移除手動免 AI 整理入口與限流時自動轉為本機整理的流程；AI 失敗時保留原始輸入、顯示原因及可重試狀態，遵守 Retry-After；百分比僅提示，不額外封鎖 AI。相同輸入 cache 命中不代表新額度；若需要應在 requestAI optional meta callback 傳達 header 是否有效，不更改 API 合約。保留目前 session 的 quota 快照與 stamp。
- 計數移至輸入下緣，僅保留 AI 整理 CTA；隱私提示仍在送出前可見。保留預覽 title/destination/startDate、DayEditor、警告、返回與建立、6000字限制、收起保留輸入。關閉 icon 由 TripList 既有 panel state 控制。

### 4.3 Activity Card

    [地圖] ← 右拖 → [彩色卡片]
    [彩色卡片] ← 左拖 → [🗑 刪除]

- 真實操作確認左拖露出右側編輯與刪除。移除 gesture-edit 分支，rightWidth 由152變76px，保留左側地圖、非 direct 的移動/複製、雙擊編輯、詳細資料中的編輯入口及非 direct 的 Pencil。
- 既有 actionWidth、gestureSlop、35px 門檻不變，指標移動直接 translate，釋放240ms ease-out 回到0或±76px，反向拖可中斷。不得 full swipe 自動刪除。
- 顯式點擊刪除才走 DayEditor.removeStop；7秒復原、原位置/ID、既有儲存管道、編輯視窗中已有確認保留。現行復原最近一筆，連續刪除須測清楚，必要時保留確認防誤刪。
- touch-action pan-y pinch-zoom；>10px 判方向並取消 hold/tap。long press 350ms 後排序取消 swipe；排序、原單/雙擊、垂直頁面、封面換日分離。pointercancel、capture loss、多指、快反向拖須回復狀態。唯讀無刪除。鍵盤透過詳情編輯、編輯視窗上下箭頭與刪除。

### 4.4 Activity Editor

    ┌──────────────────────────────────┐
    │ 編輯行程                    [×]  │
    │ [類別 icon] 項目名稱              │
    │ 時間 [06:30]      類別 [交通 ▾] │
    │ ──────────────────────────────── │
    │ 地點資料 [已連結地點 ▾]      [+] │
    │ 地點 [桃園機場]                  │
    │ 備註 [                        ] │
    │ ──────────────────────────────── │
    │ [移動日期] [複製] [↑] [↓] [🗑] │
    │              [取消]  [完成]      │
    └──────────────────────────────────┘

- 延用浮動居中 native dialog，符合先前偏好；mobile width calc(100% - 24px)、max-height 90dvh、desktop max-width560px、padding20/24px。sticky header/footer，中間表單單獨 scroll，鍵盤 safe-area 檢查。所有欄位一次可編輯。
- 名稱整行；時間與類別兩欄，320px或放大單欄。時間仍是自由文字，支援 09:15–11:35、上午、傍晚、未定，禁止狹窄 type=time 破壞舊資料。日期由原移動日期選擇。
- 地點 select、既有 placeId、解除連結回填文字、文字地點、新增/編輯地點、備註都保留；名稱120、時間60、地點160、備註600、maxTripPlaces、每一天40筆限制不變。
- 移動、複製、上下、刪除為次要工具列；icon 有 accessible name，移動日期留短標籤。刪除紅色與完成至少12px間隔；取消/完成明確 CTA。保留各 callback、未確認修改退出訊息、錯誤與衝突。
- 沿用 EditDialog 的 body lock/scroll restore、showModal/closeDialog、focus return；scale .97→1 和 translateY 7→0，enter280ms、exit180–240ms；reduced motion 即時。測鍵盤與快速開關。

### 4.5 More Menu

    更多                                [×]
    [分享 ↗]                [匯出 ⤓]
    [         AI 安排地點 ✨          ]
    [設定 ⚙]               [收藏 ♡]
    ───────────────────────────────────
    🔒 私人 / 持連結可查看或共編

    [←] 匯出                           [×]
    [FileText] 下載純文字
    [Printer]  列印或另存 PDF

- 手機底部工具 panel，desktop 保留 anchor popover。主要工具採2欄可變大小 grid，AI 可跨欄；分享、匯出、設定、收藏用 icon+短標籤，權限以明確短文呈現。
- 保留分享連結與 clipboard 失敗 fallback、private 禁止分享、isEditing && aiImportEnabled、owner 設定、非 owner 收藏、原 Hanoi 專屬旅遊資料入口與目的地（可放旅程設定摘要）。保留原所有權限條件。
- 匯出入口進入同一容器的子頁，有返回/關閉，保持 downloadTrip(shown)、window.print() 及列印草稿語意。關閉 overlay、恢復焦點後執行匯出。
- TripToolbarMenu 亦供首頁卡片使用，保持其原行為。TripWorkspace 使用受控 variant 或新增局部 TripMoreMenu；不巢狀 details 同時開兩層 modal。More 退出後再進 AI/Trip Settings。
- Sheet 320ms、exit240ms；popover180ms 依 trigger origin；子頁180ms 短距12px滑動，返回反向，連續操作中斷，reduce motion 無滑動。

## 5. 修改檔案

| 檔案 | 職責 |
|---|---|
| src/features/trips/TripList.tsx | 首頁/登入、卡片版面及控制列 |
| src/features/trips/tripCover.ts（必要時新增） | 共用既有 DayCover 圖片來源選擇 |
| src/features/trips/Planner.tsx | Header、More 功能及既有回呼 |
| src/features/trips/TripToolbarMenu.tsx | 保留原三點選單，workspace variant |
| src/features/trips/TripMoreMenu.tsx（可選） | More Menu 及匯出子頁呈現 |
| src/features/ai/AiTripImport.tsx | quota 顯示與狀態、輸入預覽佈局、移除免 AI 按鈕及自動本機 fallback |
| src/services/aiImport.ts | 如需辨識缺 header，optional 回應 meta，保留 API |
| src/features/trips/TripDays.tsx | TimelineStop、StopEditorDialog |
| src/shared/gestures.ts | 有重現衝突才修改 |
| src/shared/components.tsx | 真正重複的 icon button / info popover 才抽取 |
| src/styles/styles.css、src/features/trips/plannerLayout.css、tripDays.css | 局部 tokens、響應式風格 |
| src/styles/motion.css、src/shared/motion.ts | 重用 motion、移除 gesture-edit CSS、改善實際動畫問題 |
| tests/trip.spec.ts、tests/ai-import-worker.check.mjs | 重用測試基礎、增加具體回歸案例 |

## 6. 實作順序

### Phase 0 基準、設計系統（P0，約0.5–1日）

- [ ] 建立 emulator fixture，進行中、未來、過去、無日期、收藏、私人、共編、唯讀、空旅程、破圖、長標題。
- [ ] 保存320/390/768/1280基準截圖、可見 UI 文字數與效能。
- [ ] 建立 scoped tokens、focus-visible、共用 icon 按鈕樣式；檢查其他頁面。
- [ ] npm run build、npm run lint、Playwright 驗證。

### Phase 1 首頁、登入、AI Import（P1，約1.5–2.5日，依賴0）

- [ ] 按現有排序選 featured trip，共用圖片選擇、credit、fallback。
- [ ] 實作 dashboard、登入、空/載入/錯誤狀態及 desktop/mobile 版面。
- [ ] 驗證登入、建立、編輯/刪除/取消收藏、分享、路由、日期排序。
- [ ] quota 狀態、百分比、進度條、info popover；mock 合法/非法/缺失 header、429、network、cache。測 8000/6200 →77%、6000/8000→75%、0、100%、<1%。
- [ ] 移除 convertLocally、免 AI 按鈕及限流時 localItinerary 自動 fallback；檢查 localItinerary 是否仍有其他呼叫者，僅清除無使用的程式。測 AI 失敗後保留輸入與重試、預覽、返回、建立、快速連點與6000字限制。
- [ ] Playwright 各尺寸實際操作與截圖、修正溢出。

### Phase 2 卡片手勢與編輯視窗（P0/P1，約1.5–2日，依賴0，可獨立於1）

- [ ] 先寫左拖單一刪除行為驗收，移除 gesture-edit 及擴寬設定。
- [ ] 測右拖地圖、反向、快速拖、未到門檻、pointercancel、長按、單/雙擊、換日與垂直捲動；必要時針對重現修改共享狀態。
- [ ] 測刪除與7秒復原、順序及資料重新整理持久化、唯讀權限、AI preview 編輯。
- [ ] StopEditorDialog 欄位、工具列及 sticky footer 排版。
- [ ] 測全部既有欄位、create/update、複製、移動、上下、刪除、取消、連結/解除地點、長值。
- [ ] Playwright 實際觸控事件及滑鼠驗證 body lock、focus、modal 快速開關、鍵盤與不同高度。

### Phase 3 更多與匯出（P1，約1–1.5日，依賴0、Phase 2 dialog 規格）

- [ ] 列出原 condition 與角色矩陣；新 More Menu 與 Export subview。
- [ ] Playwright 實際下載文字、核對檔名及內容，print media 模擬和攔截 print 事件，人工確認列印 dialog。
- [ ] 驗證 AI/設定浮層接續、Share/收藏/設定、Escape/outside、回焦、快開快關與 reduced motion。
- [ ] 測 mobile sheet / desktop popover 及權限矩陣。

### Phase 4 全站回歸（P0，約1–1.5日，依賴1–3）

- [ ] npm run build、npm run lint、npm test、node tests/ai-import-worker.check.mjs、node tests/guide-flow.check.mjs（先確認 fixture 環境）。
- [ ] PWA 安裝與離線、invite link、重新整理、分享權限、共同編輯衝突、儲存、AI guide、圖片、budget、舊 Hanoi 頁。
- [ ] 以 Playwright MCP 實際操作手機、平板、桌面；記錄動畫開始/途中/結束及連續操作、console errors、效能、畫面比對，修正再跑。
- [ ] Code Review、清理不使用 CSS/事件、核對 API 呼叫與資料邏輯。
- [ ] 更新 UI Guide 相關截圖及名稱，完成結果報告；待確認實作及通過驗收後依授權發版流程部署。

總計約5–8工程日，視圖片、字型及觸控驗證而調整。

## 7. 具體驗收矩陣

| ID | 驗收 | 測試 |
|---|---|---|
| HOME-01 | 正確排序、進行中最上及金框、日期格式一致、收藏去重 | 固定時間、三種日期狀態、reload |
| HOME-02 | 0/1/20+ 旅程、破圖、長中文與越南文、任意目的地、跨年、未知日期 | 320/390/768/1280/1440、200% zoom |
| HOME-03 | Google 登入登出、取消/錯誤、無配置及權限、建立/分享/設定/刪除 | Emulator 角色與真實 OAuth 實機 |
| AI-01 | percentage 與合法 header 正確、loading/unknown/error/429/stale 不假造數字，無新增呼叫 | Playwright mock 與 worker regression |
| AI-02 | 6000字、私密資料提示、cached AI/preview、警告、返回、確認與防重複；無免 AI 入口或自動本機整理，失敗保留輸入及重試 | mock 200/422/429/network，測試建立 |
| SWIPE-01 | 右側僅76px刪除；左側地圖；禁止 full swipe 刪除，復原原ID/順序 | mouse/CDP touch、短拖、快拖、反向、reload |
| SWIPE-02 | double tap、long hold、垂直滑動、day slide 互不衝突；唯讀無編輯；可鍵盤操作 | pointercancel、capture loss、兩指、rapid |
| EDIT-01 | 所有欄位保留，非標準時間、長值、地點 link/detach，鍵盤與 footer 可見 | 320/390/768/1280、200% zoom、實體手機 |
| EDIT-02 | 新增、移動、複製、上下、刪除、取消、未儲存退出提示 | emulator、reload、雙客戶端衝突 |
| MORE-01 | 單一匯出入口，兩種格式可用，檔案內容與既有一致 | download event、內容、print media |
| MORE-02 | owner/共編/唯讀/私人/未登入/AI disabled 等權限正確 | role matrix、clipboard fallback、收藏、設定、AI |
| UX-01 | 無溢出、所有 icon action aria-label、觸控>=44px、焦點可見、Escape、AA | bounding box、roles、Tab、畫面檢查 |
| UX-02 | 首頁及 More 常駐 UI copy 較基準減少目標20%以上，排除旅程資料及必要表單標籤；主要入口容易辨識 | 同 fixture 可見文字計數及截圖 |
| MOTION-01 | micro160、menu180、layout240、modal280、sheet320ms，自然中斷，無閃爍、穿透或掉幀 | Chrome 多 frame 觀察、快速連續操作、reduce motion |
| PERF-01 | 圖片固定比例、lazy；新增首屏資源目標<=100KB，三次 median LCP 退化<=10%或200ms取較寬、CLS<=0.1 | 冷載入 Chrome performance/Resource Timing |

## 8. 技術風險

| 風險 | 解法 |
|---|---|
| quota 首次無 header、共享額度變化 | 真實回應才更新、顯示時間及未取得；禁止額外 polling 或假設回滿 |
| 429、無效 header、快取，使數據看似即時 | 快照與 loading/error 分離、合法資料驗證、原限流不改 |
| 舊 trip 無照片、外部圖片失效 | 正確地點圖片、已有來源與無圖 fallback，無遷移 |
| 長按/滑動競態與誤刪 | 單刪除區、既有7秒復原、取消 pointer、明確點擊及實際觸控驗證 |
| 手機鍵盤、scroll穿透 | 原 body lock、單一 scroll region、dvh、sticky footer、手機實測 |
| 多層選單焦點丟失、列印到 overlay | 同容器子頁、先 close 再 action，focus restore、print CSS |
| CJK font 太重或越南文缺字 | 本地 fallback；授權確認、WOFF2 subset 效能測量 |
| 全域 CSS 影響 PWA/budget/舊頁 | scoped selector、不同路由迭代驗證 |
| 同步與儲存競態 | 保留 change/apply/auto-save/conflict，兩個 emulator client 回歸 |

## 9. 提案決策

推薦 A 旅遊誌、藍灰色背景與既有類別色、已授權照片、置中編輯視窗、手機 More sheet 與桌面 anchor popover。AI 額度使用 provider 回應快照。依使用者確認，匯入統一使用 AI 整理，移除手動與自動免 AI 整理流程。這些是規劃決策，待使用者確認再開始正式實作。此階段只新增計畫與基準截圖，未修改產品程式碼或部署。
