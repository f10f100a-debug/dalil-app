-- 20 ديسمبر (أبو مالك «نعم»): تنبيه «الليلة باردة» — تجربة لأجهزة near_live بس (الدالة dalil-cold)
create table if not exists public.cold_log (day date not null, who text not null, at timestamptz not null default now(), primary key (day, who));
alter table public.cold_log enable row level security;
-- كل يوم 4:41 العصر بتوقيت الرياض
select cron.schedule('dalil-cold','41 13 * * *', $$select net.http_post(url:='https://penhpgvjtxytgyrhmetg.supabase.co/functions/v1/dalil-cold?a=run', headers:=jsonb_build_object('x-cron-key',(select value from public.private_config where key='cron_key'),'content-type','application/json'), body:='{}'::jsonb, timeout_milliseconds:=60000)$$);
