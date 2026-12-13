import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { normalizeGarminActivity, type GarminActivityWebhookItem } from '@/lib/wearables/adapters/garmin';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const activities: GarminActivityWebhookItem[] = body?.activities ?? body?.activityDetails ?? [];

  if (!Array.isArray(activities) || activities.length === 0) {
    return NextResponse.json({ ok: true, ingested: 0 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const normalized = activities.map(normalizeGarminActivity);
  // TODO: Look up pacelab user_id via connected_devices.external_user_id,
  // run ingestWorkoutIntoGroups(), and upsert into workout_groups + raw_activities.
  void supabase;

  return NextResponse.json({ ok: true, provider: 'garmin', ingested: normalized.length });
}
