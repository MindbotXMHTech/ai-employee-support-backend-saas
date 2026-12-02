-- Latest AI session balance for each tenant before an exclusive timestamp.
-- Platform Admin uses the next Bangkok month's midnight so a calendar month
-- shows the base and top-up at the end of that month.

create index ai_session_events_tenant_created_idx
  on public.ai_session_events (tenant_id, created_at desc, id desc);

create or replace function public.list_ai_session_balances_as_of(p_before timestamptz)
returns table (
  tenant_id uuid,
  base_limit integer,
  base_used integer,
  topup_balance integer,
  topup_used integer,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_before is null then
    raise exception 'p_before is required' using errcode = '22023';
  end if;

  return query
  select distinct on (e.tenant_id)
    e.tenant_id,
    e.base_limit,
    e.base_used,
    e.topup_balance,
    e.topup_used,
    e.created_at
  from public.ai_session_events e
  where e.created_at < p_before
  order by e.tenant_id, e.created_at desc, e.id desc;
end;
$$;

revoke all on function public.list_ai_session_balances_as_of(timestamptz) from public, anon, authenticated;
grant execute on function public.list_ai_session_balances_as_of(timestamptz) to service_role;
