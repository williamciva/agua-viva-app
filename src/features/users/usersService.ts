import { getSupabaseClient, type Database, type UserRole } from '@/services/supabase';

export type ProfileRecord = Database['public']['Tables']['profiles']['Row'];
export type MemberSummary = Pick<
  Database['public']['Tables']['members']['Row'],
  'id' | 'name' | 'type' | 'active'
>;

export interface UserWithMembers {
  readonly profile: ProfileRecord;
  readonly memberIds: readonly string[];
}

export interface UsersDirectoryData {
  readonly users: readonly UserWithMembers[];
  readonly members: readonly MemberSummary[];
}

export async function fetchUsersDirectory(): Promise<UsersDirectoryData> {
  const supabase = getSupabaseClient();

  const [profilesRes, membersRes, linksRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('*')
      .order('active', { ascending: true })
      .order('display_name', { ascending: true }),
    supabase
      .from('members')
      .select('id, name, type, active')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase.from('profile_members').select('profile_id, member_id'),
  ]);

  if (profilesRes.error) {
    throw new Error(`Erro ao carregar usuários: ${profilesRes.error.message}`);
  }
  if (membersRes.error) {
    throw new Error(`Erro ao carregar sócios: ${membersRes.error.message}`);
  }
  if (linksRes.error) {
    throw new Error(`Erro ao carregar vínculos: ${linksRes.error.message}`);
  }

  const linksByProfile = new Map<string, string[]>();
  for (const link of linksRes.data ?? []) {
    const list = linksByProfile.get(link.profile_id) ?? [];
    list.push(link.member_id);
    linksByProfile.set(link.profile_id, list);
  }

  const users: UserWithMembers[] = (profilesRes.data ?? []).map((profile) => ({
    profile,
    memberIds: linksByProfile.get(profile.id) ?? [],
  }));

  return {
    users,
    members: membersRes.data ?? [],
  };
}

export async function updateUserAccess(params: {
  readonly profileId: string;
  readonly active: boolean;
  readonly role?: UserRole | null;
}): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.rpc('admin_update_user_access', {
    p_profile_id: params.profileId,
    p_active: params.active,
    p_role: params.role ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function syncProfileMembers(params: {
  readonly profileId: string;
  readonly currentMemberIds: readonly string[];
  readonly nextMemberIds: readonly string[];
}): Promise<void> {
  const supabase = getSupabaseClient();

  const currentSet = new Set(params.currentMemberIds);
  const nextSet = new Set(params.nextMemberIds);

  const toAdd = params.nextMemberIds.filter((id) => !currentSet.has(id));
  const toRemove = params.currentMemberIds.filter((id) => !nextSet.has(id));

  if (toAdd.length > 0) {
    const { error } = await supabase.from('profile_members').insert(
      toAdd.map((memberId) => ({
        profile_id: params.profileId,
        member_id: memberId,
      })),
    );
    if (error) {
      throw new Error(`Erro ao vincular sócios: ${error.message}`);
    }
  }

  if (toRemove.length > 0) {
    const { error } = await supabase
      .from('profile_members')
      .delete()
      .eq('profile_id', params.profileId)
      .in('member_id', toRemove);
    if (error) {
      throw new Error(`Erro ao desvincular sócios: ${error.message}`);
    }
  }
}
