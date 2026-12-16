import { normalizeActivity } from '../../performance/normalize';

const providers: Partial<Record<string, string>> = {
  GARMIN: 'garmin', FITBIT: 'fitbit', APPLE: 'apple_health', APPLE_HEALTH: 'apple_health',
  COROS: 'coros', SUUNTO: 'suunto', ZEPP: 'zepp',
};
const sports: Partial<Record<string, string>> = {
  run: 'running', running: 'running', trail_running: 'running', treadmill_running: 'running',
  walk: 'walking', walking: 'walking', hike: 'walking', hiking: 'walking',
  bike: 'cycling', cycling: 'cycling', biking: 'cycling', road_biking: 'cycling',
  swimming: 'swimming', pool_swimming: 'swimming', open_water_swimming: 'swimming',
  rowing: 'rowing', strength: 'strength', strength_training: 'strength', weight_training: 'strength',
  hiit: 'hiit', yoga: 'yoga',
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function text(value: unknown, max: number) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : '';
}

function heartRate(value: unknown) {
  return typeof value === 'number' && value >= 25 && value <= 240 ? Math.round(value) : null;
}

export function normalizeTerraActivities(payload: unknown) {
  const event = record(payload);
  const user = record(event.user);
  const provider = providers[text(user.provider, 40).toUpperCase()];
  const externalOwner = text(user.user_id, 200);
  if (!provider || !externalOwner || !Array.isArray(event.data) || event.data.length > 250) {
    throw new Error('Invalid Terra activity delivery');
  }

  const activities = event.data.map(value => {
    const item = record(value);
    const metadata = record(item.metadata);
    const startedAt = text(metadata.start_time, 60);
    const endedAt = text(metadata.end_time, 60);
    const offset = /(?:Z|[+-]\d{2}:?\d{2})$/i;
    if (!offset.test(startedAt) || !offset.test(endedAt)) throw new Error('Missing activity timezone');

    const elapsed = Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000);
    const activitySeconds = record(item.active_durations_data).activity_seconds;
    const durationSeconds = typeof activitySeconds === 'number' && activitySeconds > 0 ? Math.round(activitySeconds) : elapsed;
    const distance = record(record(item.distance_data).summary).distance_meters;
    const heart = record(record(item.heart_rate_data).summary);
    const sportKey = text(metadata.type, 80).toLowerCase().replaceAll(' ', '_');

    return {
      ...normalizeActivity({
        provider, externalId: text(metadata.summary_id, 200), sport: sports[sportKey] ?? 'other',
        startedAt, endedAt, durationSeconds,
        distanceMeters: typeof distance === 'number' && distance >= 0 ? distance : undefined,
      }),
      title: text(metadata.name, 200) || 'Workout',
      deviceModel: text(record(item.device_data).name, 120) || provider,
      avgHrBpm: heartRate(heart.avg_hr_bpm),
      maxHrBpm: heartRate(heart.max_hr_bpm),
    };
  });

  return { provider, externalOwner, activities };
}
