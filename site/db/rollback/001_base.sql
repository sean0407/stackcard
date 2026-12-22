-- 會刪掉所有帳號。只能在 002、003 都回滾後執行。
drop schema app cascade;
drop schema auth cascade;
drop role web;
drop role authenticated;
drop role anon;
drop schema extensions cascade;
