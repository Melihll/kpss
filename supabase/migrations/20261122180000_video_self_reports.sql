begin;

-- Personal declarations have no join into observed progress or plan evidence.
create table public.video_self_report_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_profile_id uuid not null,
  resource_id uuid not null,
  catalog_video_id uuid not null,
  playlist_id uuid not null,
  youtube_video_id text not null,
  operation_id uuid not null,
  session_id uuid,
  revision integer not null check (revision > 0),
  status text not null check (status in ('completed','partial','withdrawn')),
  position_seconds integer,
  reported_at timestamptz not null default clock_timestamp(),
  request jsonb not null,
  primary key (user_id,operation_id),
  unique (user_id,exam_profile_id,resource_id,catalog_video_id,revision),
  check ((status='partial' and position_seconds is not null and position_seconds>=0)
    or (status in ('completed','withdrawn') and position_seconds is null))
);
alter table public.video_self_report_events enable row level security;
revoke all on public.video_self_report_events from public,anon,authenticated,service_role;

create function public.list_video_self_reports(p_profile uuid,p_resource uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists(
    select from public.resources r join public.exam_profiles p on p.id=r.exam_profile_id and p.user_id=r.user_id
    where r.id=p_resource and p.id=p_profile and p.user_id=actor and p.status='active'
  ) then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(latest)-'request'-'user_id'-'session_id' order by latest.reported_at desc)
    from (
      select distinct on (e.catalog_video_id) e.*
      from public.video_self_report_events e
      join public.youtube_playlist_videos v on v.id=e.catalog_video_id and v.user_id=e.user_id
        and v.exam_profile_id=e.exam_profile_id and v.youtube_playlist_id=e.playlist_id
        and v.youtube_video_id=e.youtube_video_id and v.is_active
      where e.user_id=actor and e.exam_profile_id=p_profile and e.resource_id=p_resource
        and exists(select from public.topic_resource_links l
          join public.curriculum_nodes n on n.id=l.curriculum_node_id and n.is_active
          where l.user_id=actor and l.exam_profile_id=p_profile and l.resource_id=p_resource and l.youtube_playlist_id=e.playlist_id)
      order by e.catalog_video_id,e.revision desc
    ) latest
  ),'[]'::jsonb);
end $$;

