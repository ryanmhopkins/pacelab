import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validAthleteSettings } from '../src/lib/health/athlete-settings.ts';
const hr=()=>({method:'max',threshold:null,bounds:[0,60,70,80,90,100]});
const power=()=>({method:'percent',threshold:250,bounds:[0,55,75,90,105,120,150,200]});
const athlete=()=>({displayName:'Ryan',units:'imperial',timezone:'America/New_York',weekStart:'monday',
  hr:{general:hr(),running:hr(),cycling:hr(),swimming:hr()},power:{cycling:power(),running:power()},
  thresholdPaceSec:300,paceBounds:[50,75,85,95,100,110,150],stepGoal:10000,sleepGoalMin:480,weeklyMinutes:300});
test('accepts independent sport profiles and custom bpm boundaries',()=>{
  const settings=athlete();
  settings.hr.running={method:'custom',threshold:165,bounds:[0,120,140,155,170,195]};
  assert.equal(validAthleteSettings(settings),true);
});
test('rejects overlapping or descending zones, invalid timezones and missing sport profiles',()=>{
  const invalid=athlete();invalid.hr.running.bounds=[0,60,80,70,90,100];
  assert.equal(validAthleteSettings(invalid),false);
  const timezone=athlete();timezone.timezone='invalid/timezone';
  assert.equal(validAthleteSettings(timezone),false);
  const missing=athlete();delete missing.hr.swimming;
  assert.equal(validAthleteSettings(missing),false);
});
test('rejects zero thresholds, unsafe numerical values and invalid goal values',()=>{
  const powerSettings=athlete();powerSettings.power.cycling.threshold=0;
  assert.equal(validAthleteSettings(powerSettings),false);
  const bounds=athlete();bounds.hr.general.bounds[5]=Infinity;
  assert.equal(validAthleteSettings(bounds),false);
  const goals=athlete();goals.sleepGoalMin=-1;
  assert.equal(validAthleteSettings(goals),false);
});
test('supports variable zone counts and preserves older saved profiles',()=>{
  const small=athlete();
  small.hr.general.bounds=[0,100];
  small.power.cycling.bounds=[0,75,110,200];
  small.paceBounds=[50,100,150];
  assert.equal(validAthleteSettings(small),true);
  const many=athlete();
  many.hr.running.bounds=Array.from({length:13},(_,i)=>i*10);
  assert.equal(validAthleteSettings(many),true);
  many.hr.running.bounds.push(130);
  assert.equal(validAthleteSettings(many),false);
});
