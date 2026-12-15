-- Automatic schedule emails. Safe to run more than once.
-- Replace PROJECT_REF below with your Supabase project reference before running.

alter table settings add column if not exists auto_send boolean not null default false;
alter table settings add column if not exists auto_day int not null default 0 check (auto_day between 0 and 6); -- 0 = Sunday
alter table settings add column if not exists auto_time text not null default '18:00';
alter table settings add column if not exists timezone text not null default 'UTC';
alter table settings add column if not exists last_auto_week date;
alter table settings add column if not exists last_auto_result text default '';
alter table settings add column if not exists app_url text default '';

-- One-off sends the manager schedules for a date and time.
create table if not exists email_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'schedule' check (kind in ('schedule','open')),
  week_start date,
  send_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  result text default '',
  sent_at timestamptz,
  created_at timestamptz default now()
);
alter table email_jobs enable row level security;
drop policy if exists jobs_manager on email_jobs;
create policy jobs_manager on email_jobs for all using (is_manager()) with check (is_manager());
grant select, insert, update, delete on table public.email_jobs to authenticated, service_role;

-- Every 5 minutes, ask the send-schedule function to send anything that is due.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('send-schedule-emails', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/send-schedule',
    body := '{"type":"cron"}'::jsonb,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 60000
  )
$$);

notify pgrst, 'reload schema';
