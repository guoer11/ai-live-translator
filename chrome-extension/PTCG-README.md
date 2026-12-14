# PTCG 網頁翻譯 v0.3.0 測試版
在原 Chrome 擴充功能加入文章閱讀分頁，不修改影片模式。NOTE／一般文章擷取目前頁面可見 DOM；不繞過付費牆。免費本機 Translator API 需實際 Chrome 支援，詞庫採保護還原，複雜指示僅專業模式執行。原文圖片在閱讀分頁以原網址顯示，Word 匯出保留圖片 URL（非嵌入圖檔）。Word 目前為基本 A4 文件。已登入家庭帳號才可同步卡名或呼叫付費 API。資料庫不開放匿名讀取，卡名端點只回傳名稱對照；招式／特性採預載及自訂詞庫，尚未做完整資料庫效果對照及官方即時查證。每次可手動重新同步。專業模型費用預留每批 Luna US$0.02 / Terra US$0.07，家用每日 US$0.35／月 US$1 預留額度（非整個 OpenAI 帳戶硬上限；失敗不退款預留），原影片費用不納入。實際使用量估算另顯示。原文文字不寫入後端資料庫，最新一篇譯文快取在本機。
測試：node --test tests/article.test.mjs；Chrome 開發人員模式載入 chrome-extension。後端部署：ai-translator 執行 article-budget.sql 並部署 article-translate；chouguoer 部署 ptcg-translation-catalog。兩個端點自行驗證家庭帳號，verify_jwt=false 以支援不同專案 token。未部署前本機模式可用，付費及同步會報錯而不降級。不要把金鑰寫入前端。

## v0.3.1
本機翻譯標記遺失時，逐段翻譯一般文字並直接保留指定卡名；備援段落有標示，不會自動切換付費模式。新增可視化詞庫、來源分類、每頁30筆、文章分頁 Google 登入及診斷。新增 GPT-5.4 mini／GPT-6.2 Sol、低中高思考程度，模型仍需帳號授權。費用估算採保守單價，非實際帳單；每批預留額度，月 US$1、日 US$0.35 仍為文章專用，不含影片。Google OAuth 服務的 HTTP 526 需由 Supabase 端恢復，不繞過 TLS。