import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitnessSeries, compliance, validSteps, sanitizeSamples } from '../src/lib/training/model.ts';

test('PMC includes rest days, uses prior-day balance, and projects only future planned load',()=>{
  const rows=fitnessSeries([{date:'2026-12-01',load:420}],[{date:'2026-12-01',load:900},{date:'2026-12-03',load:300}],'2026-12-02',2);
  assert.equal(rows[0].ctl,10);assert.equal(rows[0].atl,60);assert.equal(rows[0].tsb,0);
  assert.equal(rows[1].tsb,-50);assert.equal(rows[1].load,0);
  assert.equal(rows[2].load,300);assert.equal(rows[2].projected,true);
});
test('compliance uses symmetric variance and missing measurements remain unknown',()=>{
  assert.equal(compliance(60,54).status,'on-target');
  assert.equal(compliance(60,75).status,'adjusted');
  assert.equal(compliance(60,90).status,'off-target');
  assert.equal(compliance(null,60).status,'unknown');
});
test('builder validates target units, repeats, duration and ranges',()=>{
  const step={kind:'work',seconds:180,repeats:4,target:'hr',low:140,high:160};
  assert.equal(validSteps([step]),true);
  assert.equal(validSteps([{...step,low:180,high:140}]),false);
  assert.equal(validSteps([{...step,repeats:100,seconds:86400}]),false);
  assert.equal(validSteps([{...step,target:'rpe',low:5,high:11}]),false);
});
test('sample cleanup preserves raw values and excludes isolated power artifacts',()=>{
  const samples=Array.from({length:5},(_,index)=>({time:index*1000,hr:140,power:index===2?1800:200,cadence:80,lat:null,lon:null,distance:index*3}));
  const result=sanitizeSamples(samples);
  assert.equal(samples[2].power,1800);
  assert.equal(result.clean[2].power,null);
  assert.equal(result.flags.length,1);
});
