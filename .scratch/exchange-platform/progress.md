# 進度

- 狀態：規格已由 Sean 定案（2026-12-22）。T1、T2 程式在 `site/`，本機 62 項測試與審查完成；還沒建立 Supabase 專案。
- 已有：v1 artifact（版本 1796847433-fce8、commit b9a0934）；Supabase 的 stackcard 組織（免費，沒有專案）。
- T0 已由 Sean 決定跳過。
- T1 還缺：測試站、真的 Google 登入、iPhone 與 Android 真機、Vercel 上的網址規則、線上 AC20（見 `site/README.md`「測試站上線檢查」）。
- T1 證據：AC12、AC13 本機自動測試通過；AC3 只驗了檔案格式；AC20 本機模擬 0.2 秒，線上未量。
- T2 證據（本機）：AC4、AC5、AC14 自動測試通過（`site/test/exchange*.test.mjs`）；測試站與真機尚未驗證。
- 待確認：spec.md 的 U1 到 U6。U2 到 U5 已查文件，見 research.md，尚未實際串接。
- `docs/PRD.md` 已同步更新為 v1.1。下一步：Sean 登入 Supabase（wafidance）後建測試資料庫、套用兩個 migration、設 Vercel 環境變數、接 Google 登入，再照 `site/README.md` 逐項驗收。
- 測試站：https://stackcard-test.vercel.app （Vercel 專案 stackcard-test，連動 GitHub main，push 即部署）。2026-12-22 已確認：網址規則（含結尾斜線、`.vcf`、`openExternalBrowser`）、安全標頭、內部檔案 404。尚未接資料庫，名片頁回 503 是預期。
- 接續方式：讀 spec.md、tasks.md、goal.md，檢查 git 與網站實際狀態，再做下一個可開始的切片。

## 2026-12-23 方向更新

- 改用 Neon 加 Cloudflare，範圍見 spec.md 的 L 與 M 表；Supabase 測試專案不建了。先前 T1、T2 的測試站驗收併入 N1。
- Cloudflare 免費版運算時間已實測可行，數據在 research.md。資料庫連線與檔案儲存尚未實測。
- 未找到 Sean 名下的網域（Cloudflare 清單為空、Vercel 沒有、專案文件沒有）；不擋開工。
- 下一步：S0。
- repo 已改公開（掃過全部歷史，沒有密鑰；測試資料都是虛構的），並開啟密鑰掃描與推送保護。授權條款待 Sean 選。
- N1 程式在 `neon` 分支完成，GitHub Actions 71 項全過，320／375 截圖逐張看過。審查找到的問題已修，補了 6 項回歸測試（修正前 6 項都失敗），現在 77 項全過，已合併到 `main`。審查紀錄在 `site/README.md`。
- 還沒驗證：真的 Neon、Google 登入、Cloudflare 上線、真手機。都在等 Sean 的步驟（`sean-steps.md`）。
