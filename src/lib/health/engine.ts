export type Observation = {
  id: string;
  provider: string;
  external_id: string;
  kind: 'steps' | 'sleep' | 'vo2max';
  started_at: string;
  ended_at: string;
  value: number;
  granularity: 'interval' | 'daily' | 'point';
  sport: string;
};
export type Activity = {
  id: string;
  started_at: string;
  duration_min: number;
  rpe: number | null;
  avg_hr: number | null;
};
export type HealthSettings = { priority: string[]; restingHr: number | null; maxHr: number | null };

export function sourceRank(provider: string, priority: string[]) {
  const rank = priority.indexOf(provider);
  return rank < 0 ? priority.length : rank;
}

export function uniqueObservations(rows: Observation[]) {
  // Retries and updated vendor observations retain a single provider/external ID.
  return [...new Map(rows.filter(row =>
    Number.isFinite(row.value) && row.value >= 0 &&
    Number.isFinite(Date.parse(row.started_at)) &&
    Number.isFinite(Date.parse(row.ended_at)) &&
    Date.parse(row.ended_at) >= Date.parse(row.started_at)
  ).map(row => [row.provider + ':' + row.kind + ':' + row.external_id, row])).values()];
}

export function aggregateSteps(rows: Observation[], start: number, end: number, priority: string[]) {
  const valid = uniqueObservations(rows).filter(row => row.kind === 'steps' &&
    Date.parse(row.started_at) < end && Date.parse(row.ended_at) > start);
  const intervals = valid.filter(row => row.granularity === 'interval');
  const daily = valid.filter(row => row.granularity === 'daily').sort((a, b) =>
    sourceRank(a.provider, priority) - sourceRank(b.provider, priority) ||
    a.external_id.localeCompare(b.external_id));
  if (!intervals.length) {
    const row = daily[0];
    return {
      steps: row ? Math.round(row.value) : null,
      method: row ? 'daily-source' : 'unavailable',
      estimated: Boolean(row), coverageHours: null,
      sources: row ? [row.provider] : [], overlapIntervals: 0,
    };
  }
  const boundaries = [...new Set([start, end, ...intervals.flatMap(row => [
    Math.max(start, Date.parse(row.started_at)), Math.min(end, Date.parse(row.ended_at)),
  ])])].sort((a, b) => a - b);
  let steps = 0;
  let covered = 0;
  let overlapIntervals = 0;
  let estimated = false;
  const sources = new Set<string>();
  for (let i = 1; i < boundaries.length; i++) {
    const left = boundaries[i - 1], right = boundaries[i];
    const candidates = intervals.filter(row =>
      Date.parse(row.started_at) <= left && Date.parse(row.ended_at) >= right
    ).sort((a, b) => sourceRank(a.provider, priority) - sourceRank(b.provider, priority) ||
      (Date.parse(a.ended_at) - Date.parse(a.started_at)) - (Date.parse(b.ended_at) - Date.parse(b.started_at)) ||
      a.external_id.localeCompare(b.external_id));
    const chosen = candidates[0];
    if (!chosen) continue;
    const duration = Date.parse(chosen.ended_at) - Date.parse(chosen.started_at);
    steps += chosen.value * (right - left) / duration;
    covered += right - left;
    estimated ||= duration !== right - left;
    if (candidates.length > 1) overlapIntervals++;
    sources.add(chosen.provider);
  }
  return { steps: Math.round(steps), method: 'interval-priority', estimated,
    coverageHours: covered / 3600000, sources: [...sources], overlapIntervals };
}

export function canonicalSleep(rows: Observation[], priority: string[]) {
  const candidates = uniqueObservations(rows).filter(row => row.kind === 'sleep').sort((a, b) =>
    sourceRank(a.provider, priority) - sourceRank(b.provider, priority) ||
    b.value - a.value || a.external_id.localeCompare(b.external_id));
  const selected: Observation[] = [];
  for (const row of candidates) {
    if (!selected.some(other => Date.parse(row.started_at) < Date.parse(other.ended_at) &&
      Date.parse(row.ended_at) > Date.parse(other.started_at))) selected.push(row);
  }
  return selected.sort((a, b) => Date.parse(a.ended_at) - Date.parse(b.ended_at));
}

export function canonicalVo2(rows: Observation[], priority: string[]) {
  const selected = new Map<string, Observation>();
  const ordered = uniqueObservations(rows).filter(row => row.kind === 'vo2max' && row.value > 0)
    .sort((a, b) => sourceRank(a.provider, priority) - sourceRank(b.provider, priority) ||
      Date.parse(b.started_at) - Date.parse(a.started_at) || a.external_id.localeCompare(b.external_id));
  for (const row of ordered) {
    // Keep sport-specific vendor estimates separate and never average devices.
    const key = row.started_at.slice(0, 10) + ':' + row.sport;
    if (!selected.has(key)) selected.set(key, row);
  }
  return [...selected.values()].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
}

export function activityLoad(activity: Activity, settings: HealthSettings) {
  if (!Number.isFinite(activity.duration_min) || activity.duration_min <= 0) return null;
  if (activity.rpe !== null && Number.isFinite(activity.rpe) && activity.rpe >= 0 && activity.rpe <= 10) {
    return { value: Math.round(activity.duration_min * activity.rpe), method: 'session-rpe', estimated: false };
  }
  const { restingHr, maxHr } = settings;
  if (activity.avg_hr === null || !Number.isFinite(activity.avg_hr) ||
      !restingHr || !maxHr || maxHr <= restingHr ||
      activity.avg_hr < restingHr || activity.avg_hr > maxHr) return null;
  const reserve = (activity.avg_hr - restingHr) / (maxHr - restingHr);
  // pacelab v1 estimate maps average HR reserve to a 1–10 effort scale.
  // It is explicitly an estimate in sRPE-equivalent AU, not measured RPE.
  return { value: Math.round(activity.duration_min * (1 + 9 * reserve)),
    method: 'hr-reserve-estimate', estimated: true };
}

export function trainingLoad(activities: Activity[], settings: HealthSettings) {
  return [...new Map(activities.map(row => [row.id, row])).values()].map(row => ({
    id: row.id, duration_min: row.duration_min, date: row.started_at.slice(0, 10), started_at: row.started_at, ...activityLoad(row, settings),
  }));
}
