# Stackcard 網站（名片交換平台）

規格見 `../.scratch/exchange-platform/`。根目錄的 `index.html`、`js/`、`css/` 是 v1 artifact，和這裡互不影響。

| 位置 | 內容 |
|---|---|
| `public/` | 靜態網站：登入、編輯名片、QR code、名片匣。`js/shared.js` 由瀏覽器與伺服器共用 |
| `src/worker.js` | Cloudflare Worker 入口，只負責接上 Neon |
| `src/app.js` | 網址分派、`/api/*`、安全標頭 |
| `src/api.js` | 瀏覽器能叫用的資料庫動作清單 |
| `src/auth.js` | Google 登入與登入狀態 |
| `src/card.js` | 公開名片頁 `/c/<連結碼>` 與聯絡人檔 `.vcf` |
| `db/` | 資料表與權限規則，`db/rollback/` 是對應的回滾 |
| `scripts/dev.mjs` | 本機伺服器，跑同一份 `src/app.js`，Google 用假的替代 |

## 測試與本機執行

測試一律在 GitHub Actions 跑（`.github/workflows/test.yml`），每次 push 都會跑，截圖在該次執行的 `shots` 附件。看過截圖才算檢查完。

本機要看畫面時（需要 PostgreSQL 17 的 `initdb`、`pg_ctl`、`psql`）：在 `site/` 執行 `npm install`，再執行 `npm run dev` 開 http://127.0.0.1:3000。資料庫會自動建在 `site/.pg`，不用 Docker。

## 技術決定（Neon 加 Cloudflare，2026-12-23）

- 網站用 `web` 身分連資料庫，這個身分自己讀不到任何資料表。每次請求一筆交易三句：`app.begin()` 認人、換成 `anon` 或 `authenticated`、做事。
- 登入碼是 256 位元亂數，放 `__Host-sc` cookie（HttpOnly、Secure、SameSite=Lax、60 天），資料庫只存雜湊。重新登入會讓同一個瀏覽器原本的登入碼失效。
- Google 登入自己寫（PKCE、state、nonce），不用套件。權杖由伺服器直接向 Google 以 https 換來，依 OpenID Connect Core 3.1.3.7 不另驗簽章，但檢查發行者、對象、時效與 nonce。用 Google 的固定編號認人，不用 Email。
- `/api/*` 只收 POST、JSON、同網域來源。頁面每次帶上自己以為的帳號（`X-As`），和 cookie 不同就拒絕。
- 前端只拿得到資料庫自己定義的錯誤代號，其他錯誤只回 `server`。
- Worker 不記錄每次請求的網址，因為名片連結等於鑰匙。
- 沒有登入 cookie 的人打開名片頁，不會多一次帳號查詢。

## 技術決定（T1）

- 沿用無框架的純 JavaScript，沒有建置步驟。套件放在 `public/vendor/`，不連外部 CDN。
- 隱藏欄位在資料庫函式 `public_card()` 裡就濾掉，網站伺服器也拿不到。
- 連結碼 16 字、96 bits 亂數，只能由資料庫產生。
- 公開名片頁不載入任何第三方資源，看名片的人不會被 Google Fonts 等服務記錄。
- 每人最多 3 張名片由資料庫限制；T1 的畫面只編輯第一張。
- 在 LINE 內建瀏覽器按「存進通訊錄」時，加 `openExternalBrowser=1` 改用手機瀏覽器（待真機確認）。
- 新增與修改只能走資料庫函式 `save_card()`：帶著按下儲存時的帳號與載入時的版本，帳號不同或版本過期就拒絕，由畫面讓使用者選擇。
- 換連結不算內容修改，不會增加版本；其他分頁用 BroadcastChannel 與切回分頁時重讀來同步。
- 第一次使用會帶入 Google 帳號的 Email，但預設不公開。
- 登出或在別的分頁換帳號時，立即清空頁面，沒儲存的輸入也會清掉（共用電腦的隱私優先）。

## 交換名片（T2）的做法

- 沒註冊的人用 `submit_reply()` 回傳，進 `contacts` 的 `pending`；本人改成 `kept` 才算收下。頁面產生的 `p_key` 讓網路重送不會變兩筆。
- 兩個帳號用 `exchange_cards()`，一次交易寫兩邊；同一對人只會有一筆（唯一索引）。只給公開欄位。
- 次數限制（資料庫內，重啟也有效）：同一網路位址回傳 10 分鐘 60 次、對同一張名片 20 次（展場常共用網路）；同一個人每小時收 300 次、待確認最多 300 張（滿了會在名片匣提示）；交換每小時 100 次；檢舉每天 20 次；打錯連結 10 分鐘 300 次。連結本身有 96 位元隨機值，猜不到，這只是第二層。
- 找不到名片時函式回傳 `no_card`，不丟例外；丟例外會回滾，次數就記不到。
- 刪除過的人再來交換，會先進待確認，不會直接回到名片匣。
- 網路位址加鹽雜湊後才存，舊紀錄在有新紀錄時順便清掉。
- 封鎖會比對帳號、Email、電話後 9 碼、LINE ID（有手機就不擋市話，避免誤傷同公司總機）；對方刪帳號重來仍有效；被封鎖的人回傳時不會知道。
- 檢舉存在 `private.reports`，網站讀不到。管理者在 Neon 後台看；要停用名片就把 `my_cards.suspended` 改成 `true`，本人不能刪掉重建。

