import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { activityLoad } from '@/lib/health/engine';
import { compliance, fitnessSeries, validSteps, type Plan } from '@/lib/training/model';

const sports: Record<string,string>={running:'cardio_distance',cycling:'cardio_distance',swimming:'cardio_distance',walking:'cardio_distance',rowing:'cardio_distance',strength:'strength',hiit:'conditioning_hiit',yoga:'mind_mobility'};
const validDate=(value: unknown)=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
const uuid=(value: unknown)=>typeof value==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
function json(data: unknown,status=200){return NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});}

export async function GET() {
  const db=await createServerSupabase();
  const {data:{user}}=await db.auth.getUser();
  if(!user)return json({error:'Sign in required'},401);
  try {
    const groups: Record<string,any>[]=[];
    for(let offset=0;;offset+=1000){
      const page=await db.from('workout_groups').select('*,raw_activities(id,provider,device_model,duration_sec,distance_meters,avg_hr_bpm,avg_power_watts)')
        .eq('user_id',user.id).order('started_at').order('id').range(offset,offset+999);
      if(page.error)throw Error('Workouts could not be loaded');
      groups.push(...page.data);if(page.data.length<1000)break;
    }
    const [plansResult,wellnessResult,prefs]=await Promise.all([
      db.from('planned_workouts').select('*').eq('user_id',user.id).order('planned_date').limit(1000),
      db.from('daily_checkins').select('*').eq('user_id',user.id).order('date').limit(1000),
      db.from('dashboard_preferences').select('settings').eq('user_id',user.id).maybeSingle(),
    ]);
    if(plansResult.error||wellnessResult.error||prefs.error || plansResult.data.length===1000 || wellnessResult.data.length===1000)throw Error('Training data could not be loaded completely');
    const settings=prefs.data?.settings||{},zone=settings.athlete?.timezone||'UTC';
    const date=(value:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
    const today=date(new Date().toISOString());
    const activities=groups.map(group=>{
      const primary=group.raw_activities.find((row:{id:string})=>row.id===group.primary_activity_id);
      const load=group.resolved ? activityLoad({id:group.id,started_at:group.started_at,duration_min:(primary?.duration_sec||0)/60,rpe:group.rpe,avg_hr:primary?.avg_hr_bpm??null},
        {priority:settings.priority||[],restingHr:settings.restingHr??null,maxHr:settings.maxHr??null}) : null;
      return {...group,id:group.id as string,date:date(group.started_at),primary,load};
    });
    const plans=plansResult.data.map(plan=>{
      const completed=activities.find(group=>group.id===plan.completed_group_id);
      return {...plan,compliance:compliance(plan.target_duration_min,completed?.primary?completed.primary.duration_sec/60:null)};
    });
    const actual=activities.map(group=>({date:group.date,load:group.load?.value??null}));
    const planned=plans.filter(plan=>!plan.completed_group_id).map(plan=>({date:plan.planned_date,
      load:plan.planned_rpe&&plan.target_duration_min?plan.planned_rpe*plan.target_duration_min:null}));
    const fitness=fitnessSeries(actual,planned,today);
    const baselineStart=new Date(today+'T12:00:00Z');baselineStart.setUTCDate(baselineStart.getUTCDate()-21);
    const baseline=wellnessResult.data.filter(row=>row.date<today && row.date>=baselineStart.toISOString().slice(0,10) && row.hrv_rmssd!==null)
      .map(row=>row.hrv_rmssd as number).sort((a,b)=>a-b);
    const median=baseline.length?((baseline[Math.floor((baseline.length-1)/2)]+baseline[Math.floor(baseline.length/2)])/2):null;
    return json({activities,plans,checkins:wellnessResult.data,fitness,today,settings,
      hrvBaseline:{days:baseline.length,value:baseline.length>=7?median:null},
      unscored:actual.filter(row=>row.load===null).length,unprojected:planned.filter(row=>row.load===null).length,
      watchDelivery:'pending-vendor-approval'});
  } catch(error) {return json({error:error instanceof Error?error.message:'Training data unavailable'},500);}
}

export async function POST(req: NextRequest) {
  if(req.headers.get('origin')!==req.nextUrl.origin)return json({error:'Invalid origin'},403);
  const db=await createServerSupabase();
  const {data:{user}}=await db.auth.getUser();
  if(!user)return json({error:'Sign in required'},401);
  const body=await req.json().catch(()=>null);
  if(!body)return json({error:'Invalid request'},400);
  try {
    if(body.action==='save-plan'){
      const p=body.plan as Plan;
      if(!p||!uuid(p.id)||!validDate(p.planned_date)||!sports[p.sport_slug]||typeof p.title!=='string'||!p.title.trim()||p.title.length>200||
        !Number.isInteger(p.version)||p.version<0||!validSteps(p.steps)||!Number.isFinite(p.target_duration_min)||p.target_duration_min<=0||p.target_duration_min>1440||
        !(p.planned_rpe===null||(Number.isInteger(p.planned_rpe)&&p.planned_rpe>=1&&p.planned_rpe<=10))||
        !(p.target_distance_meters===null||(Number.isFinite(p.target_distance_meters)&&p.target_distance_meters>=0&&p.target_distance_meters<=1000000))||
        (p.notes!==null&&(typeof p.notes!=='string'||p.notes.length>4000)))throw Error('Check the planned workout fields.');
      const duration=p.steps.length?p.steps.reduce((sum,step)=>sum+step.seconds*step.repeats,0)/60:p.target_duration_min;
      const values={id:p.id,user_id:user.id,title:p.title.trim(),sport_slug:p.sport_slug,sport_category:sports[p.sport_slug],
        planned_date:p.planned_date,target_duration_min:Math.round(duration),target_distance_meters:p.target_distance_meters,
        planned_rpe:p.planned_rpe,steps:p.steps,notes:p.notes,version:p.version+1};
      // Completed associations cannot be edited by the builder.
      const result=p.version===0?await db.from('planned_workouts').insert(values).select('id,version').maybeSingle():
        await db.from('planned_workouts').update(values).eq('id',p.id).eq('user_id',user.id).eq('version',p.version).select('id,version').maybeSingle();
      if(result.error?.code==='23505'||(!result.error&&!result.data))return json({error:'Workout changed in another tab. Reload and retry.'},409);
      if(result.error)throw Error('The plan could not be saved.');
      return json(result.data);
    }
    if(body.action==='move-plan'){
      if(!uuid(body.id)||!validDate(body.date)||!Number.isInteger(body.version))throw Error('Invalid reschedule request.');
      const result=await db.from('planned_workouts').update({planned_date:body.date,version:body.version+1})
        .eq('user_id',user.id).eq('id',body.id).eq('version',body.version).is('completed_group_id',null).select('id').maybeSingle();
      if(result.error)throw Error('The workout could not be moved.');
      if(!result.data)return json({error:'Workout was completed or changed. Reload to continue.'},409);
      return json({saved:true});
    }
    if(body.action==='save-checkin'){
      const c=body.checkin;
      if(!c||!validDate(c.date)||!Number.isInteger(c.version)||c.version<0||typeof c.notes!=='string'||c.notes.length>4000)throw Error('Invalid check-in.');
      const ranges:Record<string,[number,number]>={resting_hr:[25,240],hrv_rmssd:[1,500],sleep_min:[0,1440],sleep_quality:[1,5],soreness:[1,10],fatigue:[1,10]};
      for(const [key,[min,max]] of Object.entries(ranges)){
        if(c[key]!==null&&(!Number.isFinite(c[key])||c[key]<min||c[key]>max||(key!=='hrv_rmssd'&&!Number.isInteger(c[key]))))throw Error('Check the wellness values.');
      }
      const values={user_id:user.id,date:c.date,resting_hr:c.resting_hr,hrv_rmssd:c.hrv_rmssd,sleep_min:c.sleep_min,
        sleep_quality:c.sleep_quality,soreness:c.soreness,fatigue:c.fatigue,notes:c.notes,version:c.version+1};
      const result=c.version===0?await db.from('daily_checkins').insert(values).select('version').maybeSingle():
        await db.from('daily_checkins').update(values).eq('user_id',user.id).eq('date',c.date).eq('version',c.version).select('version').maybeSingle();
      if(result.error?.code==='23505'||(!result.error&&!result.data))return json({error:'Check-in changed in another tab. Reload and retry.'},409);
      if(result.error)throw Error('Check-in could not be saved.');
      return json(result.data);
    }
    if(body.action==='rate-workout'){
      if(!uuid(body.id)||!Number.isInteger(body.rpe)||body.rpe<1||body.rpe>10)throw Error('RPE must be 1–10.');
      const result=await db.from('workout_groups').update({rpe:body.rpe}).eq('id',body.id).eq('user_id',user.id).select('id').maybeSingle();
      if(result.error||!result.data)throw Error('Workout could not be updated.');
      return json({saved:true});
    }
    if (body.action === 'split-source') {
      if (!uuid(body.id) || !uuid(body.source)) return json({ error: 'Invalid source.' }, 400);
      const result = await db.rpc('split_workout_source', { group_id: body.id, source_id: body.source });
      if (result.error) return json({ error: 'The workout source could not be separated.' }, 400);
      return json({ id: result.data });
    }
    if(body.action==='choose-source'){
      if(!uuid(body.id)||!uuid(body.source))throw Error('Invalid source.');
      const source=await db.from('raw_activities').select('id').eq('id',body.source).eq('workout_group_id',body.id).eq('user_id',user.id).maybeSingle();
      if(source.error||!source.data)throw Error('Source is unavailable.');
      const result=await db.from('workout_groups').update({primary_activity_id:body.source,resolved:true}).eq('id',body.id).eq('user_id',user.id).select('id').maybeSingle();
      if(result.error||!result.data)throw Error('Source could not be selected.');
      return json({saved:true});
    }
    throw Error('Unknown action.');
  } catch(error){return json({error:error instanceof Error?error.message:'Save failed'},400);}
}
