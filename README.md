# Stackcard 名片匣

名片辨識網頁原型：產品官網加上可用的名片掃描工具。拍照或上傳名片，AI 辨識欄位，核對後存進個人名片匣，可搜尋、編輯、複製 vCard、匯出 CSV。

## 部署

- 單一檔案 `index.html`，發佈成 claude.ai artifact：https://claude.ai/artifact/Uu6jLyotAqd5sqzyh7nNrg
- Artifact slug：`e1ecf37e-406c-4294-b10f-a3de67ad701d`
- 宣告的能力：`sample`（含圖片，AI 辨識）、`db`（私人名片匣，存在 `data/users/<uid>/`）、`user`、`downloads`（匯出 CSV）
- 在 claude.ai 外開啟時沒有 AI 和雲端儲存，只能手動新增，資料只存在分頁裡。

## 進度

- 2026-12-06 v0.1：官網、上傳辨識、待確認表單、名片匣、編輯、刪除復原、vCard、CSV。
  - 審查：Gemini 本週額度 0%，改用 Codex luna xhigh；另派 Sonnet 子代理獨立審查。Sonnet 找到 8 項重要問題，已修正：多批上傳競態、授權被拒後卡在排隊、重試卡住、CSV 公式注入與電話開頭 0、透明 PNG 變黑、連線前存檔殘影、剪貼簿後備、存檔中重繪重複送出。
  - Codex 第一次在非 git 資料夾執行失敗；在專案內重跑（Zook 帳號 Waifdance，gpt-6-luna，xhigh，約 44,407 token），找到 6 項重要、2 項小問題。已修：AI 初始化期間上傳會卡住、名片文件超過 256 KiB 時改不存縮圖、編輯只更新改動欄位（避免蓋掉其他分頁的修改）、慢速存檔關掉另一張的對話框、重複提示即時更新並涵蓋編輯、CSV 開頭換行字元、手機版導覽列。未修：vCard 網址跳脫（3.0 的 URL 是 uri 型別，不套文字跳脫）。
  - 本機測試另外發現並修正：按鈕 CSS 蓋過 hidden 屬性，「復原」按鈕會出現在非刪除的提示上。
