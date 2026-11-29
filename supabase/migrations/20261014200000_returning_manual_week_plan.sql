begin;

-- S1-D: create-only week authoring for the S1-B cohort. Existing work is never replaced.
create table public.manual_week_plan_receipts (
 user_id uuid not null,
 exam_profile_id uuid not null,
 operation_id uuid not null,
 week_start_date date not null,
 request_hash text not null check(length(request_hash)=64),
 weekly_plan_id uuid not null,
 result jsonb not null,
 created_at timestamptz not null default now(),
 primary key(user_id,exam_profile_id,operation_id),
 unique(exam_profile_id,week_start_date),
 foreign key(exam_profile_id,user_id) references public.exam_profiles(id,user_id),
 foreign key(weekly_plan_id,user_id,exam_profile_id) references public.weekly_plans(id,user_id,exam_profile_id)
);
alter table public.manual_week_plan_receipts enable row level security;
revoke all on public.manual_week_plan_receipts from public,anon,authenticated,service_role;
grant select on public.manual_week_plan_receipts to authenticated,service_role,kpss_initial_plan_writer;
grant insert on public.manual_week_plan_receipts to kpss_initial_plan_writer;
create policy manual_week_receipt_read on public.manual_week_plan_receipts for select to authenticated,kpss_initial_plan_writer using(user_id=public.availability_actor_uid());
create policy manual_week_receipt_insert on public.manual_week_plan_receipts for insert to kpss_initial_plan_writer with check(user_id=public.availability_actor_uid());

