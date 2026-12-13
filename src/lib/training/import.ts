import { Decoder, Stream } from '@garmin/fitsdk';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { sanitizeSamples, type ActivityImport, type Sample } from './model';

type Node = Record<string, any>;
const list=(value: Node | Node[] | undefined): Node[] => !value?[]:Array.isArray(value)?value:[value];
const numeric=(value: unknown): number | null => value!==undefined && value!==null && value!=='' && Number.isFinite(Number(value))?Number(value):null;
function timestamp(value: unknown) {
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw Error('The file contains a missing or invalid timestamp.');
  return date.getTime();
}
function distance(a: Sample,b: Sample) {
  if (a.lat===null || a.lon===null || b.lat===null || b.lon===null) return 0;
  const radians=Math.PI/180,lat=(b.lat-a.lat)*radians,lon=(b.lon-a.lon)*radians;
  const h=Math.sin(lat/2)**2+Math.cos(a.lat*radians)*Math.cos(b.lat*radians)*Math.sin(lon/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function decodeActivity(bytes: Uint8Array, name: string): ActivityImport {
  const extension=name.split('.').at(-1)?.toLowerCase();
  let samples: Sample[]=[],title=name.replace(/\.[^.]+$/,''),sport='running',summary: Node={};
  if (extension==='fit') {
    const decoder=new Decoder(Stream.fromByteArray([...bytes]));
    if (!decoder.isFIT() || !decoder.checkIntegrity()) throw Error('FIT integrity validation failed.');
    const {messages,errors}=decoder.read();
    if (errors.length) throw Error('The FIT file could not be decoded completely.');
    if ((messages.sessionMesgs?.length||0)!==1) throw Error('Import one FIT session per file.');
    summary=messages.sessionMesgs![0];
    sport=String(summary.sport||'running');
    const degrees=(value: unknown)=>{const n=numeric(value);return n===null?null:n*180/2147483648;};
    samples=(messages.recordMesgs||[]).map(row=>({
      time:timestamp(row.timestamp),hr:numeric(row.heartRate),power:numeric(row.power),cadence:numeric(row.cadence),
      distance:numeric(row.distance),lat:degrees(row.positionLat),lon:degrees(row.positionLong),
    }));
  } else if (extension==='gpx' || extension==='tcx') {
    const xml=new TextDecoder().decode(bytes);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('XML declarations with custom entities are unsupported.');
    if (XMLValidator.validate(xml)!==true) throw Error('The XML file is malformed.');
    const doc=new XMLParser({ignoreAttributes:false,removeNSPrefix:true,processEntities:false}).parse(xml) as Node;
    if(extension==='gpx'){
      const tracks=list(doc.gpx?.trk);
      if(tracks.length!==1)throw Error('Import one GPX track per file.');
      title=String(tracks[0].name||title);sport=String(tracks[0].type||'running');
      samples=list(tracks[0].trkseg).flatMap(segment=>list(segment.trkpt)).map(row=>{
        const extra=row.extensions?.TrackPointExtension||row.extensions||{};
        return {time:timestamp(row.time),hr:numeric(extra.hr),power:numeric(extra.power??row.extensions?.power),
          cadence:numeric(extra.cad),distance:null,lat:numeric(row['@_lat']),lon:numeric(row['@_lon'])};
      });
    } else {
      const activities=list(doc.TrainingCenterDatabase?.Activities?.Activity);
      if(activities.length!==1)throw Error('Import one TCX activity per file.');
      sport=String(activities[0]['@_Sport']||'running');
      samples=list(activities[0].Lap).flatMap(lap=>list(lap.Track)).flatMap(track=>list(track.Trackpoint)).map(row=>({
        time:timestamp(row.Time),hr:numeric(row.HeartRateBpm?.Value),power:numeric(row.Extensions?.TPX?.Watts),
        cadence:numeric(row.Cadence),distance:numeric(row.DistanceMeters),lat:numeric(row.Position?.LatitudeDegrees),
        lon:numeric(row.Position?.LongitudeDegrees),
      }));
    }
  } else throw Error('Choose a FIT, GPX, or TCX workout file.');
  if(samples.length<2 || samples.length>50000)throw Error('A workout needs 2–50,000 timestamped samples.');
  samples.sort((a,b)=>a.time-b.time);
  samples=[...new Map(samples.map(row=>[row.time,row])).values()];
  const started=samples[0].time,ended=samples.at(-1)!.time;
  if(ended<=started || ended-started>86400000)throw Error('Workout duration must be greater than zero and at most 24 hours.');
  const {clean,flags}=sanitizeSamples(samples);
  let gpsDistance=0;
  for(let i=1;i<clean.length;i++){
    const previous=clean[i-1],row=clean[i],seconds=(row.time-previous.time)/1000;
    const meters=distance(previous,row);
    if(seconds>0 && meters/seconds>45) {row.lat=null;row.lon=null;flags.push('GPS jump excluded from derived distance');}
    else if(seconds<=30)gpsDistance+=meters;
  }
  const mean=(key:'hr'|'power')=>{
    // Time-weight interval values and exclude gaps over 30 seconds.
    let sum=0,seconds=0;
    for(let i=1;i<clean.length;i++){
      const dt=(clean[i].time-clean[i-1].time)/1000,value=clean[i-1][key];
      if(value!==null && dt>0 && dt<=30){sum+=value*dt;seconds+=dt;}
    }
    return seconds?Math.round(sum/seconds):null;
  };
  const hrs=clean.map(row=>row.hr).filter((value):value is number=>value!==null);
  const normalized=sport.toLowerCase();
  const slug=/cycl|bik/.test(normalized)?'cycling':/swim/.test(normalized)?'swimming':/walk/.test(normalized)?'walking':
    /row/.test(normalized)?'rowing':/strength|train|fitness/.test(normalized)?'strength':'running';
  const recordedDistance=numeric(summary.totalDistance) ?? clean.at(-1)!.distance;
  return {title:title.slice(0,200),sport:slug,category:slug==='strength'?'strength':'cardio_distance',
    started_at:new Date(started).toISOString(),ended_at:new Date(ended).toISOString(),duration_sec:Math.round((ended-started)/1000),
    distance_meters:recordedDistance!==null && recordedDistance>=0?recordedDistance:gpsDistance||null,
    avg_hr:mean('hr'),max_hr:hrs.length?Math.max(...hrs):null,avg_power:mean('power'),samples,clean,flags:[...new Set(flags)]};
}
