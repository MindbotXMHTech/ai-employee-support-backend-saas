-- Read applied consumes and the base in force for one Bangkok date range.
-- Does not insert or spend. Empty result means the tenant has no quota row.

create index ai_session_events_tenant_created_at_idx
  on public.ai_session_events (tenant_id, created_at);

create or replace function public.get_ai_session_period_usage(
  p_tenant_id uuid,
  p_date_from date,
  p_date_to date
)
returns table (
  sessions_used bigint,
  base_limit integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
begin
  if p_tenant_id is null or p_date_from is null or p_date_to is null then
    raise exception 'tenant_id, date_from, and date_to are required' using errcode = '22023';
  end if;
  if p_date_from > p_date_to then
    raise exception 'date_from must not be after date_to' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.tenant_ai_session_quota q
    where q.tenant_id = p_tenant_id
  ) then
    return;
  end if;

  v_start := p_date_from::timestamp at time zone 'Asia/Bangkok';
  v_end := (p_date_to + 1)::timestamp at time zone 'Asia/Bangkok';

  return query
  select
    (
      select count(*)
      from public.ai_session_events e
      where e.tenant_id = p_tenant_id
        and e.op = 'consume'
        and e.outcome = 'applied'
        and e.created_at >= v_start
        and e.created_at < v_end
    ),
    coalesce(
      (
        select e.base_limit
        from public.ai_session_events e
        where e.tenant_id = p_tenant_id
          and e.op in ('set_base', 'reset_base')
          and e.outcome = 'applied'
          and e.created_at < v_end
        order by e.created_at desc, e.id desc
        limit 1
      ),
      (
        select q.base_limit
        from public.tenant_ai_session_quota q
        where q.tenant_id = p_tenant_id
      )
    );
end;
$$;

revoke all on function public.get_ai_session_period_usage(uuid, date, date) from public, anon, authenticated;
grant execute on function public.get_ai_session_period_usage(uuid, date, date) to service_role;
