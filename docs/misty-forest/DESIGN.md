# Misty Forest Design — 全站視覺規範

> 2026-12-22｜提案，等待使用者確認。畫面是設計示意，正式程式碼尚未修改。

[六頁靜態預覽](preview.html) · [並排圖](overview.png) · [現況稽核](current-audit.jpg) · [實作計畫](implementation-plan.md)

## 1. 設計目標

建立面向全球目的地的旅行規劃產品。山林薄霧構成品牌的環境感，行程資料的地名、日期、圖像及可操作資訊形成實際焦點。延續已選定的無卡片時間軸、日系留白與森林綠。避免以特定國家／城市綁定產品名稱、品牌背景或預設旅程。

三個設計方向在規劃時比較過：

| 方向 | 優勢 | 取捨 |
|---|---|---|
| 全幅景觀沉浸 | 氛圍最強 | 長清單與戶外閱讀較不穩定 |
| **薄霧底、自然的閱讀區（推薦）** | 圖像與資訊有明確遠近層次，可長時間使用 | 需要控制不同尺寸的背景遮罩 |
| 純白＋少量自然照片 | 效能與對比容易掌握 | 失去本次最重要的環境感 |

採用中間方案，背景只負責氛圍，城市照片及行程內容負責正確的地理資訊。六張稿都採同一種語言，依功能調整背景裁切、表面透明程度及資訊密度。

## 2. 設計研究與現況

### 使用者參考

核心示意圖的特徵為：深綠線性圖示、較大的中文明體及地名、沒有彩色項目卡片、左側連續細線、日期與照片為次級焦點；霧氣直接延伸到資訊層。首頁與登入適合更大的自然景觀，長表單、錯誤、設定及資料檢索適合接近實色的表面。延用已確認的頁面操作入口。

### Design MCP 實際案例

透過 Refero 搜尋 travel itinerary timeline、nature immersive travel destination photography、Japanese hotel editorial minimal、minimal travel trip dashboard。檢視以下實際截圖。