## 測試站上線檢查

1. Neon：免費方案、新加坡區。用管理連線執行 `DATABASE_ADMIN_URL=… node scripts/migrate.mjs`，再替 `web` 身分設密碼。
2. Cloudflare：`npx wrangler deploy`，設定 `DATABASE_URL`（用 `web` 身分）、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET` 三個密鑰。Google 後台的重新導向網址填 `<網站網址>/auth/callback`。
3. 線上確認：`/`、`/c/<碼>`、`/c/<碼>/`、`/c/<碼>.vcf`、`/c/<碼>.vcf?openExternalBrowser=1`、亂打的連結、安全標頭、`/src/app.js` 打不開。
4. 真機：iPhone 與 Android 各掃一次並存進通訊錄；LINE 內打開再存一次；Google 登入、取消登入、登出。
5. 用手機 4G 量 AC20（含冷啟動）。

不需登入的項目用 `node scripts/check-live.mjs <網址> <名片碼> [不公開欄位的內容…]` 檢查；加 `--write` 會真的回傳測試名片並測次數限制，只用在測試站。

## 審查紀錄

### T1（2026-12-22，`42f2544..5a4b083`）

Gemini 本週額度 0%，改用 Codex（預設帳號，gpt-6.3-astra，medium，約 48,908 token）；另派 Sonnet 子代理，兩邊互不知道結果。

已修，並補回歸測試：儲存途中換帳號會寫錯人（Codex）；舊分頁覆蓋新內容、讓已隱藏欄位又公開（兩邊）；同時第一次儲存產生兩張（兩邊）；其他分頁顯示失效的 QR code（兩邊）；登出後資料留在頁面（Codex）；網址分號被截斷（Codex）；舊手機不支援 `light-dark()`，按鈕看不見（兩邊）；LINE 等 App 內無法用 Google 登入（Sonnet）；Email 預設公開（Sonnet）；切換語言改動輸入（Codex）；儲存中換連結沒反應、瀏覽器封鎖儲存時整頁停住（Sonnet）；版面測試缺口（Codex）。

修正後複審（Codex Zook 帳號 Waifdance，gpt-6.3-astra，medium，約 22,133 token）再找到 5 項，全部已修並補測試：衝突時選自己的版本仍會公開已隱藏欄位（改成只套用真的改過的欄位）、存過檔的分頁不跟上新內容、忙碌時漏掉同步、舊的同步回應晚到、網址含全形分號。最後 `npm test` 32 項全過。

不修：在別處登出時保留未儲存內容（和共用電腦隱私衝突）；vCard 每 75 字元折行（部分舊手機解析折行會出錯，留待真機確認）。待測試站確認：Vercel 網址規則與函式打包。

### T2（2026-12-22，`2428389..f9df885`）

Gemini 本週額度 0%，用 Codex（Zook 帳號 Waifdance，gpt-6.3-astra，medium，約 32,495 token）加 Sonnet 子代理，兩邊互不知道結果。

已修，並補回歸測試：猜連結在三個入口沒計到次（兩邊）；被封鎖或單一位址的人能耗光收件人額度（兩邊）；重送反應不同會洩漏封鎖狀態（Codex）；檢舉錯誤可能帶出對方帳號編號（Codex）；讀取中換帳號會混到兩個人的資料（Codex）；翻頁後新名片不出現（Codex）；同時封鎖留兩筆（Codex）；對方刪帳號後封鎖失效、刪除後可再塞回名片匣、停用可重建繞過、回傳可塞表單以外的欄位、封鎖誤傷同公司總機、刪除後重送又出現（Sonnet）。

修正後複審（Codex 預設帳號，gpt-6.3-astra，medium，約 38,074 token）再找到 6 項，全部已修並補測試：去重紀錄過期後又會洩漏封鎖狀態、刪除與交換同時進行會塞回或死結（刪除改走 `delete_contact()`，與交換用同一把鎖）、待確認上限可繞過、超過 500 張分頁會重複或漏、「顯示更多」誤顯示。再審一次（Codex Zook 帳號 Waifdance，約 18,606 token）確認 6 項都修好，另找到「封鎖時誤刪另一分頁剛收下的名片」，已修並補測試。最後 `npm test` 62 項全過，回滾腳本也實際跑過。

不修：已收下的名片沒有總數上限（每人每小時最多被加入的速度受帳號與次數限制，正式公開前再看用量）。
