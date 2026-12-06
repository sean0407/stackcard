# Stackcard goal 提示詞

給 Claude Code 的 `/goal` 使用。每個階段一段，**一次只貼一段**；上一階段經 Sean 驗收後，再貼下一段。在專案資料夾 `~/Documents/Claude code/stackcard` 開新對話後執行。

---

## 第 0 階段：設計稿

```text
/goal 依 docs/PRD.md 完成 Stackcard 名片匣「第 0 階段：設計」，直到下列條件全部成立才停：

1. 做出 3 種風格明顯不同的設計稿，每種都涵蓋這 5 個畫面：官網首頁、掃描與核對、名片夾、名片詳細頁、電子名片 QR Code 頁；每個畫面都有手機（375px）與桌機（1280px）兩種寬度。
2. 3 種風格都和名片全能王（CamCard）明顯不同：不用它的藍色系、版型、圖示、文案，不出現它的名稱。畫面上的範例名片內容用虛構的人名與公司。
3. 設計稿放在 design/ 資料夾，並發佈成一個 claude.ai artifact（三種風格可以切換比較），回報連結。
4. 每種風格附一段白話說明：適合什麼感覺、主色、字體。
5. commit 並 push 到 GitHub sean0407/stackcard。

規則：
- 回覆一律繁體中文、白話，Sean 是外行人。
- 不開始寫 v1 功能程式；做完設計稿就停下來，請 Sean 選一種風格。
- 不新增付費服務、不申請 API 金鑰。
```

---

## v1：claude.ai 版本

```text
/goal 依 docs/PRD.md 第 6 節，用 Sean 在第 0 階段選定的設計風格（記在 docs/PRD.md 第 9 節或 design/CHOSEN.md），完成 Stackcard 名片匣 v1，直到下列條件全部成立才停：

功能（全部要能實際操作）：
1. 掃描：上傳、拖放、手機拍照；批次多張依序辨識並顯示進度；雙面名片合併成一筆；AI 回傳四角座標，前端透視裁切拉正；辨識繁中、簡中、英、日、韓；欄位照 PRD 6.1；核對畫面並排原圖；重複提示；每種錯誤都有白話說明與下一步，不會卡在排隊中。
2. 名片夾：列表與卡片檢視、排序、全欄位搜尋、分組、標籤、星號、備註、合併重複、編輯、刪除可復原、詳細頁（放大正反面原圖、撥號、寄信、地圖）。
3. 原圖：裁切後原圖存在 assets，資料庫只存網址與縮圖，可重新辨識。
4. 電子名片：編輯自己的名片，產生 vCard QR Code，可全螢幕顯示與下載 PNG。
5. 跟進提醒：設定時間與內容，下載 .ics；頁面頂端顯示今天與逾期的提醒，可標記完成或延後。
6. 匯出：單張複製 vCard；整批或依分組匯出 Excel CSV、Google 聯絡人格式 CSV（附匯入說明）、多張 vCard 複製。
7. 介面語言：繁中、簡中、英文可切換，文字集中在字典檔，記住選擇。
8. 程式拆成多個檔案（HTML、CSS、JS、字典），用 publish_files 更新既有 artifact（slug e1ecf37e-406c-4294-b10f-a3de67ad701d），能力宣告 sample（images）、db、user、assets、downloads。

驗證：
9. 在本機瀏覽器測過所有不需要 AI 的流程（手動新增、編輯、搜尋、分組、合併、刪除復原、匯出、語言切換、手機 375px 版面不橫向捲動），並把測試步驟與結果寫進 docs/TEST-v1.md。
10. 準備 50 張名片測試清單的格式（docs/TEST-v1.md 內），讓 Sean 實測後填寫；AI 辨識的準確率與速度由 Sean 在 claude.ai 實測，不要自己宣稱已達成。
11. 交叉審查：先試 Antigravity Gemini，不能用時用 codex-review skill（luna、xhigh，在專案根目錄執行），另外派一個 Sonnet 子代理獨立審查；兩邊的問題都判斷、修正或寫下不修的理由，記錄在 README.md 進度。
12. commit 並 push 到 GitHub sean0407/stackcard，更新 artifact，回報連結。

規則：
- 回覆一律繁體中文、白話，Sean 是外行人。
- 不抄名片全能王的名稱、Logo、配色、版型、文案。
- 不做 PRD 第 7、8 節（搬站、收費、v2）的任何東西。
- 不新增付費服務、不申請 API 金鑰、不改 GitHub repo 的公開設定。
- 遇到 PRD 沒寫清楚、會影響使用者看到什麼的決定，停下來問 Sean，附上建議答案；技術細節自己決定並記在 README.md。
- 做完就停，請 Sean 用 20 張自己的名片驗收。
```

---

## 搬站與 v2

等 v1 驗收通過後，依 PRD 第 7、8 節另外寫 goal 提示詞。搬站前要先請 Sean 決定收款服務，並確認 Claude API 金鑰、Supabase 專案、Vercel 專案的建立與費用。
