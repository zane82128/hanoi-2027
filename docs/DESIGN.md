# 設計入口

視覺規範沿用 [Misty Forest 設計系統](misty-forest/DESIGN.md)。該文件保存完整 tokens、排版、素材與互動原則。[UI Guide](UI-Guide.html) 及 [歷史畫面與實作紀錄](README.md) 提供畫面命名和歷史參照。交付時比對當前程式與部署版本。

- 保留霧山、奶油色閱讀表面、松綠控制、襯線標題及無卡片的單欄時間軸。首頁以封面、旅程列表和工具列操作為主，已登入首頁不恢復大型 CTA。圖像清楚區分品牌背景與真實目的地。
- 優先沿用 [主題](../src/styles/theme.css)、[動畫](../src/styles/motion.css)、[日期與封面表單](../src/features/trips/TripSettingsFields.tsx)、[旅程選單](../src/features/trips/TripToolbarMenu.tsx) 與 [站內確認](../src/shared/confirmAction.ts)。鍵盤操作有可見焦點，觸控區至少 44px，支援 reduced motion。
- 提交設計稿時附 PRD ID、工具檔案連結與畫面 ID、版本、核准狀態、手機／桌面尺寸、角色、互動與例外狀態。分享畫面區分擁有者、編輯者、具名查看者與匿名查看者。
- MagicPath 適合快速互動原型，Figma 適合核准畫面、元件與標註。Muse 可在可用時提交實測或設計。經擁有者核准的指定版本才作為實作依據。無 MCP 或共享存取時，以匯出圖、無私人資料的 HTML、互動說明及版本號手動交付。
- 本次沒有指定已核准的外部工具稿件 ID。現行設計基準使用 repo 內的設計規範及已發布 UI，後續設計稿在 [HANDOFF](HANDOFF.md) 標記版本與核准狀態。
