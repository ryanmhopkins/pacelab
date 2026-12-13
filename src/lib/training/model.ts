export type WorkoutStep = {
  kind: 'warmup' | 'work' | 'recovery' | 'cooldown';
  seconds: number;
  repeats: number;
  target: 'open' | 'rpe' | 'hr' | 'power' | 'pace';
  low: number | null;
  high: number | null;
};
export type Plan = {
  id: string; title: string; planned_date: string; sport_slug: string; sport_category: string;
  target_duration_min: number; target_distance_meters: number | null; planned_rpe: number | null;
  steps: WorkoutStep[]; notes: string | null; completed_group_id: string | null; version: number;
};
export type Sample = { time: number; hr: number | null; power: number | null; cadence: number | null; distance: number | null; lat: number | null; lon: number | null };
export type ActivityImport = {
  title: string; sport: string; category: string; started_at: string; ended_at: string;
  duration_sec: number; distance_meters: number | null; avg_hr: number | null; max_hr: number | null;
  avg_power: number | null; samples: Sample[]; clean: Sample[]; flags: string[];
};
export function validSteps(value: unknown): value is WorkoutStep[] {
  return Array.isArray(value) && value.length <= 100 && value.every(step =>
    step && ['warmup','work','recovery','cooldown'].includes(step.kind) &&
    Number.isInteger(step.seconds) && step.seconds >= 1 && step.seconds <= 86400 &&
    Number.isInteger(step.repeats) && step.repeats >= 1 && step.repeats <= 100 &&
    ['open','rpe','hr','power','pace'].includes(step.target) &&
    (step.target === 'open' || (Number.isFinite(step.low) && Number.isFinite(step.high) &&
      step.low > 0 && step.high >= step.low && step.high <= ({rpe:10,hr:240,power:3000,pace:3600}[step.target as 'rpe'] || 3600)))
  ) && value.reduce((sum,step)=>sum+step.seconds*step.repeats,0) <= 86400;
}
export function compliance(target: number | null, actual: number | null) {
  if (!target || actual === null) return { status: 'unknown', variance: null };
  const variance = Math.abs(actual-target)/target;
  return { status: variance <= .1 ? 'on-target' : variance <= .25 ? 'adjusted' : 'off-target', variance };
}
export function fitnessSeries(actual: { date: string; load: number | null }[], planned: { date: string; load: number | null }[], today: string, horizon = 28) {
  const dates = actual.map(row=>row.date).filter(date=>date<=today).sort();
  const first = dates[0] || today;
  const end = new Date(today+'T12:00:00Z'); end.setUTCDate(end.getUTCDate()+horizon);
  const actualDaily = new Map<string,number>(), plannedDaily = new Map<string,number>();
  actual.forEach(row=>{if(row.load!==null)actualDaily.set(row.date,(actualDaily.get(row.date)||0)+row.load);});
  planned.forEach(row=>{if(row.load!==null)plannedDaily.set(row.date,(plannedDaily.get(row.date)||0)+row.load);});
  let ctl=0,atl=0;
  const result = [];
  for (let day=new Date(first+'T12:00:00Z');day<=end;day.setUTCDate(day.getUTCDate()+1)) {
    const date=day.toISOString().slice(0,10), projected=date>today;
    const load=projected ? plannedDaily.get(date)||0 : actualDaily.get(date)||0;
    const tsb=ctl-atl;
    ctl+=(load-ctl)/42;atl+=(load-atl)/7;
    result.push({date,load,ctl,atl,tsb,projected});
  }
  return result;
}
export function sanitizeSamples(samples: Sample[]) {
  const flags = new Set<string>();
  const clean=samples.map((sample,index)=>{
    const row={...sample};
    if(row.hr!==null && (row.hr<25 || row.hr>240)){row.hr=null;flags.add('HR outside supported bounds');}
    if(row.power!==null && (row.power<0 || row.power>3000)){row.power=null;flags.add('Power outside supported bounds');}
    const neighbors=samples.slice(Math.max(0,index-2),index+3).filter((_,i)=>i!==index-Math.max(0,index-2)).map(p=>p.power).filter((v):v is number=>v!==null&&v>=0).sort((a,b)=>a-b);
    const median=neighbors[Math.floor(neighbors.length/2)];
    if(row.power!==null && neighbors.length>=3 && median>0 && row.power>median*3 && row.power-median>500){row.power=null;flags.add('Isolated power spike excluded');}
    if(row.lat!==null && (Math.abs(row.lat)>90 || row.lon===null || Math.abs(row.lon)>180)){row.lat=null;row.lon=null;flags.add('Invalid coordinates excluded');}
    return row;
  });
  // Cadence proximity is a review flag, because a matching HR can be physiological.
  let proximity=0;
  clean.forEach((row,index)=>{
    const previous=clean[index-1];
    const seconds=previous?Math.min(10,Math.max(0,(row.time-previous.time)/1000)):0;
    proximity=row.hr!==null&&row.cadence!==null&&Math.abs(row.hr-row.cadence)<=3?proximity+seconds:0;
    if(proximity>=60)flags.add('Possible cadence lock · review HR');
  });
  return {clean,flags:[...flags]};
}
