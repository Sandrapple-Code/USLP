-- Reversible LMS material archives. Existing records remain active by default.
alter table public.course_materials
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

alter table public.documents
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

alter table public.lectures
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

alter table public.pyq_papers
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

alter table public.admission_documents
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references public.profiles(id) on delete set null;

create index if not exists idx_course_materials_archived
  on public.course_materials(archived_at);

create index if not exists idx_documents_archived
  on public.documents(archived_at);

create or replace function public.set_content_record_archived(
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
  v_document_id uuid;
  v_old_document jsonb;
  v_new_document jsonb;
  v_now timestamptz := clock_timestamp();
  v_has_active_reference boolean;
  v_actor_email text;
  v_actor_role public.user_role;
  v_action text;
begin
  if p_actor_id is null or p_archived is null then
    raise exception 'Actor and archive state are required.';
  end if;

  v_table := case p_entity_type
    when 'course_material' then 'course_materials'
    when 'lecture' then 'lectures'
    when 'pyq_paper' then 'pyq_papers'
    else null
  end;
  if v_table is null then
    raise exception 'Unsupported content entity type.';
  end if;

  select email, role
    into v_actor_email, v_actor_role
    from public.profiles
    where id = p_actor_id;

  if not found then
    raise exception 'Administrator profile not found.';
  end if;

  execute format(
    'select to_jsonb(t), t.title, t.document_id from public.%I t where t.id = $1 for update',
    v_table
  )
    into v_old_record, v_title, v_document_id
    using p_entity_id;

  if v_old_record is null then
    raise exception using errcode = 'P0002', message = 'Content record not found.';
  end if;

  if ((v_old_record ->> 'archived_at') is not null) = p_archived then
    return jsonb_build_object(
      'entityType', p_entity_type,
      'record', v_old_record,
      'changed', false
    );
  end if;

  if p_entity_type = 'pyq_paper' then
    execute format(
      'update public.%I as t
       set archived_at = $1, archived_by = $2
       where t.id = $3
       returning to_jsonb(t)',
      v_table
    )
      into v_new_record
      using case when p_archived then v_now else null end, case when p_archived then p_actor_id else null end, p_entity_id;
  else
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
  end if;

  if v_document_id is not null then
    select to_jsonb(d)
      into v_old_document
      from public.documents d
      where d.id = v_document_id
      for update;

    select
      exists (
        select 1 from public.course_materials cm
        where cm.document_id = v_document_id and cm.archived_at is null
      )
      or exists (
        select 1 from public.lectures l
        where l.document_id = v_document_id and l.archived_at is null
      )
      or exists (
        select 1 from public.pyq_papers p
        where p.document_id = v_document_id and p.archived_at is null
      )
      or exists (
        select 1 from public.admission_documents ad
        where ad.document_id = v_document_id and ad.archived_at is null
      )
      into v_has_active_reference;

    update public.documents as d
      set archived_at = case
            when v_has_active_reference then null
            else coalesce(d.archived_at, v_now)
          end,
          archived_by = case
            when v_has_active_reference then null
            else p_actor_id
          end,
          updated_at = v_now
      where d.id = v_document_id
      returning to_jsonb(d) into v_new_document;
  end if;

  v_action := case
    when p_entity_type = 'course_material' and p_archived then 'ARCHIVE_LMS_MATERIAL'
    when p_entity_type = 'course_material' then 'RESTORE_LMS_MATERIAL'
    when p_entity_type = 'lecture' and p_archived then 'ARCHIVE_LECTURE'
    when p_entity_type = 'lecture' then 'RESTORE_LECTURE'
    when p_entity_type = 'pyq_paper' and p_archived then 'ARCHIVE_PYQ'
    else 'RESTORE_PYQ'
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
    jsonb_build_object('record', v_old_record, 'document', v_old_document),
    jsonb_build_object('record', v_new_record, 'document', v_new_document)
  );

  return jsonb_build_object(
    'entityType', p_entity_type,
    'record', v_new_record,
    'changed', true
  );
end;
$$;

