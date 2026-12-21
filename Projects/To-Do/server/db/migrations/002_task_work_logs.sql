-- Daily work log per task: one row per (task, date). Powers the In-Progress matrix page.
-- An "X" in the matrix = a row here; the note is the description of work done that day.
-- Run in the Supabase SQL Editor.

create table if not exists task_work_logs (
  id         uuid primary key default uuid_generate_v4(),
  task_id    uuid not null references tasks(id) on delete cascade,
  work_date  date not null,
  note       text not null default '',
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  unique (task_id, work_date)
);

create index if not exists idx_task_work_logs_task_id   on task_work_logs(task_id);
create index if not exists idx_task_work_logs_work_date on task_work_logs(work_date);

create trigger task_work_logs_updated_at
  before update on task_work_logs
  for each row execute procedure set_updated_at();

alter table task_work_logs enable row level security;
create policy "Service role full access" on task_work_logs
  using (true) with check (true);