| 案例 | 觀察 | 採用 |
|---|---|---|
| [Trip Way 時間軸](https://images.refero.design/screenshots/235/mobile/f6cdd25a-a055-4fb7-b06e-835eaef3aecd.jpg) | 細線串接日期與地點照片，項目直接排列在背景 | 單一連續時間軸、圖示、縮圖和簡潔日期 |
| [Craft 照片選擇](https://images.refero.design/screenshots/71/mobile/0fdfe4c5-35f3-47a4-9a84-57e8f83156b5.jpg) | 不同尺寸自然照片、搜尋與白色浮層 | 資料頁的搜尋、圖片比例和一致閱讀表面 |
| [VWFNDR 攝影介面](https://images.refero.design/screenshots/320/mobile/bf2b7dc8-2ce8-4221-9fdc-e10aefec2167.jpg) | 輔助資訊安靜地排列於真實照片周圍 | 封面攝影保留呼吸空間，減少裝飾性 UI |
| [Tripsy 旅遊統計](https://images.refero.design/screenshots/149/mobile/6759de48-c724-4dd9-b0c3-fea1cb561d44.jpg) | 用字級與分區呈現幾組不同資訊 | 額度、日期、數字與旅程資訊的層級；無需採其彩色卡片 |

研究截圖提供視覺參考，未據此推定該產品的實際動畫或功能行為。ui-ux-pro-max design-system 搜尋偏向 Aurora 漸層和敘事動畫；本案保留其對比、字體、圖片最佳化與互動目標原則，選擇自然攝影、靜態背景和資訊導向排版。

### Playwright Design Audit

本機現有 Vite 4187、Firebase Demo Emulator 8080/9099。由既有 Playwright MCP CLI 經 MCP browser_run_code_unsafe 操作 Chrome，無安裝新工具。透過測試帳號建立 HANOI / TOKYO 示範旅程，手機390×844 實際操作登入狀態、首頁、帳號選單、AI Import、每日行程、日期選擇、雙擊編輯、取消、當日設定、更多、旅程設定、AI 安排、資料頁、地點詳情與編輯；1280×900 實際開啟首頁、行程和資料頁。截圖保存為 current-audit.jpg。正式網址首次開啟出現 ERR_CONNECTION_RESET，重試後390px與1280px均確認登入頁可見且無橫向溢出；需要登入的功能以同一repo的本機版本與測試帳號為依據。未對正式旅程寫入資料。真實 OAuth、AI 實際回應、刪除與共編衝突等功能的完整回歸列入實作驗收。

| 現況元件 | 已觀察問題或設計機會 |
|---|---|
| Dashboard / Login | 大封面與縮圖已存在，原藍色容器以及白色卡片使視覺仍偏管理工具；登入可見明確 CTA，但照片和面板之間斷開 |
| Itinerary / Day Cover | 彩色卡片、票券式交通群組、封面矩形與藍色背景；手機清單及桌面卡片都能顯示，但與選定的 cardless 設計不一致 |
| Guide | 搜尋分類、兩欄網格已有實際功能；可以減少卡片邊框、採更緊湊照片和排版 |
| Activity Editor / Day Settings | 置中視窗有可用的表單分組；改色與材質時保留 body lock、scroll、欄位、日期及 footer |
| Date Picker / Trip Settings / AI Scheduler | 現有底部表面及藍色選取狀態，適合共用霧面浮層及選取用色 |
| More / Account | 更多已有匯出子頁，操作集中；帳號與卡片選單存在多種浮層形式，統一 token 並保留開關行為 |
| AI Import / 研究 / Place Detail | 進度與資訊入口應延續功能，減少與網站其餘部分的藍色落差 |

## 3. Design Tokens

CSS 層級使用語意名稱，預設主題 forest。未來其他自然主題只需替換背景、照片遮罩及語意色，旅行資料和元件無需更改。這次不提供主題切換。

| Token | 值 | 用途 |
|---|---|---|
| --theme-bg | #F2F3ED | 頁面基底 |
| --theme-surface | #F8F9F3 | 實色內容表面、表單 |
| --theme-surface-muted | #E6ECE2 | 次要控制表面 |
| --theme-raised | #FCFCF8 | 浮層內輸入 |
| --theme-fog | #D6DED3 | 霧面及缺圖 |
| --theme-haze | #A2B3A2 | 非必要裝飾、分隔 |
| --theme-primary | #3E624E | CTA、選取導航 |
| --theme-secondary | #587565 | 類別圖示、軸線 |
| --theme-text | #243F35 | 主文字 |
| --theme-text-muted | #52675C | 輔助文字及時間 |
| --theme-border | #C3CEC0 | 分隔線 |
| --theme-focus | #3E624E | focus ring 2px |
| --theme-accent | #8C713F | 進行中、特殊提醒，文字需搭配深色 |
| --theme-success | #316547 | 成功 |
| --theme-warning | #865C1C | 配淺黃背景 #F4E8CF |
| --theme-danger | #A13639 | 刪除/錯誤，配 #F9E8E6 |
| --theme-scrim | rgba(34,62,53,.62) | modal 背景 |
| --theme-surface-alpha | .96 | 浮層，對比優先 |
| --theme-shadow-sm | 0 2px 9px rgba(36,63,53,.08) | 控制元件 |
| --theme-shadow-lg | 0 12px 40px rgba(36,63,53,.22) | 浮層 |

正常文字對比目標 >=4.5:1，主要圖示、選取、可互動邊界及焦點 >=3:1。裝飾分隔線可低對比，輸入邊界不能依賴同一低對比值，應用 focus/高對比輪廓。文字一定用實際合成背景測試。不能只靠顏色顯示進行中、警告、錯誤、選取或類別。

### 字型與排版

- 標題：Noto Serif TC（思源宋體繁中系）、Georgia 英文、明體系統 fallback。城市名稱 38–48px/1.15/600，英文地名 24–28px/1.2/500；首頁主標題 30–34px/1.25/600；區塊與 modal 20–26px/1.35/600。
- 內文：Noto Sans TC（思源黑體繁中系）、Microsoft JhengHei、system-ui；一般行程 15–17px/1.45/600–700，長描述 16px/1.55/400，標籤及補充 13–14px/1.45。英數與時間 tabular-nums。
- 390px 設計稿用本機系統 fallback；正式實作須先比較 Windows、Android、iOS，再決定是否引入授權已確認的 WOFF2 子集。可下載字型需有 OFL 等授權紀錄、font-display:swap、unicode-range、CJK/越南語字形覆蓋與大小評估。
- 頁面間距 4/8/12/16/20/24/32/48px。手機頁面邊距 16–22px，平板24–32px，桌面32–48px。常用圖示 20–24px，stroke 1.7–2；互動面積至少44×44 CSS px。圓角照片12–18px，控制12–16px，popover16–24px、pill 全圓角。圖示沿用 Lucide，不新增 icon pack。
- 不強制所有元件有背景。連續清單依對齊與分隔線區分，只有照片、浮層、必要控制使用獨立表面。

## 4. 背景與素材

[獨立山林背景](misty-background.webp) 是 ImageGen 原創自然景觀提案，無 UI 或文字。原始生成 PNG 不當作成品背景；目前壓縮 WebP 約40KB，900px以下寬度。畫面中央有暖霧白負空間，上部遠山與邊緣枝葉有層次。生成景觀屬主題視覺，不能標作實際景點照片。示意中的旅程照片來自專案現有 public/images WebP；實作沿用 image-credits.html、既有 photoCreditUrl 與菜色示意標記。禁止擷取或複用整張 UI 截圖當背景。

正式產品採單獨背景 layer 或 CSS pseudo-element，自然漸層遮罩、pointer-events:none，不參與捲動高度計算。不同頁調整裁切與霧區，長內容底色續接。避免固定巨大圖片、全屏 blur、大面積 backdrop-filter 或長時間動畫。桌面可使用同圖裁切並在兩側淡出，必要時另生成橫版；首屏使用同一個可快取 WebP，其他圖片按內容 lazy-load。背景載入失敗、離線、關閉圖片或 reduced motion 時仍有正確的實色底。主題背景不與目的地名稱混為一談，全球任何行程均可運作。

## 5. 六個主要畫面

### Trip Dashboard / Login Page

首頁使用唯一「我的旅程」標題，右側 AI 和新增；進行中/最近旅程優先，照片大封面與日期明確，其他用縮圖＋平面分隔列。無照片以通用旅程 icon 與霧灰底。行程排序、金色/語意提醒、收藏去重、擁有者選單、建立、分享、刪除保留。登入頁只保留產品名稱、必要引導和 Google 登入 CTA，背景不暗示網站只支援山林或越南。所有載入、錯誤、未啟用、未登入與離線 fallback 保留。

### Itinerary Page

核心為獨立背景、平面連續時間軸。頂部現有返回、旅程名、頭像；地區以標題、Day 及日期選擇呈現。日期列保留當日設定、前一日/後一日、選日與新增。時間在固定欄位，垂直線和圓點定位；類別圖示相同綠系，標題及第二行描述、必要縮圖。圖示、時間及照片不影響操作目標。正常行程不套大色塊，展開詳情用細分隔線/淡表面、滑動時才露出操作區。交通/航班如有結構化資料，可細線合併或用雙時間標示；住宿如有抵達/入住資訊用床圖示和簡潔附註；所有內容沿用實際欄位，不能推測航班或飯店資料。跨天切換背景在同一閱讀位置；保留原 DaySwipeStage、雙擊、長按、刪除/復原、詳情及地點連結。日期只在現有入口切換，不新增地圖頁。

### Travel Guide Page

搜尋與分類置頂，地區、景點、餐廳、推薦以清楚分區呈現。390px 預覽三欄，每欄約106px，長名兩行；320px 及文字放大改為二欄；桌面可四至六欄。圖片等高、冠名與缺圖 icon、狀態資訊在必要時保留。新增、AI 整理、只補照片、外部匯入及其他功能仍可透過現有 toolbar/更多入口操作，保留搜尋及分類條件、編輯、刪除、來源、跳轉行程。

### Activity Editor

置中不透明度高的霧白浮層與現有 native dialog 行為。標題、時間、類別、文字/連結地點、備註及操作。輸入高至少44–48px、固定 footer、表單自身捲動。新增與編輯地點、取消及確認、移動、複製、上下、刪除十分清楚，刪除紅色。圖示操作需要 accessible name、focus 及文字提示。編輯保留原名稱、時間自由文字與所有資料限制。

### More Menu

以單一底部霧白面板、導覽位置一致、快捷區分享/匯出/設定，AI 安排地點為獨立主要功能。權限文字明確，收藏及特殊旅遊資料依原條件呈現。匯出仍在同容器子頁選純文字或列印 PDF；不改動現有操作邏輯。桌面 anchor popover。所有覆層需 Escape/outside、回焦與原權限。AccountMenu、TripCardMenu 同一表面語言。

## 6. 全域元件與 responsive

| 元件 | 規格 |
|---|---|
| Navigation | 手機現有底部三項 pill 與安全區；桌面頂部或同一版水平導覽，維持順序、route 及 accessible selected |
| Button | 主要深綠、次要霧灰輪廓、危險紅、disabled 可辨識；icon-only 44px 與 aria-label/title；常用操作一致 |
| Input / Select | 16px 字體、實色表面、可見 label、focus ring、hint/error 連結，保留 native select 與原資料格式 |
| Date Picker | 原選日視窗，當日前後、長日名、列表捲動、選取用綠色加勾選，日期固定 zh-TW 無瞬間西元 |
| Dialog / Drawer / Popover | 原 native dialog、定位及 scroll lock；統一 surface/scrim/radius，手機 safe area；桌面置中或錨定 |
| AI Import / AI Scheduler / Research | 使用一致工具 panel、實際額度 percent、進度狀態；保留 AI-only、取消、錯誤、Retry-After、原 API |
| Loading / Empty / Error | Skeleton 固定尺寸，狀態提示與重試；空狀態提供加入旅程/地點等主要動作；error 與 destructive 保留語意紅 |
| Toast | 深綠高對比浮條，文字、復原和可關閉控制；保留7秒刪除復原、儲存衝突、同步狀態 |
| Tabs / Filters | 選取實色綠及清楚標籤；橫向可捲動，鍵盤操作、搜尋、長標籤 |
| Legacy / Budget | Hanoi 靜態旅遊資料與預算頁套用共用文字/控制/語意色；保留其既有內容、互動、路由及列印 |

320–479px 單欄，時間與圖示固定欄位、內容 min-width:0，窄到需要時縮圖移到下一行。480–767px 同邏輯容許更大圖片；768–1023px 封面/日期區與時間軸在寬容器或兩欄；>=1024px 主區 max-width 1080–1200px，行程頁左側目的地與日期、右側時間軸閱讀欄；不將旅程內容延伸至整個螢幕。手機靜態稿為主，桌面分欄需實作後在 1440px 審查。200%文字縮放仍可讀，左右無溢出。

## 7. Motion

沿用 motion.ts、gestures.ts 與 motion.css，現有100/160/180/240/280/320ms tokens。自然背景靜止，只有使用者觸發時可極短淡入淡出，避免背景視差與循環霧動畫。本次建議：

| 操作 | 行為 |
|---|---|
| Day 滑動 | 手指直接跟隨，放手 240–320ms ease-out；背景/標題/內容同一方向，日期預覽維持相同格式，邊界回彈 |
| Tab / route | 180–240ms 既有 View Transition，舊動畫 skip，背景可共用且僅短 crossfade；快速切換最後狀態正確 |
| Modal / sheet | 180–280ms 淡入與輕量位移/scale，sheet 320ms，由觸發位置與空間決定。進場內容一次呈現，背景不重複動畫 |
| Swipe | 現有直接 translate、76px 動作區、35px release threshold；刪除與地圖保留，離開時即時可逆 |
| Long press reorder | 現有350ms、跟手、FLIP 240ms，浮起陰影與 insertion cue；保持排序持久化 |
| 新增/刪除 | 利用 animateRemoval / useListMotion，內容與垂直軸同一幾何；刪除復原保持原索引 |
| Press / focus | 100–160ms 最小幅度狀態，鍵盤 focus 清楚，無動畫阻止輸入 |
| Reduced motion | tokens 降為0或僅短 opacity，跳過平移/FLIP/視差，狀態一致 |

## 8. 示意稿與限制

預覽是可離線開啟的獨立 HTML/CSS，六張 PNG 由 Chrome 以390×844、2x 像素渲染。已檢視總覽並修正底部閱讀區、登入重複品牌文字、表單 icon 對齊與菜色示意標示；再次渲染確認六張未超出高度。所有示意地點/天數均是可視化範例，部分首頁旅程是示範資料。完整功能及權限驗證在正式實作階段進行。

使用了 brainstorming、frontend-design、ui-ux-pro-max（design-system）、Design MCP、Playwright MCP、animate/choreograph 與 verification-before-completion 的相關指引；以 writing-plans 撰寫後續計畫。requesting-code-review Skill 在目前已安裝清單及 repo skills 中未找到，使用現有 AI 自我審查替代，後續實作安排獨立程式碼審查。

設計方向已獲確認，正式實作與部署完成，詳見 implementation-plan.md 最終驗收紀錄。

### 行程縮圖霧化邊緣

每日行程縮圖擴為約88×72px，使用水平及垂直 CSS mask 漸層交集，四周約21–23%羽化、中央圖像清楚，透明邊自然融入主題霧氣。保持原圖片、圖說與來源，資料頁縮圖及詳情大圖仍使用原清楚裁切。


## ???????????????

- ?? B+C????????????????????????????????????????????????????????????????????????????????
- ?? Logo ??? Icon Library ?????????????? AI ??? 44px ??????
- ?????????? A ???????????????????????????????????????????????????????? sticky????????????
- ????????? mask ??????????????????????????????????? motion tokens???? reduced-motion ???

## 首頁主旅程儀表板（2026-12-23 確認）

本節更新首頁的 B+C 方案。透明導覽使用原線條 Logo，新增、AI 和帳戶入口在右側；使用本地時間顯示問候及日期。主旅程保留清楚的照片、24px 圓角、下方局部深綠漸層及右上倒數，右下更多與箭頭。其餘旅程使用暖霧白橫向卡片，依進行中、即將出發、已結束、待安排分組；無項目的分類不顯示。手機單欄、桌面可雙欄。共用色彩、真實照片與權限資料流沿用，原有首圖優先和其他懶載入保留。每日行程頁及資料頁不變更設計。
