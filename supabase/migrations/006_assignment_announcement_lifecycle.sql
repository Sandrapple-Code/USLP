alter table public.assignments
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

alter table public.announcements
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_assignments_archived
  on public.assignments(archived_at);

create index if not exists idx_announcements_archived
  on public.announcements(archived_at);

create or replace function public.set_lms_record_archived(
  p_entity_type text,
  p_entity_id uuid,
  p_actor_id uuid,
  p_archived boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_table text;
  v_old_record jsonb;
  v_new_record jsonb;
  v_title text;
  v_actor_email text;
  v_actor_role public.user_role;
  v_action text;
  v_now timestamptz := clock_timestamp();
begin
  if p_actor_id is null or p_archived is null then
    raise exception 'Actor and archive state are required.';
  end if;

  v_table := case p_entity_type
    when 'assignment' then 'assignments'
    when 'announcement' then 'announcements'
    else null
  end;
  if v_table is null then
    raise exception 'Unsupported LMS entity type.';
  end if;

  select email, role
    into v_actor_email, v_actor_role
    from public.profiles
    where id = p_actor_id;

  if not found or v_actor_role not in ('admin', 'teacher') then
    raise exception 'An administrator or teacher profile is required.';
  end if;

  execute format(
    'select to_jsonb(t), t.title from public.%I t where t.id = $1 for update',
    v_table
  )
    into v_old_record, v_title
    using p_entity_id;

  if v_old_record is null then
    raise exception using errcode = 'P0002', message = 'LMS record not found.';
  end if;

  if ((v_old_record ->> 'archived_at') is not null) = p_archived then
    return jsonb_build_object(
      'entityType', p_entity_type,
      'record', v_old_record,
      'changed', false
    );
  end if;

  execute format(
    'update public.%I as t
     set archived_at = $1, archived_by = $2, updated_at = $3
     where t.id = $4
     returning to_jsonb(t)',
    v_table
  )
    into v_new_record
    using case when p_archived then v_now else null end,
          case when p_archived then p_actor_id else null end,
          v_now,
          p_entity_id;

  v_action := case
    when p_entity_type = 'assignment' and p_archived then 'ARCHIVE_ASSIGNMENT'
    when p_entity_type = 'assignment' then 'RESTORE_ASSIGNMENT'
    when p_archived then 'ARCHIVE_ANNOUNCEMENT'
    else 'RESTORE_ANNOUNCEMENT'
  end;

  insert into public.audit_logs (
    actor_id,
    actor_email,
    actor_role,
    action,
    entity_type,
    entity_id,
    summary,
    old_values,
    new_values
  )
  values (
    p_actor_id,
    v_actor_email,
    v_actor_role,
    v_action,
    p_entity_type,
    p_entity_id::text,
    case
      when p_archived then format('Archived %s "%s".', p_entity_type, v_title)
      else format('Restored %s "%s".', p_entity_type, v_title)
    end,
    v_old_record,
    v_new_record
  );

  return jsonb_build_object(
    'entityType', p_entity_type,
    'record', v_new_record,
    'changed', true
  );
end;
$$;

create or replace function public.update_lms_record_metadata(
  p_entity_type text,
  p_entity_id uuid,
  p_actor_id uuid,
  p_values jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old_record jsonb;
  v_new_record jsonb;
  v_actor_email text;
  v_actor_role public.user_role;
  v_title text;
  v_action text;
  v_now timestamptz := clock_timestamp();
begin
  if p_actor_id is null or jsonb_typeof(p_values) <> 'object' then
    raise exception 'Actor and metadata values are required.';
  end if;

  select email, role
    into v_actor_email, v_actor_role
    from public.profiles
    where id = p_actor_id;

  if not found or v_actor_role not in ('admin', 'teacher') then
    raise exception 'An administrator or teacher profile is required.';
  end if;

  if p_entity_type = 'assignment' then
    v_title := nullif(btrim(p_values ->> 'title'), '');
    if v_title is null
      or nullif(btrim(p_values ->> 'description'), '') is null
      or nullif(p_values ->> 'dueDate', '') is null
      or nullif(p_values ->> 'maxMarks', '') is null
      or (p_values ->> 'maxMarks')::numeric <= 0
      or (p_values ->> 'maxMarks')::numeric > 100 then
      raise exception 'Assignment title, instructions, due date, and marks between 0 and 100 are required.';
    end if;

    select to_jsonb(a)
      into v_old_record
      from public.assignments a
      where a.id = p_entity_id
      for update;

    if v_old_record is null then
      raise exception using errcode = 'P0002', message = 'Assignment not found.';
    end if;

    if exists (
      select 1
      from public.submissions s
      where s.assignment_id = p_entity_id
        and s.marks_awarded > (p_values ->> 'maxMarks')::numeric
    ) then
      raise exception 'Maximum marks cannot be lower than marks already awarded.';
    end if;

    update public.assignments as a
      set title = v_title,
          description = btrim(p_values ->> 'description'),
          due_date = (p_values ->> 'dueDate')::timestamptz,
          max_marks = (p_values ->> 'maxMarks')::numeric,
          updated_at = v_now
      where a.id = p_entity_id
      returning to_jsonb(a) into v_new_record;

    v_action := 'UPDATE_ASSIGNMENT';
  elsif p_entity_type = 'announcement' then
    v_title := nullif(btrim(p_values ->> 'title'), '');
    if v_title is null
      or nullif(btrim(p_values ->> 'body'), '') is null
      or coalesce(p_values ->> 'priority', '') not in ('Normal', 'Important', 'Urgent') then
      raise exception 'Announcement title, message, and valid priority are required.';
    end if;

    select to_jsonb(a)
      into v_old_record
      from public.announcements a
      where a.id = p_entity_id
      for update;

    if v_old_record is null then
      raise exception using errcode = 'P0002', message = 'Announcement not found.';
    end if;

    update public.announcements as a
      set title = v_title,
          body = btrim(p_values ->> 'body'),
          priority = p_values ->> 'priority',
          updated_at = v_now
      where a.id = p_entity_id
      returning to_jsonb(a) into v_new_record;

    v_action := 'UPDATE_ANNOUNCEMENT';
  else
    raise exception 'Unsupported LMS entity type.';
  end if;

  insert into public.audit_logs (
    actor_id,
    actor_email,
    actor_role,
    action,
    entity_type,
    entity_id,
    summary,
    old_values,
    new_values
  )
  values (
    p_actor_id,
    v_actor_email,
    v_actor_role,
    v_action,
    p_entity_type,
    p_entity_id::text,
    format('Updated %s "%s".', p_entity_type, v_title),
    v_old_record,
    v_new_record
  );

  return jsonb_build_object(
    'entityType', p_entity_type,
    'record', v_new_record,
    'changed', true
  );
end;
$$;

create or replace function public.reject_archived_assignment_submission()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_archived_at timestamptz;
begin
  -- Serialize this check with the archive RPC's row update.
  select archived_at
    into v_archived_at
    from public.assignments
    where id = new.assignment_id
    for update;

  if not found then
    raise exception using errcode = '23503', message = 'Assignment not found.';
  end if;

  if v_archived_at is not null then
    raise exception using errcode = 'P0001', message = 'This assignment is archived and no longer accepts submissions.';
  end if;

  return new;
end;
$$;

drop trigger if exists submissions_reject_archived_assignment_insert on public.submissions;
drop trigger if exists submissions_reject_archived_assignment_update on public.submissions;

create trigger submissions_reject_archived_assignment_insert
  before insert on public.submissions
  for each row
  execute function public.reject_archived_assignment_submission();

create trigger submissions_reject_archived_assignment_update
  before update of assignment_id on public.submissions
  for each row
  execute function public.reject_archived_assignment_submission();

revoke all on function public.set_lms_record_archived(text, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_lms_record_archived(text, uuid, uuid, boolean) to service_role;

revoke all on function public.update_lms_record_metadata(text, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.update_lms_record_metadata(text, uuid, uuid, jsonb) to service_role;

revoke all on function public.reject_archived_assignment_submission() from public, anon, authenticated;
