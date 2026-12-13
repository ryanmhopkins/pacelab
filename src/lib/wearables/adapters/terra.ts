export interface TerraActivityPayload {
  user: { user_id: string; provider: string };
  data: Array<{
    metadata: { summary_id?: string; name?: string; type?: string | number; start_time: string; end_time: string };
    device_data?: { name?: string };
    distance_data?: { summary?: { distance_meters?: number } };
    heart_rate_data?: { summary?: { avg_hr_bpm?: number; max_hr_bpm?: number } };
  }>;
}
export function normalizeTerraActivities(payload: TerraActivityPayload) {
  return payload.data.map((item, idx) => ({
    externalId: item.metadata.summary_id || `terra_${idx}_${Date.parse(item.metadata.start_time)}`,
    provider: payload.user.provider.toLowerCase(),
    deviceModel: item.device_data?.name || payload.user.provider,
    title: item.metadata.name || 'Workout',
    startedAt: item.metadata.start_time,
    endedAt: item.metadata.end_time,
    distanceMeters: item.distance_data?.summary?.distance_meters ?? null,
    avgHrBpm: item.heart_rate_data?.summary?.avg_hr_bpm ?? null,
    maxHrBpm: item.heart_rate_data?.summary?.max_hr_bpm ?? null,
  }));
}
