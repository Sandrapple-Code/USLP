# Render deployment

## 1. Prepare Supabase

Create a Supabase project, then run the migrations in order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_hybrid_semantic_search.sql`
4. `supabase/migrations/004_lms_material_lifecycle.sql`
5. `supabase/migrations/005_restrict_academic_history_deletes.sql`
6. `supabase/migrations/006_assignment_announcement_lifecycle.sql`
7. `supabase/migrations/007_student_study_workspace.sql`

For an existing deployment that has already applied migrations 001–006, apply
only migration 007 before deploying this student study workspace. Do not rerun
the initial schema migration against an existing database.

The first migration enables `pgvector` and creates the 768-dimensional vector
store and cosine-search RPC. The third migration adds full-text indexing and
the hybrid semantic/keyword search RPC. The seventh migration adds the
student-upload document type, owner-scoped vector search, and private study
chat history. Keep the Supabase service-role key private; it belongs only in
Render's server environment.

## 2. Deploy the Render Blueprint

Push this repository to GitHub, then in Render choose **New → Blueprint** and
select the repository. Render reads `render.yaml` to build the Vite frontend
and run the Express server as one web service.

When prompted, enter these values from Supabase and Google AI Studio:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY`

Do not commit these values to the repository or add them to a client-side
`VITE_*` variable. Render supplies `PORT` automatically.

## 3. Verify

- Wait for the service health check at `/api/health` to pass.
- Create a student account and confirm it is signed in immediately without an
  email-confirmation step.
- Upload a PDF, Word, Markdown, or text study document. Wait for its processing
  status to become **Indexed successfully**, then test semantic search, AI chat,
  and practice-test generation.
- Verify isolation with two test student accounts: each account should only see
  and retrieve documents uploaded to its own study library.
- Confirm existing academic records remain unchanged.

The free Render plan may spin down when idle. Its local filesystem is
ephemeral, so uploaded source files must remain in Supabase Storage (as the
application is configured to do); do not rely on files written to the Render
instance persisting across deploys or restarts.
