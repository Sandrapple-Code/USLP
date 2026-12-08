import { getSupabaseAdmin } from '../config/supabase.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';

export interface AuditLogInput {
  actor?: AuthenticatedUser | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
}

export async function logAuditEvent(input: AuditLogInput): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  try {
    await admin.from('audit_logs').insert({
      actor_id: input.actor?.id ?? null,
      actor_email: input.actor?.email ?? 'system',
      actor_role: input.actor?.role ?? null,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      summary: input.summary,
      old_values: input.oldValues ?? null,
      new_values: input.newValues ?? null,
    });
  } catch {
    // Non-fatal: do not crash primary transaction if audit log write transiently fails
  }
}
