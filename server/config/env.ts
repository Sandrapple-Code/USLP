export interface EnvStatus {
  supabaseUrlConfigured: boolean;
  supabaseAnonKeyConfigured: boolean;
  supabaseServiceRoleConfigured: boolean;
  geminiConfigured: boolean;
  isSupabaseConfigured: boolean;
  missingVars: string[];
}

function isRealValue(val: string | undefined, placeholders: string[] = []): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (placeholders.includes(trimmed)) return false;
  return true;
}

export function getEnvConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL ?? '').trim();
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY ?? '').trim();
  const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const geminiApiKey = (process.env.GEMINI_API_KEY ?? '').trim();

  return {
    port: Number(process.env.PORT) || 3000,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    geminiApiKey,
  };
}

export function getEnvStatus(): EnvStatus {
  const cfg = getEnvConfig();
  const supabaseUrlConfigured = isRealValue(cfg.supabaseUrl) && /^https?:\/\//i.test(cfg.supabaseUrl);
  const supabaseAnonKeyConfigured = isRealValue(cfg.supabaseAnonKey);
  const supabaseServiceRoleConfigured = isRealValue(cfg.supabaseServiceRoleKey);
  const geminiConfigured = isRealValue(cfg.geminiApiKey, ['MY_GEMINI_API_KEY']);

  const missingVars: string[] = [];
  if (!supabaseUrlConfigured) missingVars.push('SUPABASE_URL');
  if (!supabaseAnonKeyConfigured) missingVars.push('SUPABASE_ANON_KEY');
  if (!supabaseServiceRoleConfigured) missingVars.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!geminiConfigured) missingVars.push('GEMINI_API_KEY');

  return {
    supabaseUrlConfigured,
    supabaseAnonKeyConfigured,
    supabaseServiceRoleConfigured,
    geminiConfigured,
    isSupabaseConfigured:
      supabaseUrlConfigured && supabaseAnonKeyConfigured && supabaseServiceRoleConfigured,
    missingVars,
  };
}
