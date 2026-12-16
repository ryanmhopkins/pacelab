export type Session = { id: string; startedAt: string; sport: string; durationSeconds: number; distanceMeters?: number | null };
export type WeeklySummary = { sessions: number; durationSeconds: number; distanceMeters: number; bySport: Record<string, { sessions: number; durationSeconds: number }> };
/** Summarize canonical, already deduplicated sessions in a half-open UTC interval. */
export function weeklySummary(sessions: readonly Session[], from: string, to: string): WeeklySummary {
  const start = Date.parse(from), end = Date.parse(to);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) throw new Error("Invalid reporting interval");
  const result: WeeklySummary = { sessions: 0, durationSeconds: 0, distanceMeters: 0, bySport: Object.create(null) };
  const seen = new Set<string>();
  for (const s of sessions) {
    const time = Date.parse(s.startedAt);
    if (!Number.isFinite(time) || time < start || time >= end || seen.has(s.id)) continue;
    if (!Number.isFinite(s.durationSeconds) || s.durationSeconds < 0) continue;
    seen.add(s.id);
    result.sessions++;
    result.durationSeconds += s.durationSeconds;
    if (typeof s.distanceMeters === "number" && Number.isFinite(s.distanceMeters) && s.distanceMeters >= 0) result.distanceMeters += s.distanceMeters;
    const sport = s.sport.trim().toLowerCase() || "unknown";
    const bucket = result.bySport[sport] ??= { sessions: 0, durationSeconds: 0 };
    bucket.sessions++;
    bucket.durationSeconds += s.durationSeconds;
  }
  return result;
}
