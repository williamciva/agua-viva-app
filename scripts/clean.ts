import { createAdminSupabaseClient } from './env';

async function deleteAllRows(
  actionName: string,
  fn: () => PromiseLike<{ error: { message: string } | null }>,
): Promise<void> {
  const { error } = await fn();
  if (error) {
    throw new Error(`Erro ao limpar ${actionName}: ${error.message}`);
  }
}

async function runClean(): Promise<void> {
  const supabase = createAdminSupabaseClient();

  // 1. Remove Storage files listed in public.attachments
  const { data: attachments, error: attListErr } = await supabase
    .from('attachments')
    .select('storage_path');

  if (attListErr) {
    throw new Error(`Erro ao listar anexos: ${attListErr.message}`);
  }

  const storagePaths = (attachments ?? []).map((a) => a.storage_path);
  for (let i = 0; i < storagePaths.length; i += 100) {
    const batch = storagePaths.slice(i, i + 100);
    const { error: removeErr } = await supabase.storage.from('attachments').remove(batch);
    if (removeErr) {
      throw new Error(`Erro ao remover arquivos do Storage: ${removeErr.message}`);
    }
  }

  await deleteAllRows('attachments', () =>
    supabase.from('attachments').delete().neq('id', '00000000-0000-0000-0000-000000000000'),
  );

  // 2. Remove audit logs
  await deleteAllRows('audit_logs', () =>
    supabase.from('audit_logs').delete().neq('id', '00000000-0000-0000-0000-000000000000'),
  );

  // 3. Remove payments and ledger entries (clear self-FK first)
  await deleteAllRows('ledger_payments', () =>
    supabase.from('ledger_payments').delete().neq('id', '00000000-0000-0000-0000-000000000000'),
  );

  await deleteAllRows('ledger_entries (vínculos)', () =>
    supabase
      .from('ledger_entries')
      .update({ related_entry_id: null })
      .not('related_entry_id', 'is', null),
  );

  await deleteAllRows('ledger_entries', () =>
    supabase.from('ledger_entries').delete().neq('id', ''),
  );

  // 4. Remove readings, costs, and periods
  await deleteAllRows('readings', () => supabase.from('readings').delete().neq('id', ''));
  await deleteAllRows('costs', () => supabase.from('costs').delete().neq('id', ''));
  await deleteAllRows('periods', () => supabase.from('periods').delete().neq('id', ''));

  // 5. Remove profile_members links and members (profiles/auth.users are preserved)
  await deleteAllRows('profile_members', () =>
    supabase
      .from('profile_members')
      .delete()
      .neq('profile_id', '00000000-0000-0000-0000-000000000000'),
  );
  await deleteAllRows('members', () => supabase.from('members').delete().neq('id', ''));

  console.log('Clean concluído com sucesso! Contas de usuários (profiles) preservadas.');
}

runClean().catch((err: unknown) => {
  console.error('Falha no clean:', err instanceof Error ? err.message : err);
  process.exit(1);
});
