"use client";
import { useEffect, useState } from "react";
import { Plus, Trash2, Search, Download } from "lucide-react";

const library = [
 ["Goblet squat","Legs","Kettlebell"],["Push-up","Chest","Bodyweight"],["Pull-up","Back","Bodyweight"],["Romanian deadlift","Legs","Barbell"],["Kettlebell swing","Conditioning","Kettlebell"],["Overhead press","Shoulders","Dumbbell"],["Plank","Core","Bodyweight"],["Reverse lunge","Legs","Bodyweight"],["Bent-over row","Back","Dumbbell"],["Stationary cycling","Cardio","Bike"]
];
type Exercise = {id:string;name:string;sets:string;reps:string;rest:string};
type Day = {id:string;name:string;exercises:Exercise[]};
type Routine = {name:string;days:Day[]};
const initial:Routine={name:"My workout routine",days:[{id:"day-1",name:"Day 1",exercises:[]}]};
const panel={background:"var(--bg-surface)",border:"1px solid var(--border)",borderRadius:"var(--radius-lg)",boxShadow:"var(--shadow-card)"};
const field={background:"var(--bg-solid)",border:"1px solid var(--border-strong)",borderRadius:"var(--radius-sm)",padding:"8px 10px",color:"var(--ink)",width:"100%"};
export default function Studio(){
 const [routine,setRoutine]=useState<Routine>(initial);
 const [query,setQuery]=useState("");
 const [day,setDay]=useState("day-1");
 const [status,setStatus]=useState("");
 useEffect(()=>{try{const raw=localStorage.getItem("pacelab-studio-v1");if(raw){const saved=JSON.parse(raw) as Routine;if(saved.days?.length){setRoutine(saved);setDay(saved.days[0].id)}}}catch{}},[]);
 const active=routine.days.find(d=>d.id===day)||routine.days[0];
 function change(fn:(d:Day)=>Day){setRoutine(r=>({...r,days:r.days.map(d=>d.id===active.id?fn(d):d)}));setStatus("");}
 function add(name:string){change(d=>({...d,exercises:[...d.exercises,{id:crypto.randomUUID(),name,sets:"3",reps:"10",rest:"60"}]}));}
 function save(){try{localStorage.setItem("pacelab-studio-v1",JSON.stringify(routine));setStatus("Saved on this device")}catch{setStatus("Unable to save on this device")}}
 function csv(){const quote=(v:string)=>'"'+v.replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';const rows=[["Day","Exercise","Sets","Reps or duration","Rest (seconds)"],...routine.days.flatMap(d=>d.exercises.map(e=>[d.name,e.name,e.sets,e.reps,e.rest]))];const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(quote).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="pacelab-routine.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <main className="mx-auto max-w-6xl p-4 md:p-8">
 <header className="mb-8 flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold" style={{color:"var(--accent)"}}>PaceLab / Studio</p><h1 className="text-3xl font-semibold tracking-tight">Routine builder</h1><p style={{color:"var(--ink-secondary)"}}>Discover exercises and build your own training program.</p></div><div className="flex gap-2"><button style={field} onClick={csv}><Download size={16} className="inline mr-1"/>CSV</button><button className="whitespace-nowrap rounded-xl px-4 py-2 text-white" style={{background:"var(--accent)"}} onClick={save}>Save routine</button></div></header>
 <div className="grid gap-5 md:grid-cols-[1fr_1.6fr]">
 <section style={panel} className="p-5"><h2 className="font-semibold text-lg">Exercise library</h2><p className="text-sm mb-4" style={{color:"var(--ink-secondary)"}}>Starter collection</p><label className="flex items-center gap-2"><Search size={18}/><input aria-label="Search exercises" style={field} placeholder="Search exercise, muscle or equipment" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="mt-4">{library.filter(e=>e.join(" ").toLowerCase().includes(query.toLowerCase())).map(e=><div key={e[0]} className="flex items-center justify-between gap-2 py-3" style={{borderBottom:"1px solid var(--border)"}}><div><p className="font-medium">{e[0]}</p><p className="text-xs" style={{color:"var(--ink-secondary)"}}>{e[1]} · {e[2]}</p></div><button aria-label={"Add "+e[0]} onClick={()=>add(e[0])} style={{color:"var(--accent)"}}><Plus size={22}/></button></div>)}</div></section>
 <section style={panel} className="p-5"><label className="text-sm">Routine name<input style={field} value={routine.name} onChange={e=>{setRoutine({...routine,name:e.target.value});setStatus("")}}/></label><div className="my-4 flex flex-wrap gap-2">{routine.days.map(d=><button key={d.id} className="rounded-lg px-3 py-2 text-sm" style={{background:d.id===active.id?"var(--accent-soft)":"var(--bg-subtle)",color:d.id===active.id?"var(--accent)":"var(--ink)"}} onClick={()=>setDay(d.id)}>{d.name}</button>)}<button onClick={()=>{const id=crypto.randomUUID();setRoutine(r=>({...r,days:[...r.days,{id,name:"Day "+(r.days.length+1),exercises:[]}]}));setDay(id);setStatus("")}}>+ Day</button></div><label className="text-sm">Day name<input style={field} value={active.name} onChange={e=>change(d=>({...d,name:e.target.value}))}/></label>
 {active.exercises.length===0&&<p className="py-8 text-center" style={{color:"var(--ink-secondary)"}}>Add exercises from the library to get started.</p>}
 {active.exercises.map(ex=><article key={ex.id} className="my-3 rounded-xl p-4" style={{border:"1px solid var(--border)"}}><div className="flex justify-between"><h3 className="font-medium">{ex.name}</h3><button aria-label={"Remove "+ex.name} onClick={()=>change(d=>({...d,exercises:d.exercises.filter(x=>x.id!==ex.id)}))}><Trash2 size={16}/></button></div><div className="mt-3 grid grid-cols-3 gap-2">{([["sets","Sets"],["reps","Reps / time"],["rest","Rest (s)"]] as const).map(([k,label])=><label key={k} className="text-xs">{label}<input style={field} value={ex[k]} onChange={e=>change(d=>({...d,exercises:d.exercises.map(x=>x.id===ex.id?{...x,[k]:e.target.value}:x)}))}/></label>)}</div></article>)}
 <p role="status" className="text-sm mt-4" style={{color:"var(--ink-secondary)"}}>{status||"Free prototype · one local routine"}</p></section></div></main>
}