revoke all on function public.set_content_record_archived(text, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_content_record_archived(text, uuid, uuid, boolean) to service_role;

create or replace function public.match_document_chunks(
  query_embedding vector(768),
  match_threshold float default 0.35,
  match_count int default 8,
  filter_subject_ids uuid[] default null,
  filter_doc_types text[] default null,
  filter_semester_id uuid default null
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  document_type public.document_category,
  subject_id uuid,
  lecture_id uuid,
  topic text,
  source_filename text,
  timestamp_start_sec integer,
  timestamp_end_sec integer,
  metadata jsonb,
  similarity float
)
language sql
stable
as $$
  select
    dc.id,
    dc.document_id,
    dc.content,
    dc.document_type,
    dc.subject_id,
    dc.lecture_id,
    dc.topic,
    dc.source_filename,
    dc.timestamp_start_sec,
    dc.timestamp_end_sec,
    dc.metadata,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.document_chunks dc
  inner join public.documents d on d.id = dc.document_id
  where d.processing_status = 'Indexed successfully'
    and d.archived_at is null
    and (filter_subject_ids is null or dc.subject_id = any(filter_subject_ids))
    and (filter_doc_types is null or dc.document_type::text = any(filter_doc_types))
    and (filter_semester_id is null or dc.semester_id = filter_semester_id)
    and 1 - (dc.embedding <=> query_embedding) >= match_threshold
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;

create or replace function public.hybrid_search_document_chunks(
  query_embedding vector(768),
  query_text text default '',
  match_threshold float default 0.28,
  match_count int default 10,
  filter_subject_ids uuid[] default null,
  filter_doc_types text[] default null,
  filter_semester_id uuid default null,
  include_cross_subject_pyqs boolean default true,
  semantic_weight float default 0.72,
  lexical_weight float default 0.28
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  document_type public.document_category,
  subject_id uuid,
  lecture_id uuid,
  topic text,
  source_filename text,
  timestamp_start_sec integer,
  timestamp_end_sec integer,
  metadata jsonb,
  similarity float,
  lexical_score float,
  combined_score float,
  match_source text
)
language sql
stable
as $$
  with params as (
    select
      greatest(match_count * 4, 24) as candidate_limit,
      nullif(trim(coalesce(query_text, '')), '') as clean_query
  ),
  ts_q as (
    select
      case
        when p.clean_query is not null then websearch_to_tsquery('english', p.clean_query)
        else null::tsquery
      end as q
    from params p
  ),
  scoped_chunks as (
    select dc.*
    from public.document_chunks dc
    inner join public.documents d on d.id = dc.document_id
    where d.processing_status = 'Indexed successfully'
      and d.archived_at is null
      and (
        filter_subject_ids is null
        or dc.subject_id = any(filter_subject_ids)
        or (include_cross_subject_pyqs and dc.document_type = 'pyq_paper')
      )
      and (filter_doc_types is null or dc.document_type::text = any(filter_doc_types))
      and (filter_semester_id is null or dc.semester_id = filter_semester_id)
  ),
  semantic_candidates as (
    select
      sc.id,
      (1.0 - (sc.embedding <=> query_embedding))::float as sem_sim,
      row_number() over (order by sc.embedding <=> query_embedding asc) as sem_rank
    from scoped_chunks sc, params p
    where (1.0 - (sc.embedding <=> query_embedding)) >= match_threshold
    order by sc.embedding <=> query_embedding asc
    limit (select candidate_limit from params)
  ),
  lexical_candidates as (
    select
      sc.id,
      ts_rank_cd(sc.content_tsv, t.q)::float as lex_rank_score,
      row_number() over (order by ts_rank_cd(sc.content_tsv, t.q) desc) as lex_rank
    from scoped_chunks sc, ts_q t, params p
    where t.q is not null
      and sc.content_tsv @@ t.q
    order by ts_rank_cd(sc.content_tsv, t.q) desc
    limit (select candidate_limit from params)
  ),
  merged_ids as (
    select id from semantic_candidates
    union
    select id from lexical_candidates
  )
  select
    sc.id,
    sc.document_id,
    sc.content,
    sc.document_type,
    sc.subject_id,
    sc.lecture_id,
    sc.topic,
    sc.source_filename,
    sc.timestamp_start_sec,
    sc.timestamp_end_sec,
    sc.metadata,
    coalesce(sem.sem_sim, (1.0 - (sc.embedding <=> query_embedding))::float) as similarity,
    coalesce(lex.lex_rank_score, 0.0)::float as lexical_score,
    (
      coalesce(semantic_weight / (60.0 + sem.sem_rank), 0.0) +
      coalesce(lexical_weight / (60.0 + lex.lex_rank), 0.0) +
      coalesce(sem.sem_sim, (1.0 - (sc.embedding <=> query_embedding))::float) * 0.01
    )::float as combined_score,
    case
      when sem.id is not null and lex.id is not null then 'hybrid'
      when sem.id is not null then 'semantic'
      else 'keyword'
    end as match_source
  from merged_ids m
  inner join scoped_chunks sc on sc.id = m.id
  left join semantic_candidates sem on sem.id = m.id
  left join lexical_candidates lex on lex.id = m.id
  order by combined_score desc, similarity desc
  limit match_count;
$$;
