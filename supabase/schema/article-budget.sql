-- ai-translator only. Shared family monthly and daily conservative reservation.
create table if not exists public.translator_article_budget (
 period text primary key,
 reserved_micros bigint not null check (reserved_micros>=0)
);
alter table public.translator_article_budget enable row level security;
revoke all on public.translator_article_budget from public, anon, authenticated;
grant select,insert,update on public.translator_article_budget to service_role;
create or replace function public.translator_reserve_article_budget(amount_micros integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d text := 'day:'||to_char(now() at time zone 'UTC','YYYY-MM-DD');
 m text := 'month:'||to_char(now() at time zone 'UTC','YYYY-MM');
 daily bigint; monthly bigint;
begin
 if amount_micros is null or amount_micros < 1 or amount_micros > 350000 then return false; end if;
 -- One transaction lock for the shared family budget across all concurrent calls.
 perform pg_catalog.pg_advisory_xact_lock(60312026);
 select reserved_micros into daily from public.translator_article_budget where period=d;
 select reserved_micros into monthly from public.translator_article_budget where period=m;
 if coalesce(daily,0)+amount_micros>350000 or coalesce(monthly,0)+amount_micros>1000000 then return false; end if;
 insert into public.translator_article_budget(period,reserved_micros) values (d,amount_micros),(m,amount_micros)
 on conflict(period) do update set reserved_micros=public.translator_article_budget.reserved_micros+excluded.reserved_micros;
 return true;
end; $$;
revoke all on function public.translator_reserve_article_budget(integer) from public,anon,authenticated;
grant execute on function public.translator_reserve_article_budget(integer) to service_role;
