'use server';

import { revalidatePath } from 'next/cache';
import { createServerSupabase } from '@/lib/supabase/server';

const path = '/performance/planning';

function text(form: FormData, key: string, max: number) {
  const value = form.get(key);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= max ? trimmed : null;
}

function date(form: FormData) {
  const day = text(form, 'date', 10);
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000')) return null;
  const value = new Date(day);
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === day ? day : null;
}

export async function savePlanItem(_status: string, form: FormData) {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return 'Sign in to save your plan.';

  const mode = form.get('mode');
  const title = text(form, 'title', 140);
  const day = date(form);
  if (!title || !day) return 'Enter a title and a valid date.';

  if (mode === 'goal') {
    const result = await db.from('performance_goals').insert({ user_id: user.id, title, target_date: day });
    if (result.error) return 'The goal could not be saved.';
  } else if (mode === 'experiment') {
    const hypothesis = text(form, 'hypothesis', 600);
    const metric = text(form, 'metric', 140);
    if (!hypothesis || !metric) return 'Enter a hypothesis and the metric you plan to measure.';
    const result = await db.from('performance_experiments').insert({ user_id: user.id, title, hypothesis, metric, ends_on: day });
    if (result.error) return 'The experiment could not be saved.';
  } else return 'Choose a goal or experiment.';

  revalidatePath(path);
  return mode === 'goal' ? 'Goal saved.' : 'Experiment saved.';
}

export async function finishPlanItem(_status: string, form: FormData) {
  const db = await createServerSupabase();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return 'Sign in to update your plan.';

  const id = form.get('id');
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return 'This item is unavailable.';
  const mode = form.get('mode');
  if (mode === 'goal') {
    const result = await db.from('performance_goals').update({ completed_at: new Date().toISOString() })
      .eq('id', id).eq('user_id', user.id).is('completed_at', null).select('id').maybeSingle();
    if (result.error || !result.data) return 'The goal could not be updated.';
  } else if (mode === 'experiment') {
    const outcome = text(form, 'outcome', 600);
    if (!outcome) return 'Enter an outcome to close the experiment.';
    const result = await db.from('performance_experiments').update({ outcome })
      .eq('id', id).eq('user_id', user.id).is('outcome', null).select('id').maybeSingle();
    if (result.error || !result.data) return 'The experiment could not be updated.';
  } else return 'This item is unavailable.';

  revalidatePath(path);
  return 'Saved.';
}
