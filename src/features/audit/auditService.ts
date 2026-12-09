import { getSupabaseClient, type Database } from '@/services/supabase';

export type AuditLogRow = Database['public']['Tables']['audit_logs']['Row'];

export async function fetchAuditLogs(limit = 150): Promise<readonly AuditLogRow[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Erro ao carregar auditoria: ${error.message}`);
  }

  return data ?? [];
}
