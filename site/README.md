# Stackcard 網站（名片交換平台）

規格見 `../.scratch/exchange-platform/`。根目錄的 `index.html`、`js/`、`css/` 是 v1 artifact，和這裡互不影響。

| 位置 | 內容 |
|---|---|
| `public/` | 靜態網站：登入、編輯名片、QR code。`js/shared.js` 由瀏覽器與伺服器共用 |
| `api/card.js` | 公開名片頁 `/c/<連結碼>` 與聯絡人檔 `/c/<連結碼>.vcf` |
| `api/config.js` | 把公開設定交給前端 |
| `supabase/migrations/` | 資料表與權限規則 |
| `scripts/dev.mjs` | 本機伺服器，照 `vercel.json` 的規則跑 |

## 本機執行

需要 Docker（colima）。在 `site/` 執行：

1. `npm install`
2. `supabase start -x studio,imgproxy,logflare,vector,edge-runtime,realtime,storage-api,postgres-meta,supavisor`
3. `npm test`（資料權限與真瀏覽器版面檢查，截圖在 `test/shots/`），或 `npm run dev` 開 http://127.0.0.1:3000

本機沒有接 Google 登入；測試用後台建立的測試帳號直接帶入登入狀態。

## 技術決定（T1）

- 沿用無框架的純 JavaScript，沒有建置步驟。套件放在 `public/vendor/`，不連外部 CDN。
- 隱藏欄位在資料庫函式 `public_card()` 裡就濾掉，網站伺服器也拿不到。
- 連結碼 16 字、96 bits 亂數，只能由資料庫產生。
- 公開名片頁不載入任何第三方資源，看名片的人不會被 Google Fonts 等服務記錄。
- 每人最多 3 張名片由資料庫限制；T1 的畫面只編輯第一張。
- 在 LINE 內建瀏覽器按「存進通訊錄」時，加 `openExternalBrowser=1` 改用手機瀏覽器（待真機確認）。
- 正式環境要關閉 Email 密碼註冊，只開啟規格內的登入方式。
