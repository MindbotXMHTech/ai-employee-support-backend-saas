-- Platform Admin session screens read these two tables.
-- The tables stay revoked from service_role. These functions are the read path.
-- list_ai_session_events caps the page at 100 rows so the admin list cannot pull the whole ledger.

create index ai_session_events_created_at_idx
  on public.ai_session_events (created_at desc, id desc);

create or replace function public.list_ai_session_quotas()
returns table (
  tenant_id uuid,
  base_limit integer,
  base_used integer,
  topup_balance integer,
  topup_used integer,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    q.tenant_id,
    q.base_limit,
    q.base_used,
    q.topup_balance,
    q.topup_used,
    q.updated_at
  from public.tenant_ai_session_quota q
  order by q.tenant_id;
$$;

create or replace function public.list_ai_session_events(p_limit integer default 50)
returns table (
  id uuid,
  event_id text,
  tenant_id uuid,
  op text,
  outcome text,
  amount integer,
  delta bigint,
  base_limit integer,
  base_used integer,
  topup_balance integer,
  topup_used integer,
  remaining bigint,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id,
    e.event_id,
    e.tenant_id,
    e.op,
    e.outcome,
    e.amount,
    e.delta,
    e.base_limit,
    e.base_used,
    e.topup_balance,
    e.topup_used,
    e.remaining,
    e.created_at
  from public.ai_session_events e
  order by e.created_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke all on function public.list_ai_session_quotas() from public, anon, authenticated;
revoke all on function public.list_ai_session_events(integer) from public, anon, authenticated;

grant execute on function public.list_ai_session_quotas() to service_role;
grant execute on function public.list_ai_session_events(integer) to service_role;
