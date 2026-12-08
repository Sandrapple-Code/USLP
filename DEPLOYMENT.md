# Render deployment

## 1. Prepare Supabase

Create a Supabase project, then run these files in the SQL Editor in order:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_policies.sql`
3. `supabase/migrations/003_hybrid_semantic_search.sql`

The first migration enables `pgvector` and creates the 768-dimensional vector
store and cosine-search RPC. The third migration adds full-text indexing and
the hybrid semantic/keyword search RPC. Keep the Supabase service-role key
private; it belongs only in Render's server environment.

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
- Open `/api/system/status`; it should report Supabase configured and the
  database schema ready.
- Sign in as an administrator and confirm **System Settings → Vector Database**
  reports hybrid search ready.
- Upload an eligible PDF, Word, or text document, wait for its processing
  status to become **Indexed successfully**, then try a concept-based search.

The free Render plan may spin down when idle. Its local filesystem is
ephemeral, so uploaded source files must remain in Supabase Storage (as the
application is configured to do); do not rely on files written to the Render
instance persisting across deploys or restarts.
