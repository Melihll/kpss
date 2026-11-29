-- Insert immediately before the original S0 start_task definition, inside 20261010210000's transaction.
-- Its recipient role and schema CREATE grant have already been created by the original migration.
do $db48_owner_bridge$
begin
 if current_user<>'postgres' or session_user<>'postgres'
    or has_schema_privilege('kpss_session_writer','public','CREATE')
    or pg_has_role('postgres','kpss_session_writer','SET')
    or pg_has_role('postgres','kpss_session_writer','USAGE')
    or pg_has_role('kpss_session_writer','kpss_execution_writer','SET') then
   raise exception 'DB48_OWNER_BRIDGE_UNEXPECTED_ROLE_STATE';
 end if;
 if (select count(*) from pg_proc where oid in
       ('public.start_task(uuid)'::regprocedure,'public.cancel_study_session(uuid)'::regprocedure)
       and proowner='kpss_session_writer'::regrole and prosecdef
       and proconfig=array['search_path=""']
       and strpos(prosrc,'p0_session_integrity.actor_uid()')>0)<>2 then
   raise exception 'DB48_OWNER_BRIDGE_UNEXPECTED_FUNCTION_STATE';
 end if;
 if not exists(select from pg_roles where rolname='kpss_execution_writer'
       and not (rolcanlogin or rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb))
    or not has_schema_privilege('kpss_execution_writer','public','CREATE') then
   raise exception 'DB48_OWNER_BRIDGE_UNEXPECTED_RECIPIENT';
 end if;

 -- The already restricted DB48 owner hands over only the two RPCs that S0
 -- replaces. SET-only membership is scoped to these statements in this transaction.
 grant kpss_execution_writer to kpss_session_writer with inherit false,set true;
 grant kpss_session_writer to postgres with inherit false,set true;
 set local role kpss_session_writer;
 alter function public.start_task(uuid) owner to kpss_execution_writer;
 alter function public.cancel_study_session(uuid) owner to kpss_execution_writer;
 reset role;
 revoke kpss_session_writer from postgres granted by postgres;
 revoke kpss_execution_writer from kpss_session_writer granted by postgres;
 -- DB48 Start calls start_task. Once the caller is no longer the owner,
 -- preserve that existing function-to-function edge explicitly.
 grant execute on function public.start_task(uuid) to kpss_session_writer;
 if pg_has_role('postgres','kpss_session_writer','SET')
    or pg_has_role('postgres','kpss_session_writer','USAGE')
    or pg_has_role('kpss_session_writer','kpss_execution_writer','SET')
    or not has_function_privilege('kpss_session_writer','public.start_task(uuid)','EXECUTE') then
   raise exception 'DB48_OWNER_BRIDGE_TEMPORARY_MEMBERSHIP_REMAINED';
 end if;
end $db48_owner_bridge$;
