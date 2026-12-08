import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnvConfig, getEnvStatus } from './env.ts';

let cachedAdminClient: SupabaseClient | null = null;
let cachedAnonClient: SupabaseClient | null = null;

/**
 * Server-side Supabase Admin client (Service Role).
 * NEVER expose this client or its key to the browser.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const status = getEnvStatus();
  if (!status.isSupabaseConfigured) return null;
  if (!cachedAdminClient) {
    const cfg = getEnvConfig();
    cachedAdminClient = createClient(cfg.supabaseUrl, cfg.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAdminClient;
}

/**
 * Server-side Supabase Anon client for user credential sign-in.
 */
export function getSupabaseAuthClient(): SupabaseClient | null {
  const status = getEnvStatus();
  if (!status.isSupabaseConfigured) return null;
  if (!cachedAnonClient) {
    const cfg = getEnvConfig();
    cachedAnonClient = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAnonClient;
}

export interface DatabaseReadiness {
  connected: boolean;
  schemaReady: boolean;
  hasAdminAccount: boolean;
  storageReady: boolean;
  storageError?: string;
  error?: string;
}

export async function checkDatabaseReadiness(): Promise<DatabaseReadiness> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return {
      connected: false,
      schemaReady: false,
      hasAdminAccount: false,
      storageReady: false,
      error: 'Supabase environment variables are not configured.',
    };
  }

  try {
    const { count, error, status, statusText } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin');

    if (error) {
      const missingTable =
        error.message.toLowerCase().includes('does not exist') ||
        error.code === '42P01' ||
        error.code === 'PGRST205';
      const databaseError =
        [
          status > 0 && `HTTP ${status}${statusText ? ` ${statusText}` : ''}`,
          error.message && `message: ${error.message}`,
          error.code && `code: ${error.code}`,
          error.details && `details: ${error.details}`,
          error.hint && `hint: ${error.hint}`,
        ]
          .filter(Boolean)
          .join('; ') || 'Supabase returned a database error without details.';
      return {
        connected: !error.message.toLowerCase().includes('fetch failed'),
        schemaReady: false,
        hasAdminAccount: false,
        storageReady: false,
        error: missingTable
          ? 'Database tables not found. Please execute migrations 001_initial_schema.sql, 002_rls_policies.sql, and 003_hybrid_semantic_search.sql in Supabase SQL Editor.'
          : databaseError,
      };
    }

    // Check core storage buckets
    const { data: buckets, error: bucketErr } = await admin.storage.listBuckets();
    const bucketIds = new Set((buckets ?? []).map((b) => b.id));
    const requiredBuckets = [
      'academic-materials',
      'recorded-lectures',
      'pyq-papers',
      'admission-docs',
      'student-submissions',
    ];
    const missingBuckets = requiredBuckets.filter((id) => !bucketIds.has(id));
    const storageReady = !bucketErr && missingBuckets.length === 0;
    const storageError =
      bucketErr?.message ||
      (missingBuckets.length > 0
        ? `Required storage buckets not found: ${missingBuckets.join(', ')}`
        : undefined);

    return {
      connected: true,
      schemaReady: true,
      hasAdminAccount: (count ?? 0) > 0,
      storageReady,
      storageError,
    };
  } catch (err) {
    return {
      connected: false,
      schemaReady: false,
      hasAdminAccount: false,
      storageReady: false,
      error: err instanceof Error ? err.message : 'Unable to reach Supabase instance.',
    };
  }
}
