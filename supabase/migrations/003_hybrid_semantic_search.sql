-- ============================================================================
-- MIT MANIPAL UNIFIED ACADEMIC PLATFORM
-- Migration 003: Hybrid Semantic + Lexical Vector Search (pgvector + tsvector RRF)
-- Execute in Supabase Dashboard -> SQL Editor AFTER 001 and 002
-- ============================================================================

-- 1. Add full-text search tsvector column + GIN index on document_chunks
alter table public.document_chunks
  add column if not exists content_tsv tsvector
  generated always as (
    to_tsvector(
      'english',
      coalesce(topic, '') || ' ' || coalesce(source_filename, '') || ' ' || content
    )
  ) stored;

create index if not exists idx_chunks_content_tsv
  on public.document_chunks
  using gin (content_tsv);

-- 2. Hybrid Semantic + Full-Text Search RPC using Reciprocal Rank Fusion (RRF)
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
