-- Run once in the Supabase SQL editor.
create table if not exists public.performance_reports (
  id bigint generated always as identity primary key,
  url text not null,
  analyzed_at timestamptz not null default now(),
  performance_score smallint not null check (performance_score between 0 and 100)
);

create index if not exists performance_reports_url_analyzed_at_idx
  on public.performance_reports (url, analyzed_at desc);

-- Only the backend (service role key) touches this table.
alter table public.performance_reports enable row level security;
