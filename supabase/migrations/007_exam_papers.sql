-- ============================================================================
-- MIT MANIPAL UNIFIED ACADEMIC PLATFORM
-- Migration 007: RAG-Grounded Mid-Sem & End-Sem Exam Question Paper Generator
-- Execute in Supabase Dashboard -> SQL Editor AFTER 001..006
-- ============================================================================

create table if not exists public.exam_papers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  subject_code text not null,
  subject_name text not null,
  exam_type text not null check (exam_type in ('Mid-Sem', 'End-Sem')),
  semester_label text not null,
  department_label text not null,
  exam_date_label text not null,
  exam_session_label text,
  total_marks integer not null,
  duration_mins integer not null,
  topics text[] not null default '{}',
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  blueprint jsonb not null,
  sections jsonb not null,
  source_citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_exam_papers_user on public.exam_papers(user_id, created_at desc);
create index if not exists idx_exam_papers_subject on public.exam_papers(subject_id, exam_type);

alter table public.exam_papers enable row level security;

drop policy if exists "Users can view their own generated exam papers" on public.exam_papers;
create policy "Users can view their own generated exam papers"
  on public.exam_papers
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own generated exam papers" on public.exam_papers;
create policy "Users can insert their own generated exam papers"
  on public.exam_papers
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own generated exam papers" on public.exam_papers;
create policy "Users can delete their own generated exam papers"
  on public.exam_papers
  for delete
  using (auth.uid() = user_id);
