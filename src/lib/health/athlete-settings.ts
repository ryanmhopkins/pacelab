type ZoneProfile = { method: string; threshold: number | null; bounds: number[] };
export type AthleteSettings = {
  displayName: string;
  units: 'imperial' | 'metric';
  timezone: string;
  weekStart: 'monday' | 'sunday';
  hr: Record<string, ZoneProfile>;
  power: Record<string, ZoneProfile>;
  thresholdPaceSec: number | null;
  paceBounds: number[];
  stepGoal: number;
  sleepGoalMin: number;
  weeklyMinutes: number;
};

function validBounds(bounds: unknown, count: number, max: number): bounds is number[] {
  return Array.isArray(bounds) && bounds.length === count &&
    bounds.every((value,index) => Number.isFinite(value) && value >= 0 && value <= max &&
      (index === 0 || value > bounds[index-1]));
}

export function validAthleteSettings(value: unknown): value is AthleteSettings {
  if (!value || typeof value !== 'object') return false;
  const s = value as AthleteSettings;
  if (typeof s.displayName !== 'string' || s.displayName.length > 80 ||
      !['imperial','metric'].includes(s.units) || !['monday','sunday'].includes(s.weekStart) ||
      typeof s.timezone !== 'string' || s.timezone.length > 80) return false;
  try { new Intl.DateTimeFormat('en',{timeZone:s.timezone}); } catch { return false; }
  if (!s.hr || !s.power || Object.keys(s.hr).length !== 4 || Object.keys(s.power).length !== 2) return false;
  for (const sport of ['general','running','cycling','swimming']) {
    const profile = s.hr[sport];
    if (!profile || !['max','reserve','threshold','custom'].includes(profile.method) ||
        !(profile.threshold === null || (Number.isFinite(profile.threshold) && profile.threshold >= 50 && profile.threshold <= 240)) ||
        !validBounds(profile.bounds,6,profile.method === 'custom' ? 300 : 150)) return false;
  }
  for (const sport of ['cycling','running']) {
    const profile = s.power[sport];
    if (!profile || !['percent','custom'].includes(profile.method) ||
        !(profile.threshold === null || (Number.isFinite(profile.threshold) && profile.threshold >= 30 && profile.threshold <= 1500)) ||
        !validBounds(profile.bounds,8,profile.method === 'custom' ? 3000 : 300)) return false;
  }
  return (s.thresholdPaceSec === null || (Number.isFinite(s.thresholdPaceSec) && s.thresholdPaceSec >= 90 && s.thresholdPaceSec <= 1800)) &&
    validBounds(s.paceBounds,7,300) && Number.isInteger(s.stepGoal) && s.stepGoal >= 100 && s.stepGoal <= 100000 &&
    Number.isInteger(s.sleepGoalMin) && s.sleepGoalMin >= 60 && s.sleepGoalMin <= 960 &&
    Number.isInteger(s.weeklyMinutes) && s.weeklyMinutes >= 0 && s.weeklyMinutes <= 10080;
}
