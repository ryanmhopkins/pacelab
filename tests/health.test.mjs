import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateSteps, canonicalSleep, canonicalVo2, activityLoad, trainingLoad } from '../src/lib/health/engine.ts';

const start=Date.parse('2026-12-13T00:00:00Z'),hour=3600000;
const row=(id,provider,left,right,value,kind='steps',granularity='interval')=>({
  id,external_id:id,provider,started_at:new Date(start+left*hour).toISOString(),
  ended_at:new Date(start+right*hour).toISOString(),value,kind,granularity,sport:'running',
});
const priority=['garmin','apple_health'];
test('fully overlapping wearables and retried records count a single source',()=>{
  const a=row('a','garmin',8,9,1000);
  const result=aggregateSteps([a,a,row('b','apple_health',8,9,1200)],start,start+24*hour,priority);
  assert.equal(result.steps,1000);
  assert.deepEqual(result.sources,['garmin']);
});
test('partial overlaps prorate the selected intervals and retain disjoint coverage',()=>{
  const result=aggregateSteps([row('a','garmin',8,10,2000),row('b','apple_health',9,11,2400)],start,start+24*hour,priority);
  assert.equal(result.steps,3200);
  assert.equal(result.coverageHours,3);
  assert.equal(result.estimated,true);
});
test('daily totals select one provider and never stack onto intervals',()=>{
  const totals=[row('a','garmin',0,24,8000,'steps','daily'),row('b','apple_health',0,24,9500,'steps','daily')];
  assert.equal(aggregateSteps(totals,start,start+24*hour,priority).steps,8000);
  assert.equal(aggregateSteps([...totals,row('c','garmin',8,9,500)],start,start+24*hour,priority).steps,500);
  assert.equal(aggregateSteps([],start,start+24*hour,priority).steps,null);
});
test('midnight and 23 hour windows clip intervals without duplicating counts',()=>{
  const a=row('a','garmin',-1,1,200);
  assert.equal(aggregateSteps([a],start,start+23*hour,priority).steps,100);
  assert.equal(aggregateSteps([row('b','garmin',0,23,2300)],start,start+23*hour,priority).steps,2300);
});
test('sleep overlapping sources choose one session but retain a separate nap',()=>{
  const result=canonicalSleep([row('a','garmin',0,8,420,'sleep'),row('b','apple_health',.1,8.1,430,'sleep'),row('c','garmin',13,14,45,'sleep')],priority);
  assert.equal(result.length,2);
  assert.equal(result.reduce((sum,item)=>sum+item.value,0),465);
});
test('VO2 estimates stay separate by sport and prefer configured source',()=>{
  const result=canonicalVo2([row('a','garmin',9,9,48,'vo2max','point'),row('b','apple_health',10,10,52,'vo2max','point'),
    {...row('c','garmin',11,11,54,'vo2max','point'),sport:'cycling'}],priority);
  assert.deepEqual(result.map(item=>item.value),[48,54]);
});
test('training load scores canonical workouts once and handles missing intensity honestly',()=>{
  const settings={priority,restingHr:50,maxHr:190};
  const activity={id:'workout',started_at:new Date(start).toISOString(),duration_min:60,rpe:7,avg_hr:150};
  assert.equal(activityLoad(activity,settings).value,420);
  assert.equal(trainingLoad([activity,activity],settings).length,1);
  assert.equal(activityLoad({...activity,rpe:null},{...settings,maxHr:null}),null);
  assert.equal(activityLoad({...activity,rpe:null},settings).estimated,true);
  assert.equal(activityLoad({...activity,rpe:0},settings).value,0);
  assert.equal(activityLoad({...activity,duration_min:0},settings),null);
});