create function public.save_video_self_report(
  p_profile uuid,p_resource uuid,p_playlist uuid,p_video uuid,p_youtube_id text,p_duration integer,
  p_session uuid,p_operation uuid,p_revision integer,p_status text,p_position integer
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  video public.youtube_playlist_videos;
  previous public.video_self_report_events;
  receipt public.video_self_report_events;
  payload jsonb;
begin
  if actor is null then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  perform 1 from auth.users where id=actor for key share nowait;
  if not found then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  perform 1 from public.exam_profiles where id=p_profile and user_id=actor and status='active' for update;
  if not found then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  perform 1 from public.resources where id=p_resource and user_id=actor and exam_profile_id=p_profile for share nowait;
  if not found then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  perform 1 from public.youtube_playlists where id=p_playlist and user_id=actor and exam_profile_id=p_profile for share;
  if not found then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  select * into video from public.youtube_playlist_videos
    where id=p_video and user_id=actor and exam_profile_id=p_profile and youtube_playlist_id=p_playlist and is_active for share;
  if not found then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  perform 1 from public.topic_resource_links l
    join public.curriculum_nodes n on n.id=l.curriculum_node_id and n.is_active
    where l.user_id=actor and l.exam_profile_id=p_profile and l.resource_id=p_resource and l.youtube_playlist_id=p_playlist
    order by l.id limit 1 for share of l,n;
  if not found then raise exception 'VIDEO_REPORT_SCOPE' using errcode='42501'; end if;
  -- An application conflict must reach the client as 409 without a transaction retry.
  if video.youtube_video_id is distinct from p_youtube_id or video.duration_seconds is distinct from p_duration
    then raise exception 'VIDEO_REPORT_CATALOG_CHANGED' using errcode='PT409'; end if;
  if p_operation is null or p_revision is null or p_revision<0 or p_status is null
    or p_status not in ('completed','partial','withdrawn')
    or (p_status='partial' and (p_position is null or p_position<0 or video.duration_seconds<=0 or p_position>video.duration_seconds))
    or (p_status<>'partial' and p_position is not null)
    then raise exception 'VIDEO_REPORT_INVALID' using errcode='22023'; end if;
  payload := jsonb_build_array(p_profile,p_resource,p_playlist,p_video,p_youtube_id,p_duration,p_session,p_revision,p_status,p_position);
  select * into receipt from public.video_self_report_events where user_id=actor and operation_id=p_operation;
  if found then
    if receipt.request is distinct from payload then raise exception 'VIDEO_REPORT_OPERATION_CONFLICT' using errcode='23505'; end if;
    return to_jsonb(receipt)-'request'-'user_id'-'session_id';
  end if;
  select * into previous from public.video_self_report_events
    where user_id=actor and exam_profile_id=p_profile and resource_id=p_resource
      and catalog_video_id=p_video
    order by revision desc limit 1;
  if p_revision<>coalesce(previous.revision,0) then raise exception 'VIDEO_REPORT_STALE' using errcode='PT409'; end if;
  if previous.revision is not null and (previous.youtube_video_id<>video.youtube_video_id or previous.playlist_id<>p_playlist)
    then raise exception 'VIDEO_REPORT_CATALOG_CHANGED' using errcode='PT409'; end if;
  if p_session is null and previous.revision is null
    then raise exception 'VIDEO_REPORT_SESSION_REQUIRED' using errcode='42501'; end if;
  if p_status='withdrawn' and (previous.revision is null or previous.status='withdrawn')
    then raise exception 'VIDEO_REPORT_INVALID' using errcode='22023'; end if;
  if p_session is not null and not exists(
    select from public.study_sessions s
    join public.tasks t on t.id=s.task_id and t.user_id=s.user_id and t.exam_profile_id=s.exam_profile_id
    where s.id=p_session and s.user_id=actor and s.exam_profile_id=p_profile
      and s.status='completed' and s.resource_id=p_resource
      and (t.work_mode='video' or t.canonical_boundary->>'kind'='full_video')
      and (t.canonical_boundary is null or
        (t.canonical_boundary->>'kind'='full_video' and t.canonical_boundary->>'videoId'=p_video::text))
  ) then raise exception 'VIDEO_REPORT_SESSION_REQUIRED' using errcode='42501'; end if;
  if exists(select from public.study_sessions where user_id=actor and exam_profile_id=p_profile and resource_id=p_resource and status='active')
    then raise exception 'VIDEO_REPORT_ACTIVE_SESSION' using errcode='PT409'; end if;
  insert into public.video_self_report_events
    (user_id,exam_profile_id,resource_id,catalog_video_id,playlist_id,youtube_video_id,
     operation_id,session_id,revision,status,position_seconds,request)
  values (actor,p_profile,p_resource,p_video,p_playlist,video.youtube_video_id,
    p_operation,coalesce(p_session,previous.session_id),p_revision+1,p_status,p_position,payload)
  returning * into receipt;
  return to_jsonb(receipt)-'request'-'user_id'-'session_id';
end $$;

revoke all on function public.list_video_self_reports(uuid,uuid),
  public.save_video_self_report(uuid,uuid,uuid,uuid,text,integer,uuid,uuid,integer,text,integer)
  from public,anon,authenticated,service_role;
grant execute on function public.list_video_self_reports(uuid,uuid),
  public.save_video_self_report(uuid,uuid,uuid,uuid,text,integer,uuid,uuid,integer,text,integer)
  to authenticated;
notify pgrst,'reload schema';
commit;
