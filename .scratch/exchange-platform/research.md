# 待確認項目調查（2026-12-22，只查文件，尚未實際串接）

匯率以 US$1 ≈ NT$32 粗估，非查證值。

## U5 主機與資料庫費用

| 服務 | 免費方案 | 付費 | 來源 |
|---|---|---|---|
| Vercel | 條款限個人或非商業用途 | Pro US$20／月起，另計超量 | vercel.com/legal/terms、vercel.com/pricing |
| Supabase | 2 個啟用中專案、資料庫 500 MB、檔案 1 GB、傳輸 5 GB；一週沒活動會暫停 | Pro US$25／月起 | supabase.com/pricing |

- 兩個都付費約 US$45，約 NT$1,440，超過每月 NT$1,000 上限（還沒算 AI）。
- 只付 Vercel 約 NT$640，剩約 NT$360 給 AI 與其他。
- 建議：封閉測試先用免費方案；公開時升級 Vercel；Supabase 等檔案接近 1 GB 或有穩定使用者再升級。第一次公開前與每次升級前都問 Sean。
- 未確認：免費試用但未來要收費的產品，封閉測試階段是否算 Vercel 所說的非商業用途。保守看法是公開前一定要升級。

## U2 AI 單張成本（估算，T4 要用真名片實測）

假設一張名片 3,000 輸入加 500 輸出 token：
- Sonnet 5.6（每百萬 US$2／US$10）：約 US$0.011，約 NT$0.35；每月 20 張約 NT$7。
- Haiku 5.5（每百萬 US$0.10／US$0.50）：約 US$0.0006，約 NT$0.02。
- 先用同一批名片比較兩者準確度再選。來源：platform.claude.com 的 pricing 頁。

## U3 寄信

- Supabase 內建寄信只能寄給專案成員，不能用在正式服務，必須另接寄信服務。
- Resend 免費每月 3,000 封、每天 100 封，Supabase 文件列為可用。建議採用。
- 要有自己的網域才能正式寄給使用者（一般寄信服務的要求，T3 時確認），所以 Email 登入也受 U1 影響。
- 來源：supabase.com/docs/guides/auth/auth-smtp、resend.com/pricing。

## U4 LINE 登入

- Supabase 可自訂登入來源，免費方案最多 3 個；LINE 提供標準 OIDC 設定。文件上可行。
- 風險一：LINE 文件的範例 ID token 用 HS256，探索文件寫 ES256。Supabase 用公開金鑰驗證，自動設定可能失敗；失敗就改用 OAuth2 手動設定加 userinfo。T3 開始前先做最小測試。
- 風險二：LINE 的 Email 要另外申請，且 userinfo 不含 Email。拿不到 Email 就不會自動併帳號，AC1 需要「在設定裡連結其他登入方式」的功能（Supabase 手動連結目前是 beta）。
- 來源：supabase.com/docs/guides/auth/custom-oauth-providers、auth-identity-linking、developers.line.biz、access.line.me 的 openid-configuration。
