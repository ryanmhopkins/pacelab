'use server';

import { revalidatePath } from 'next/cache';
import { createServerSupabase } from '@/lib/supabase/server';

const path = '/performance/connections';

export async function createToken(_state: { token: string; error: string }) {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { token: '', error: 'Sign in to create a token.' };

  const { data, error } = await db.rpc('manage_mcp_token', { operation: 'create' });
  if (error || typeof data?.token !== 'string') {
    return { token: '', error: error?.code === '54000' ? 'Access token limit reached.' : 'The token could not be created.' };
  }

  revalidatePath(path);
  return { token: data.token as string, error: '' };
}

export async function revokeToken(formData: FormData) {
  const tokenId = formData.get('id');
  if (typeof tokenId !== 'string' || !/^[0-9a-f-]{36}$/.test(tokenId)) return;
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return;
  await db.rpc('manage_mcp_token', { operation: 'revoke', token_id: tokenId });
  revalidatePath(path);
}
