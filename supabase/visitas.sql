-- Ejecutar una sola vez en Supabase SQL Editor para habilitar el conteo anónimo.
-- Se guardan totales por día y categoría general del dispositivo, sin identificadores.

create table if not exists public.site_visitor_counts (
  visit_date date not null,
  device_type text not null check (device_type in ('mobile', 'desktop')),
  visitor_count bigint not null default 0 check (visitor_count >= 0),
  primary key (visit_date, device_type)
);

alter table public.site_visitor_counts enable row level security;
revoke all on table public.site_visitor_counts from public, anon, authenticated;

create or replace function public.record_site_visitor(p_device_type text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_device_type is null or p_device_type not in ('mobile', 'desktop') then
    raise exception 'Invalid device type' using errcode = '22023';
  end if;

  insert into public.site_visitor_counts (visit_date, device_type, visitor_count)
  values ((pg_catalog.now() at time zone 'America/Mexico_City')::date, p_device_type, 1)
  on conflict (visit_date, device_type)
  do update set visitor_count = public.site_visitor_counts.visitor_count + 1;
end;
$$;

create or replace function public.get_site_visitor_counts()
returns table (visit_date date, device_type text, visitor_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select counts.visit_date, counts.device_type, counts.visitor_count
  from public.site_visitor_counts as counts
  where counts.visit_date >= ((pg_catalog.now() at time zone 'America/Mexico_City')::date - 29)
    and (auth.jwt() -> 'app_metadata' ->> 'role') = 'floristeria'
  order by counts.visit_date desc, counts.device_type;
$$;

revoke all on function public.record_site_visitor(text) from public, anon, authenticated;
grant execute on function public.record_site_visitor(text) to anon, authenticated;

revoke all on function public.get_site_visitor_counts() from public, anon, authenticated;
grant execute on function public.get_site_visitor_counts() to authenticated;
