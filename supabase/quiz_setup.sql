-- Quiz Quest：雲端存檔
-- 在問號群島、kiddolens 共用的那個 Supabase 專案（oyqsqtscblflfnutqayj）的 SQL Editor 執行一次即可。
-- 可以重複執行，不會清掉已經存在的資料。不會動到問號群島的 wenhao_* 資料表。

-- 每個帳號一份進度：全家每個玩家的金幣、貼紙、寫字星星、鑰匙、遊玩紀錄……整份存成 JSON
-- rev：每存一次加 1；兩台裝置同時存的時候，用它知道要先重讀、合併再存，不會互相蓋掉
create table if not exists public.quiz_saves (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  rev        integer not null default 0,
  updated_at timestamptz not null default now()
);

-- 只能讀寫自己的資料
alter table public.quiz_saves enable row level security;

drop policy if exists "quiz_saves own select" on public.quiz_saves;
drop policy if exists "quiz_saves own insert" on public.quiz_saves;
drop policy if exists "quiz_saves own update" on public.quiz_saves;
drop policy if exists "quiz_saves own delete" on public.quiz_saves;
create policy "quiz_saves own select" on public.quiz_saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "quiz_saves own insert" on public.quiz_saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "quiz_saves own update" on public.quiz_saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "quiz_saves own delete" on public.quiz_saves for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.quiz_saves from anon;
grant select, insert, update, delete on public.quiz_saves to authenticated;
