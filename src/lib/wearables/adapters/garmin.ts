export interface GarminActivityWebhookItem {
  summaryId: string;
  activityId?: number | string;
  activityName?: string;
  activityType: string;
  deviceName?: string;
  startTimeInSeconds: number;
  durationInSeconds: number;
  distanceInMeters?: number;
  averageHeartRateInBeatsPerMinute?: number;
  maxHeartRateInBeatsPerMinute?: number;
}
export function normalizeGarminActivity(item: GarminActivityWebhookItem) {
  return {
    externalId: String(item.activityId ?? item.summaryId),
    provider: 'garmin' as const,
    deviceModel: item.deviceName || 'Garmin',
    sportSlug: item.activityType.toLowerCase(),
    title: item.activityName || item.activityType,
    startedAt: new Date(item.startTimeInSeconds * 1000).toISOString(),
    durationSec: Math.round(item.durationInSeconds),
    distanceMeters: item.distanceInMeters ?? null,
    avgHrBpm: item.averageHeartRateInBeatsPerMinute ?? null,
    maxHrBpm: item.maxHeartRateInBeatsPerMinute ?? null,
  };
}
