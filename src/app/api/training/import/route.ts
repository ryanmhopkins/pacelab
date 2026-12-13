import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { decodeActivity } from '@/lib/training/import';

export const runtime='nodejs';
export const maxDuration=60;
export async function POST(req: NextRequest) {
  if(req.headers.get('origin')!==req.nextUrl.origin)return NextResponse.json({error:'Invalid origin'},{status:403});
  const db=await createServerSupabase();
  const {data:{user}}=await db.auth.getUser();
  if(!user)return NextResponse.json({error:'Sign in required'},{status:401});
  const started=performance.now();
  try {
    const form=await req.formData(),file=form.get('file');
    if(!(file instanceof File) || !file.size || file.size>4*1024*1024)throw Error('Choose a workout file up to 4 MB.');
    const rpe=form.get('rpe')?Number(form.get('rpe')):null;
    if(rpe!==null && (!Number.isInteger(rpe)||rpe<1||rpe>10))throw Error('RPE must be between 1 and 10.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const hash=createHash('sha256').update(bytes).digest('hex');
    const activity=decodeActivity(bytes,file.name);
    const extension=file.name.split('.').at(-1)!.toLowerCase(),key=user.id+'/'+hash+'.'+extension;
    const upload=await db.storage.from('raw-workouts').upload(key,bytes,{contentType:'application/octet-stream',upsert:false});
    if(upload.error){
      const existing=await db.storage.from('raw-workouts').list(user.id,{search:hash});
      if(existing.error || !existing.data.some(row=>row.name===hash+'.'+extension))throw Error('The original workout file could not be stored.');
    }
    const result=await db.rpc('import_workout',{p:{...activity,rpe,has_gps:activity.clean.some(row=>row.lat!==null&&row.lon!==null)},file_key:key,file_hash:hash});
    if(result.error)throw Error('Import could not be committed. The original file is retained so the same upload can be retried.');
    return NextResponse.json({...result.data,flags:activity.flags,samples:activity.samples.length,elapsed_ms:Math.round(performance.now()-started)});
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:'Import failed'},{status:400});
  }
}
