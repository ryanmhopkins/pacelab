import type { Observation, Activity } from './engine';

export function exampleData(bounds: number[]) {
  const observations: Observation[] = [];
  const activities: Activity[] = [];
  const counts = [6420, 8300, 10240, 7100, 9650, 12400, 8860];
  for (let i = 0; i < bounds.length-1; i++) {
    const date = new Date(bounds[i]).toISOString();
    const dayIndex = Math.floor(bounds[i] / 86400000);
    const cycle = dayIndex % 7;
    for (const [index,provider] of ['garmin','apple_health'].entries()) {
      observations.push({ id: provider+i, external_id: 'example-steps-'+i, provider, kind:'steps',
        started_at: new Date(bounds[i]+8*3600000).toISOString(),
        ended_at: new Date(bounds[i]+20*3600000).toISOString(), value: counts[cycle]+index*420,
        granularity:'interval',sport:'general' });
      observations.push({ id: 'sleep-'+provider+i, external_id:'example-sleep-'+i, provider,kind:'sleep',
        started_at: new Date(bounds[i]-1*3600000).toISOString(),ended_at:new Date(bounds[i]+7*3600000).toISOString(),
        value: [425,495,480,475,510,460,490][cycle]+index*5,granularity:'interval',sport:'general' });
    }
    if (dayIndex%3 === 0) {
      for (const [offset,sport] of ['running','cycling','general'].entries()) {
        observations.push({ id: 'vo2-'+sport+i, external_id:'example-vo2-'+sport+i, provider:offset === 2 ? 'apple_health' : 'garmin', kind:'vo2max',
          started_at:date, ended_at:date, value:46+Math.sin(dayIndex/12)*1.2+offset*1.2, granularity:'point', sport });
      }
    }
    if (cycle !== 0) activities.push({ id:'example-workout-'+i,started_at:date,
      duration_min:[30,45,60,35,50,75,40][cycle],rpe:[3,5,7,4,6,7,5][cycle],avg_hr:null });
  }
  return { observations, activities };
}