create function kpss_s0_private.manual_week_inputs(p_profile uuid,p_week date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v jsonb; u uuid:=public.availability_actor_uid();
begin
 v:=kpss_s0_private.initial_plan_inputs(p_profile,p_week);
 return v||jsonb_build_object(
  'initialPlan',(select to_jsonb(p) from public.initial_manual_plan_receipts r join public.weekly_plans p on p.id=r.weekly_plan_id and p.user_id=r.user_id and p.exam_profile_id=r.exam_profile_id where r.user_id=u and r.exam_profile_id=p_profile),
  'topics',(select coalesce(jsonb_agg(to_jsonb(n) order by n.subject_id,n.sort_order,n.id),'[]') from public.curriculum_nodes n join public.user_subjects s on s.subject_id=n.subject_id where s.user_id=u and s.exam_profile_id=p_profile and s.status='active'));
end $$;

-- Reuse S1-B capacity/resource/date validation, scoping ONLY its first-plan conflict checks.
-- The full original input remains the revision source; earlier weeks are not deleted or filtered in storage.
create function kpss_s0_private.manual_week_scope(p_input jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 select p_input||jsonb_build_object(
  'allPlans',(select coalesce(jsonb_agg(p),'[]') from jsonb_array_elements(p_input->'allPlans') p where (p->>'week_start_date')::date<=(p_input->>'weekStart')::date+6 and (p->>'week_end_date')::date>=(p_input->>'weekStart')::date),
  'allCommitments',p_input->'tasks');
$$;

create function kpss_s0_private.manual_week_readiness(p_input jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare v jsonb; reasons jsonb;
begin
 v:=kpss_s0_private.initial_plan_readiness(kpss_s0_private.manual_week_scope(p_input));
 reasons:=v->'reasons';
 if p_input->'initialPlan'='null'::jsonb then reasons:=reasons||'"INITIAL_PLAN_REQUIRED"'::jsonb;
 elsif (p_input->>'weekStart')::date<(p_input#>>'{initialPlan,week_start_date}')::date then reasons:=reasons||'"WEEK_BEFORE_INITIAL_PLAN"'::jsonb; end if;
 if p_input#>>'{profile,status}' is distinct from 'active' then reasons:=reasons||'"PROFILE_NOT_ACTIVE"'::jsonb; end if;
 return v||jsonb_build_object('contractVersion','manual-week-plan-v1','reasons',reasons,'ready',jsonb_array_length(reasons)=0,
  'configurationRevision',encode(sha256(convert_to(p_input::text,'UTF8')),'hex'),
  'initialWeekStartDate',p_input#>'{initialPlan,week_start_date}',
  'topics',(select coalesce(jsonb_agg(jsonb_build_object('id',n->'id','subjectId',n->'subject_id','name',n->'name','nodeType',n->'node_type') order by (n->>'sort_order')::integer,n->>'id'),'[]') from jsonb_array_elements(p_input->'topics') n where n->>'is_active'='true'));
end $$;

create function kpss_s0_private.manual_week_preview(p_input jsonb,p_blocks jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare base jsonb; ready jsonb; stripped jsonb:='[]'; normalized jsonb:='[]'; errors jsonb; b jsonb; topic text; i integer:=0; hash text;
begin
 if jsonb_typeof(p_blocks) is distinct from 'array' then raise exception 'INVALID_MANUAL_WEEK_PLAN_PAYLOAD'; end if;
 for b in select value from jsonb_array_elements(p_blocks) loop
  stripped:=stripped||jsonb_build_array(case when jsonb_typeof(b)='object' then b-'topicId' else b end);
 end loop;
 base:=kpss_s0_private.initial_plan_preview(kpss_s0_private.manual_week_scope(p_input),stripped);
 ready:=kpss_s0_private.manual_week_readiness(p_input); errors:=base->'errors';
 for b in select value from jsonb_array_elements(p_blocks) loop
  topic:=b->>'topicId';
  if topic is not null and (jsonb_typeof(b->'topicId') is distinct from 'string' or not exists(select 1 from jsonb_array_elements(p_input->'topics') n where n->>'id'=topic and n->>'subject_id'=b->>'subjectId' and n->>'is_active'='true')) then
   errors:=errors||jsonb_build_array(jsonb_build_object('block',i,'field','topicId','code','INVALID_TOPIC'));
  end if;
  i:=i+1;
 end loop;
 -- Valid base blocks retain their original positions. Invalid drafts remain non-committable.
 i:=0;
 for b in select value from jsonb_array_elements(base->'blocks') loop
  normalized:=normalized||jsonb_build_array(b||jsonb_build_object('topicId',case when jsonb_array_length(base->'errors')=0 then p_blocks->i->'topicId' else 'null'::jsonb end));
  i:=i+1;
 end loop;
 hash:=encode(sha256(convert_to(jsonb_build_object('contractVersion','manual-week-plan-v1','profileId',p_input#>'{profile,id}','weekStartDate',p_input->'weekStart','blocks',normalized)::text,'UTF8')),'hex');
 return base||ready||jsonb_build_object('valid',(ready->>'ready')::boolean and jsonb_array_length(errors)=0,'errors',errors,'blocks',normalized,'reviewedPayloadHash',hash);
end $$;

create function public.manual_week_plan_readiness(p_exam_profile_id uuid,p_week_start date)
returns jsonb language sql stable security invoker set search_path='' as $$
 select kpss_s0_private.manual_week_readiness(kpss_s0_private.manual_week_inputs(p_exam_profile_id,p_week_start));
$$;
create function public.preview_manual_week_plan(p_exam_profile_id uuid,p_week_start date,p_blocks jsonb)
returns jsonb language sql stable security invoker set search_path='' as $$
 select kpss_s0_private.manual_week_preview(kpss_s0_private.manual_week_inputs(p_exam_profile_id,p_week_start),p_blocks);
$$;

create function public.create_manual_week_plan(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=public.availability_actor_uid(); p uuid; op uuid; w date; receipt public.manual_week_plan_receipts; input jsonb; review jsonb; plan public.weekly_plans; t public.tasks; b jsonb; ids jsonb:='[]'; result jsonb; request_hash text; title text;
begin
 if u is null then raise exception 'UNAUTHORIZED'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('intent','contractVersion','capabilityVersion','profileId','operationId','weekStartDate','expectedConfigurationRevision','reviewedPayloadHash','blocks'))
  or not(p_payload ?& array['intent','contractVersion','capabilityVersion','profileId','operationId','weekStartDate','expectedConfigurationRevision','reviewedPayloadHash','blocks']) then raise exception 'INVALID_MANUAL_WEEK_PLAN_PAYLOAD'; end if;
 if p_payload->>'intent' is distinct from 'create_manual_week_plan' or p_payload->>'contractVersion' is distinct from 'manual-week-plan-v1' or p_payload->'capabilityVersion' is distinct from '1'::jsonb then raise exception 'MANUAL_WEEK_PLAN_UNAVAILABLE'; end if;
 begin
  if jsonb_typeof(p_payload->'profileId') is distinct from 'string' or jsonb_typeof(p_payload->'operationId') is distinct from 'string' or jsonb_typeof(p_payload->'weekStartDate') is distinct from 'string' then raise exception 'invalid identifier'; end if;
  p:=(p_payload->>'profileId')::uuid; op:=(p_payload->>'operationId')::uuid; w:=(p_payload->>'weekStartDate')::date;
  if p is null or op is null or w is null or p_payload->>'weekStartDate'!~'^\d{4}-\d{2}-\d{2}$' then raise exception 'invalid identifier'; end if;
 exception when others then raise exception 'INVALID_MANUAL_WEEK_PLAN_PAYLOAD'; end;
 -- Same profile-first and actor activation protocol as S1-B/S0. Existing work is only read.
 perform pg_advisory_xact_lock(hashtextextended(u::text,18000));
 perform 1 from public.exam_profiles where id=p and user_id=u for update;
 if not found then raise exception 'EXAM_PROFILE_NOT_FOUND'; end if;
 request_hash:=encode(sha256(convert_to(p_payload::text,'UTF8')),'hex');
 select * into receipt from public.manual_week_plan_receipts where user_id=u and exam_profile_id=p and operation_id=op;
 if found then
  if receipt.request_hash<>request_hash then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
  return receipt.result;
 end if;
 if not exists(select 1 from public.exam_profiles where id=p and user_id=u and status='active') then raise exception 'EXAM_PROFILE_NOT_FOUND'; end if;
 perform 1 from public.exam_editions e join public.exams x on x.id=e.exam_id join public.exam_profiles ep on ep.exam_edition_id=e.id where ep.id=p for share of e,x;
 perform 1 from public.subjects s join public.user_subjects us on us.subject_id=s.id where us.exam_profile_id=p and us.user_id=u for share of s;
 perform 1 from public.exam_subjects es join public.exam_editions e on e.exam_id=es.exam_id join public.exam_profiles ep on ep.exam_edition_id=e.id where ep.id=p for share of es;
 perform 1 from public.curriculum_nodes n join public.user_subjects us on us.subject_id=n.subject_id where us.exam_profile_id=p and us.user_id=u for share of n;
 input:=kpss_s0_private.manual_week_inputs(p,w);
 review:=kpss_s0_private.manual_week_preview(input,p_payload->'blocks');
 if review->'reasons' ? 'PLAN_ALREADY_EXISTS' then raise exception 'PLAN_ALREADY_EXISTS'; end if;
 if review->'reasons' ? 'PROTECTED_COMMITMENT_EXISTS' then raise exception 'PROTECTED_COMMITMENT_EXISTS'; end if;
 if review->>'configurationRevision' is distinct from p_payload->>'expectedConfigurationRevision' then raise exception 'WEEK_PLAN_STALE'; end if;
 if review->>'reviewedPayloadHash' is distinct from p_payload->>'reviewedPayloadHash' then raise exception 'REVIEW_PAYLOAD_MISMATCH'; end if;
 if not (review->>'valid')::boolean then raise exception 'WEEK_PLAN_NOT_READY'; end if;
 insert into public.weekly_plans(user_id,exam_profile_id,week_start_date,week_end_date,available_minutes,planning_budget_minutes,planned_minutes,status,generation_version)
 values(u,p,w,w+6,(review->>'weeklyBudgetMinutes')::integer,(review->>'weeklyBudgetMinutes')::integer,(review->>'totalMinutes')::integer,'active',1) returning * into plan;
 for b in select value from jsonb_array_elements(review->'blocks') loop
  select s.name||coalesce(' · '||n.name,'')||' · '||case b->>'workMode' when 'book' then 'Kitap çalışması' when 'video' then 'Video çalışması' when 'questions' then 'Soru çözümü' when 'notes' then 'Not çalışması' when 'mock' then 'Deneme' else 'Tekrar' end into title from public.subjects s left join public.curriculum_nodes n on n.id=(b->>'topicId')::uuid and n.subject_id=s.id where s.id=(b->>'subjectId')::uuid;
  insert into public.tasks(user_id,exam_profile_id,weekly_plan_id,subject_id,curriculum_node_id,resource_id,task_type,work_mode,title,description,planned_date,estimated_minutes,importance,priority_score,status,source_reason,dedupe_key)
  values(u,p,plan.id,(b->>'subjectId')::uuid,(b->>'topicId')::uuid,(b->>'resourceId')::uuid,'custom',b->>'workMode',title,nullif(b->>'detail',''),(b->>'plannedDate')::date,(b->>'estimatedMinutes')::integer,'important',60,'ready','manual','week|'||op::text||'|'||jsonb_array_length(ids)::text) returning * into t;
  insert into public.task_progress(task_id,user_id,completed_minutes,actual_study_minutes) values(t.id,u,0,0);
  ids:=ids||jsonb_build_array(t.id);
 end loop;
 perform kpss_s0_private.validate_plan_delta(input,kpss_s0_private.planning_inputs(p,w));
 result:=jsonb_build_object('contractVersion','manual-week-plan-v1','operationId',op,'profileId',p,'weeklyPlanId',plan.id,'taskIds',ids,'weekStartDate',w,'blocks',review->'blocks','dayTotals',review->'dayTotals','totalMinutes',review->'totalMinutes','created',true);
 insert into public.manual_week_plan_receipts(user_id,exam_profile_id,operation_id,week_start_date,request_hash,weekly_plan_id,result) values(u,p,op,w,request_hash,plan.id,result);
 return result;
end $$;

create function public.manual_week_plan_operation(p_exam_profile_id uuid,p_operation_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare r jsonb;
begin
 if public.availability_actor_uid() is null then raise exception 'UNAUTHORIZED'; end if;
 perform 1 from public.exam_profiles where id=p_exam_profile_id and user_id=public.availability_actor_uid();
 if not found then raise exception 'EXAM_PROFILE_NOT_FOUND'; end if;
 select result into r from public.manual_week_plan_receipts where exam_profile_id=p_exam_profile_id and user_id=public.availability_actor_uid() and operation_id=p_operation_id;
 return jsonb_build_object('contractVersion','manual-week-plan-v1','outcome',case when r is null then 'unknown' else 'committed' end,'result',r);
end $$;

-- Existing NOLOGIN, NOINHERIT, NOBYPASSRLS S1-B role; no raw caller DML or role membership added.
grant create on schema public to kpss_initial_plan_writer;
alter function public.create_manual_week_plan(jsonb) owner to kpss_initial_plan_writer;
revoke create on schema public from kpss_initial_plan_writer;
revoke all on function public.manual_week_plan_readiness(uuid,date),public.preview_manual_week_plan(uuid,date,jsonb),public.create_manual_week_plan(jsonb),public.manual_week_plan_operation(uuid,uuid) from public,anon;
grant execute on function public.manual_week_plan_readiness(uuid,date),public.preview_manual_week_plan(uuid,date,jsonb),public.create_manual_week_plan(jsonb),public.manual_week_plan_operation(uuid,uuid) to authenticated,service_role;
revoke all on function kpss_s0_private.manual_week_inputs(uuid,date),kpss_s0_private.manual_week_scope(jsonb),kpss_s0_private.manual_week_readiness(jsonb),kpss_s0_private.manual_week_preview(jsonb,jsonb) from public,anon;
grant execute on function kpss_s0_private.manual_week_inputs(uuid,date),kpss_s0_private.manual_week_scope(jsonb),kpss_s0_private.manual_week_readiness(jsonb),kpss_s0_private.manual_week_preview(jsonb,jsonb) to authenticated,service_role,kpss_initial_plan_writer;
notify pgrst,'reload schema';
commit;
