'use server';

import { createClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { createServerSupabase } from '@/lib/supabase/server';
import { billingConfig, membership } from '@/lib/performance/billing';
import { analystConfig, produceAnalysis } from '@/lib/performance/analyst';

const path = '/performance/analyst';

export async function generateReport(_state: string, form: FormData) {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return 'Sign in to generate a report.';
  if (form.get('consent') !== 'on') return 'Choose whether to send the workout aggregates to OpenAI.';

  const config = analystConfig();
  if (!config) return 'AI report generation is currently unavailable.';
  const billing = billingConfig();
  if (!billing || await membership(db, user.id, billing.live).catch(() => null) !== 'pro') {
    return 'An active Pro membership is required to generate a report.';
  }

  const [week, month] = await Promise.all([
    db.rpc('performance_snapshot', { days: 7 }),
    db.rpc('performance_snapshot', { days: 30 }),
  ]);
  if (week.error || month.error || !week.data || !month.data) return 'The workout totals could not be loaded.';
  if (month.data.sessions === 0) return 'Import a workout before generating a report.';

  const owner = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const evidence = { week: week.data, month: month.data };
  const claim = await owner.rpc('claim_performance_report', { owner_id: user.id, report_model: config.model, facts: evidence });
  if (claim.error) return 'The report could not be queued.';
  if (!claim.data) return 'A report was requested recently. Check your saved reports before retrying.';

  try {
    const analysis = await produceAnalysis(config, evidence);
    const { error } = await owner.from('performance_reports').update({ analysis, status: 'ready' })
      .eq('id', claim.data).eq('user_id', user.id).eq('status', 'pending');
    if (error) throw new Error('Could not save report');
  } catch {
    await owner.from('performance_reports').update({ status: 'failed' })
      .eq('id', claim.data).eq('user_id', user.id).eq('status', 'pending');
    revalidatePath(path);
    return 'The report could not be generated. Try again in ten minutes.';
  }
  revalidatePath(path);
  return 'Report saved.';
}

export async function deleteReport(form: FormData) {
  const id = form.get('id');
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return;
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return;
  await db.from('performance_reports').delete().eq('id', id).eq('user_id', user.id);
  revalidatePath(path);
}
