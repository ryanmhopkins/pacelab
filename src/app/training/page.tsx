'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ReferenceLine } from 'recharts';
import type { Plan, WorkoutStep } from '@/lib/training/model';
import './training.css';

type Activity = {
  id:string; title:string; date:string; sport_slug:string; rpe:number|null; resolved:boolean;
  primary_activity_id:string; load:{value:number;estimated:boolean}|null;
  primary?:{duration_sec:number;distance_meters:number|null;avg_hr_bpm:number|null};
  raw_activities:{id:string;provider:string;device_model:string;duration_sec:number}[];
};
type Checkin = {date:string;version:number;resting_hr:number|null;hrv_rmssd:number|null;sleep_min:number|null;sleep_quality:number|null;soreness:number|null;fatigue:number|null;notes:string|null};
type TrainingData = {
  activities:Activity[];plans:(Plan & {compliance:{status:string;variance:number|null}})[];
  checkins:Checkin[];today:string;settings:Record<string,any>;unscored:number;unprojected:number;
  hrvBaseline:{days:number;value:number|null};
  fitness:{date:string;load:number;ctl:number;atl:number;tsb:number;projected:boolean}[];
};
const iso=(date:Date)=>date.toISOString().slice(0,10);
const formatDate=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
const sports=['running','cycling','swimming','walking','rowing','strength','hiit','yoga'];
const newStep=():WorkoutStep=>({kind:'work',seconds:300,repeats:1,target:'open',low:null,high:null});
const emptyPlan=(date:string):Plan=>({id:crypto.randomUUID(),title:'',planned_date:date,sport_slug:'running',sport_category:'cardio_distance',target_duration_min:30,target_distance_meters:null,planned_rpe:null,steps:[],notes:'',completed_group_id:null,version:0});

