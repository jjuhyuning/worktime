-- worktime: Supabase SQL Editor에 붙여넣고 Run
-- 로그인한 본인 데이터만 읽고 쓸 수 있도록 RLS 적용

create table if not exists public.work_days (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date       date not null,
  type       text check (type in ('정상','오전반차','오후반차','연차')),
  plan_in    text,
  plan_out   text,
  act_in     text,
  act_out    text,
  memo       text,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists public.holiday_overrides (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date    date not null,
  name    text not null default '',
  removed boolean not null default false,
  primary key (user_id, date)
);

alter table public.work_days enable row level security;
alter table public.holiday_overrides enable row level security;

drop policy if exists "own rows" on public.work_days;
create policy "own rows" on public.work_days
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own rows" on public.holiday_overrides;
create policy "own rows" on public.holiday_overrides
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 로그인한 사용자에게 테이블 접근 권한 (RLS로 본인 행만 보임)
-- 최근 Supabase 프로젝트는 자동으로 주지 않아 "permission denied for table" 오류가 남
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.work_days to authenticated;
grant select, insert, update, delete on public.holiday_overrides to authenticated;
