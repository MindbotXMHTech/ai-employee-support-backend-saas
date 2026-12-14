-- Postgres cannot change a function's return row in place, so drop and create it.

drop function public.get_ai_session_quota(uuid);

create function public.get_ai_session_quota(tenant_id uuid)
returns table (
  base_limit integer,
  base_used integer,
  topup_balance integer,
  topup_used integer,
  updated_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if get_ai_session_quota.tenant_id is null then
    raise exception 'tenant_id is required' using errcode = '22023';
  end if;

  return query
  select q.base_limit, q.base_used, q.topup_balance, q.topup_used, q.updated_at
  from public.tenant_ai_session_quota q
  where q.tenant_id = get_ai_session_quota.tenant_id;
end;
$$;

revoke all on function public.get_ai_session_quota(uuid) from public, anon, authenticated;
grant execute on function public.get_ai_session_quota(uuid) to service_role;
