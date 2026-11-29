begin;

-- A recorded earlier plan also establishes an active profile created before manual receipts existed.
create or replace function kpss_s0_private.manual_week_readiness(p_input jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare
  v jsonb := kpss_s0_private.initial_plan_readiness(kpss_s0_private.manual_week_scope(p_input));
  reasons jsonb := v->'reasons';
  requested_week date := (p_input->>'weekStart')::date;
  established_week date := (p_input#>>'{initialPlan,week_start_date}')::date;
begin
  if established_week is null then
    select min((plan->>'week_start_date')::date) into established_week
    from jsonb_array_elements(p_input->'allPlans') as plans(plan)
    where plan->>'exam_profile_id' = p_input#>>'{profile,id}'
      and plan->>'user_id' = p_input#>>'{profile,user_id}'
      and plan->>'status' in ('active','completed')
      and (plan->>'week_end_date')::date < requested_week;
  end if;
  if established_week is null then reasons := reasons || '"INITIAL_PLAN_REQUIRED"'::jsonb;
  elsif requested_week < established_week then reasons := reasons || '"WEEK_BEFORE_INITIAL_PLAN"'::jsonb; end if;
  if p_input#>>'{profile,status}' is distinct from 'active' then reasons := reasons || '"PROFILE_NOT_ACTIVE"'::jsonb; end if;
  return v || jsonb_build_object(
    'contractVersion','manual-week-plan-v1', 'reasons',reasons, 'ready',jsonb_array_length(reasons)=0,
    'configurationRevision',encode(sha256(convert_to(p_input::text,'UTF8')),'hex'),
    'initialWeekStartDate',established_week,
    'topics',(select coalesce(jsonb_agg(jsonb_build_object('id',n->'id','subjectId',n->'subject_id','name',n->'name','nodeType',n->'node_type') order by (n->>'sort_order')::integer,n->>'id'),'[]') from jsonb_array_elements(p_input->'topics') n where n->>'is_active'='true')
  );
end $$;

commit;