export default function TrainingPage(){
  const [data,setData]=useState<TrainingData|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [view,setView]=useState('calendar'),[anchor,setAnchor]=useState(iso(new Date())),[calendarMode,setCalendarMode]=useState('month');
  const [draft,setDraft]=useState<Plan|null>(null),[busy,setBusy]=useState(false),[checkinDate,setCheckinDate]=useState('');
  async function refresh(){
    const response=await fetch('/api/training');
    const result=await response.json();
    if(!response.ok)throw Error(result.error||'Training data could not be loaded.');
    setData(result);
    const choice = document.cookie.match(/(?:^|; )pacelab-theme=(dark|light|system)(?:;|$)/)?.[1] ?? result.settings.theme;
    document.documentElement.dataset.theme = choice === 'dark' || choice === 'light'
      ? choice : matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light';
    return result as TrainingData;
  }
  useEffect(()=>{
    const requested=new URLSearchParams(location.search).get('view');
    if(requested&&['calendar','fitness','import','wellness'].includes(requested))setView(requested);
    refresh().then(result=>{setAnchor(result.today);setCheckinDate(result.today);if(new URLSearchParams(location.search).has('plan'))setDraft(emptyPlan(result.today));}).catch(error=>setError(error.message));
  },[]);
  async function post(body:unknown){
    setError('');setNotice('');setBusy(true);
    try{
      const response=await fetch('/api/training',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Save failed.');
      await refresh();setNotice('Saved to your account');return true;
    }catch(error){setError(error instanceof Error?error.message:'Save failed.');return false;}
    finally{setBusy(false);}
  }
  function days(){
    const first=new Date(anchor+'T12:00:00Z'),monday=data?.settings.athlete?.weekStart!=='sunday',weekStart=monday?1:0;
    if(calendarMode==='month')first.setUTCDate(1);
    first.setUTCDate(first.getUTCDate()-((first.getUTCDay()-weekStart+7)%7));
    return Array.from({length:calendarMode==='month'?42:7},(_,index)=>new Date(first.getTime()+index*86400000));
  }
  function navigate(direction:number){
    const next=new Date(anchor+'T12:00:00Z');
    if(calendarMode==='month'){next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+direction);}
    else next.setUTCDate(next.getUTCDate()+direction*7);
    setAnchor(iso(next));
  }
  function setStep(index:number,change:Partial<WorkoutStep>){setDraft(current=>current?{...current,steps:current.steps.map((step,i)=>i===index?{...step,...change}:step)}:null);}
  const checkin=data?.checkins.find(row=>row.date===checkinDate);
  const current=data?.fitness.find(row=>row.date===data.today);
  const chart=data?.fitness.slice(-150).map(row=>({...row,actualCtl:row.projected?null:row.ctl,forecastCtl:row.projected?row.ctl:null,
    actualAtl:row.projected?null:row.atl,forecastAtl:row.projected?row.atl:null}));
  return <div className="training-workspace">
    <link rel="stylesheet" href="/dashboard-enhancements.css"/>
    <aside className="training-sidebar"><Link className="training-brand" href="/dashboard">pacelab<span>.</span></Link>
      <Link href="/dashboard">Overview</Link>
      {['calendar','fitness','import','wellness'].map(tab=><button key={tab} className={view===tab?'active':''} onClick={()=>setView(tab)}>{tab==='import'?'Import workouts':tab==='fitness'?'Fitness & load':tab==='wellness'?'Daily check-in':'Training calendar'}</button>)}
      <p className="training-muted">Your training workspace<br/>Saved account data</p>
    </aside>
    <main className="training-main">
      <header className="training-header"><div><p className="training-eyebrow">Training</p><h1>{view==='calendar'?'Your training calendar':view==='fitness'?'Fitness & planned load':view==='import'?'Import a workout':'Daily wellness'}</h1></div>
        {view==='calendar'&&<button className="training-primary" onClick={()=>setDraft(emptyPlan(data?.today||anchor))}>+ Plan workout</button>}
      </header>
      {error&&<p className="training-error" role="alert">{error}</p>}
      {notice&&<p className="training-notice" role="status">{notice}</p>}
      {!data&&!error&&<p className="training-muted">Loading your training…</p>}
      {!data&&error&&<button onClick={()=>refresh().catch(error=>setError(error.message))}>Retry</button>}
      {data&&view==='calendar'&&<>
        <div className="training-toolbar"><button onClick={()=>navigate(-1)} aria-label="Previous period">←</button><strong>{new Date(anchor+'T12:00:00Z').toLocaleDateString(undefined,{month:'long',year:'numeric',timeZone:'UTC'})}</strong><button onClick={()=>navigate(1)} aria-label="Next period">→</button><button onClick={()=>setAnchor(data.today)}>Today</button>
          <select aria-label="Calendar view" value={calendarMode} onChange={event=>setCalendarMode(event.target.value)}><option value="month">Month</option><option value="week">Week</option></select></div>
        <div className="training-calendar-scroll"><div className="training-calendar">
          {(data.settings.athlete?.weekStart==='sunday'?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['Mon','Tue','Wed','Thu','Fri','Sat','Sun']).map(day=><div key={day} className="training-day-heading">{day}</div>)}
          {days().map(day=>{
            const date=iso(day),plans=data.plans.filter(plan=>plan.planned_date===date),activities=data.activities.filter(activity=>activity.date===date);
            return <section className={'training-day '+(date===data.today?'today':'')} key={date} onDragOver={event=>event.preventDefault()}
              onDrop={event=>{event.preventDefault();const id=event.dataTransfer.getData('text/plain');const plan=data.plans.find(row=>row.id===id);if(plan&&!busy)post({action:'move-plan',id,date,version:plan.version});}}>
              <div className="training-day-label"><span>{day.getUTCDate()}</span><button aria-label={'Plan workout on '+date} onClick={()=>setDraft(emptyPlan(date))}>+</button></div>
              {plans.map(plan=><button key={plan.id} draggable={!plan.completed_group_id&&!busy} onDragStart={event=>event.dataTransfer.setData('text/plain',plan.id)}
                className={'training-plan status-'+plan.compliance.status} onClick={()=>setDraft({...plan})}>
                <span>{plan.title}</span><small>{plan.target_duration_min} min · {plan.completed_group_id?plan.compliance.status:'Planned'}</small></button>)}
              {activities.map(activity=><div className="training-completed" key={activity.id}><strong>{activity.title}</strong><small>{Math.round((activity.primary?.duration_sec||0)/60)} min · {activity.load?activity.load.value+' AU':'RPE needed'}</small></div>)}
            </section>;
          })}
        </div></div>
        <div className="training-summary"><span>{data.plans.filter(plan=>plan.planned_date>=iso(days()[0])&&plan.planned_date<=iso(days().at(-1)!)).reduce((sum,plan)=>sum+(plan.target_duration_min||0),0)} planned minutes in view</span><span>{data.activities.filter(row=>row.date>=iso(days()[0])&&row.date<=iso(days().at(-1)!)).reduce((sum,row)=>sum+(row.primary?.duration_sec||0)/60,0).toFixed(0)} completed minutes in view</span></div>
        {!data.activities.length&&!data.plans.length&&<p className="training-muted">Add a planned session or import a recorded workout to begin.</p>}
      </>}
      {data&&view==='fitness'&&<>
        <div className="training-stats">{[['Chronic · 42 days',current?.ctl],['Acute · 7 days',current?.atl],['Form · prior day balance',current?.tsb]].map(([label,value])=><div key={String(label)}><span>{label}</span><strong>{typeof value==='number'?value.toFixed(1):'—'} <small>AU/day</small></strong></div>)}</div>
        <article className="training-card"><h2>Recorded history & 28-day projection</h2><p className="training-muted">Session-RPE load units · future plans use planned duration × planned RPE.</p>
          <div className="training-fitness-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart}><CartesianGrid stroke="var(--border)" vertical={false}/><XAxis dataKey="date" tickFormatter={formatDate} minTickGap={50} stroke="var(--ink-muted)"/><YAxis stroke="var(--ink-muted)" width={40}/><Tooltip contentStyle={{background:'var(--bg-solid)',borderColor:'var(--border)',borderRadius:12,color:'var(--ink)'}} labelFormatter={value=>formatDate(String(value))}/><Legend/><ReferenceLine x={data.today} stroke="var(--ink-muted)" strokeDasharray="4 4"/>
            <Line dataKey="actualCtl" name="Chronic" stroke="#3B66F5" dot={false} strokeWidth={2}/><Line dataKey="actualAtl" name="Acute" stroke="#D96B27" dot={false} strokeWidth={2}/>
            <Line dataKey="tsb" name="Form" stroke="#0D9488" dot={false}/><Line dataKey="forecastCtl" name="Projected chronic" stroke="#3B66F5" strokeDasharray="5 5" dot={false}/><Line dataKey="forecastAtl" name="Projected acute" stroke="#D96B27" strokeDasharray="5 5" dot={false}/>
          </LineChart></ResponsiveContainer></div>
          <p className="training-muted">{data.unscored} workouts lack a load score. {data.unprojected} plans lack an RPE forecast. The model starts at zero before the first recorded session. Missing training history affects the baseline. These AU curves use pacelab load and are not TSS-based scores.</p>
        </article>
        <article className="training-card"><h2>Recorded workouts</h2>{!data.activities.length&&<p className="training-muted">Import your first workout to calculate recorded load.</p>}
          {data.activities.slice().reverse().map(activity=><div className="training-activity-row" key={activity.id}><div><strong>{activity.title}</strong><small>{formatDate(activity.date)} · {activity.load?activity.load.value+' AU'+(activity.load.estimated?' estimated':''):'Unscored'}</small></div>
            <label>Session RPE<input aria-label={'RPE for '+activity.title} type="number" min="1" max="10" defaultValue={activity.rpe??''} disabled={busy} onBlur={event=>{const rpe=Number(event.target.value);if(event.target.value&&rpe!==activity.rpe)post({action:'rate-workout',id:activity.id,rpe});}}/></label>
            {activity.raw_activities.length > 1 && <div className="mt-2 space-y-2">
              <label>Primary source<select aria-label={'Primary source for ' + activity.title} value={activity.primary_activity_id}
                disabled={busy} onChange={event => post({ action: 'choose-source', id: activity.id, source: event.target.value })}>
                {activity.raw_activities.map(source => <option value={source.id} key={source.id}>{source.device_model} · {Math.round(source.duration_sec / 60)} min</option>)}
              </select></label>
              {!activity.resolved && activity.primary_activity_id && <button type="button" disabled={busy}
                onClick={() => post({ action: 'choose-source', id: activity.id, source: activity.primary_activity_id })}>Confirm primary source</button>}
              {activity.raw_activities.filter(source => source.id !== activity.primary_activity_id).map(source =>
                <button key={source.id} type="button" disabled={busy}
                  onClick={() => post({ action: 'split-source', id: activity.id, source: source.id })}>Keep {source.device_model || source.provider} as a separate workout</button>)}
            </div>}
          </div>)}
        </article>
      </>}
      {data&&view==='import'&&<article className="training-card import-card"><h2>FIT, GPX, or TCX</h2><p className="training-muted">One session per file, up to 4 MB. Original files are retained privately. Matching sessions are grouped once; duplicate uploads are ignored.</p>
        <form onSubmit={async event=>{
          event.preventDefault();setBusy(true);setError('');setNotice('');
          const form=event.currentTarget;
          try{const response=await fetch('/api/training/import',{method:'POST',body:new FormData(form)}),result=await response.json();if(!response.ok)throw Error(result.error);await refresh();setNotice(result.duplicate?'This file was already imported.':'Imported '+result.samples+' samples · '+result.flags.length+' quality flags · server '+result.elapsed_ms+' ms');form.reset();}
          catch(error){setError(error instanceof Error?error.message:'Import failed.');}finally{setBusy(false);}
        }}><label>Workout file<input name="file" type="file" required accept=".fit,.gpx,.tcx"/></label><label>Session RPE (optional)<input name="rpe" type="number" min="1" max="10" placeholder="1–10"/></label><button className="training-primary" disabled={busy}>{busy?'Importing…':'Import workout'}</button></form>
        <p className="training-muted">Quality checks preserve raw samples, exclude invalid HR/power values and isolated power spikes, and flag possible cadence lock for review. Automatic device sync and watch delivery await provider setup.</p>
      </article>}
      {data&&view==='wellness'&&<article className="training-card"><div className="training-toolbar"><h2>Check in</h2><input aria-label="Check-in date" type="date" value={checkinDate} onChange={event=>setCheckinDate(event.target.value)}/></div>
        <form key={checkinDate+'-'+(checkin?.version||0)} onSubmit={event=>{
          event.preventDefault();const form=new FormData(event.currentTarget),value=(name:string)=>form.get(name)?Number(form.get(name)):null;
          post({action:'save-checkin',checkin:{date:checkinDate,version:checkin?.version||0,resting_hr:value('resting_hr'),hrv_rmssd:value('hrv_rmssd'),sleep_min:value('sleep_min'),sleep_quality:value('sleep_quality'),soreness:value('soreness'),fatigue:value('fatigue'),notes:String(form.get('notes')||'')}});
        }}><div className="training-form-grid">
          {([['resting_hr','Resting HR · bpm',25,240],['hrv_rmssd','Overnight HRV · RMSSD ms',1,500],['sleep_min','Sleep duration · minutes',0,1440],['sleep_quality','Sleep quality · 1–5',1,5],['soreness','Soreness · 1–10',1,10],['fatigue','Fatigue · 1–10',1,10]] as const).map(([key,label,min,max])=><label key={key}>{label}<input name={key} type="number" min={min} max={max} step={key==='hrv_rmssd'?'any':'1'} defaultValue={checkin?.[key]??''}/></label>)}
          <label className="training-span">Notes<textarea name="notes" maxLength={4000} defaultValue={checkin?.notes||''}/></label>
        </div><button className="training-primary" disabled={busy}>Save check-in</button></form>
        <p className="training-muted">Prior 21-day HRV baseline · {data.hrvBaseline.value===null?'Collect at least 7 reported nights':data.hrvBaseline.value.toFixed(1)+' ms median'} · {data.hrvBaseline.days} nights recorded. Baseline calculations exclude today.</p>
      </article>}
    </main>
    {draft&&<div className="training-overlay" onClick={event=>{if(event.target===event.currentTarget)setDraft(null);}}><section className="training-builder" role="dialog" aria-modal="true" aria-label="Structured workout builder">
      <div className="training-toolbar"><h2>{draft.version?'Edit workout':'Plan a workout'}</h2><button aria-label="Close builder" onClick={()=>setDraft(null)}>×</button></div>
      <form onSubmit={async event=>{event.preventDefault();if(await post({action:'save-plan',plan:draft})){setDraft(null);setAnchor(draft.planned_date);}}}>
        <div className="training-form-grid"><label>Title<input required maxLength={200} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label><label>Date<input required type="date" value={draft.planned_date} onChange={event=>setDraft({...draft,planned_date:event.target.value})}/></label>
          <label>Sport<select value={draft.sport_slug} onChange={event=>setDraft({...draft,sport_slug:event.target.value})}>{sports.map(sport=><option key={sport}>{sport}</option>)}</select></label>
          <label>Planned session RPE<input type="number" min="1" max="10" value={draft.planned_rpe??''} onChange={event=>setDraft({...draft,planned_rpe:event.target.value?Number(event.target.value):null})}/></label>
          <label>Duration · minutes<input required type="number" min="1" max="1440" disabled={Boolean(draft.steps.length)} value={draft.steps.length?Math.round(draft.steps.reduce((sum,step)=>sum+step.seconds*step.repeats,0)/60):draft.target_duration_min} onChange={event=>setDraft({...draft,target_duration_min:Number(event.target.value)})}/></label>
          <label>Target distance · km<input type="number" min="0" max="1000" step="any" value={draft.target_distance_meters===null?'':draft.target_distance_meters/1000} onChange={event=>setDraft({...draft,target_distance_meters:event.target.value?Number(event.target.value)*1000:null})}/></label></div>
        <h3>Workout steps</h3><div className="training-step-preview">{draft.steps.map((step,index)=><span key={index} title={step.kind+' · '+step.seconds+' sec × '+step.repeats} style={{flex:step.seconds*step.repeats,background:step.kind==='work'?'var(--accent)':'var(--border-strong)'}}/>)}</div>
        {draft.steps.map((step,index)=><div className="training-step" key={index}>
          <label>Phase<select value={step.kind} onChange={event=>setStep(index,{kind:event.target.value as WorkoutStep['kind']})}>{['warmup','work','recovery','cooldown'].map(kind=><option key={kind}>{kind}</option>)}</select></label>
          <label>Seconds<input type="number" required min="1" max="86400" value={step.seconds} onChange={event=>setStep(index,{seconds:Number(event.target.value)})}/></label>
          <label>Repeat step<input type="number" required min="1" max="100" value={step.repeats} onChange={event=>setStep(index,{repeats:Number(event.target.value)})}/></label>
          <label>Target<select value={step.target} onChange={event=>setStep(index,{target:event.target.value as WorkoutStep['target'],low:null,high:null})}>{['open','rpe','hr','power','pace'].map(target=><option key={target}>{target}</option>)}</select></label>
          {step.target!=='open'&&<><label>Low<input required type="number" min="1" step="any" value={step.low??''} onChange={event=>setStep(index,{low:Number(event.target.value)})}/></label><label>High<input required type="number" min="1" step="any" value={step.high??''} onChange={event=>setStep(index,{high:Number(event.target.value)})}/></label></>}
          <button type="button" aria-label={'Remove step '+(index+1)} onClick={()=>setDraft({...draft,steps:draft.steps.filter((_,i)=>i!==index)})}>×</button>
        </div>)}
        <p className="training-muted">HR in bpm · power in watts · pace in seconds/km · RPE 1–10. Repeats apply to one step.</p>
        <div className="training-toolbar"><button type="button" onClick={()=>setDraft({...draft,steps:[...draft.steps,newStep()]})}>+ Add step</button><button type="button" onClick={()=>setDraft({...draft,steps:[...draft.steps,...Array.from({length:8},(_,i)=>({...newStep(),kind:(i%2?'recovery':'work') as WorkoutStep['kind'],seconds:i%2?120:180}))]})}>+ 4× work / recovery</button></div>
        <label>Notes<textarea maxLength={4000} value={draft.notes||''} onChange={event=>setDraft({...draft,notes:event.target.value})}/></label>
        {error&&<p role="alert" className="training-error">{error}</p>}<button className="training-primary" disabled={busy}>Save workout</button>
      </form>
    </section></div>}
  </div>;
}
