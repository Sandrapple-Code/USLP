-- Student-owned study workspace: uploads and chat history are isolated by profile.

alter type public.document_category add value if not exists 'student_upload';

create index if not exists idx_documents_student_upload_owner
  on public.documents(uploaded_by, document_type, processing_status);

create table if not exists public.study_chat_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  intent text,
  citations jsonb not null default '[]'::jsonb,
  used_db_context boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_study_chat_history_user
  on public.study_chat_history(user_id, created_at desc);

alter table public.study_chat_history enable row level security;

drop policy if exists study_chat_history_self_only on public.study_chat_history;
create policy study_chat_history_self_only on public.study_chat_history
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.search_student_document_chunks(
  p_owner_id uuid,
  query_embedding vector(768),
  query_text text default '',
  match_threshold float default 0.24,
  match_count int default 12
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
      greatest(least(match_count, 30) * 4, 24) as candidate_limit,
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
    where d.uploaded_by = p_owner_id
      and d.document_type::text = 'student_upload'
      and d.processing_status = 'Indexed successfully'
      and d.archived_at is null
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
      coalesce(0.72 / (60.0 + sem.sem_rank), 0.0) +
      coalesce(0.28 / (60.0 + lex.lex_rank), 0.0) +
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
  limit least(greatest(match_count, 1), 30);
$$;

revoke all on function public.search_student_document_chunks(uuid, vector, text, double precision, integer)
  from public, anon, authenticated;
grant execute on function public.search_student_document_chunks(uuid, vector, text, double precision, integer)
  to service_role;

notify pgrst, 'reload schema';
