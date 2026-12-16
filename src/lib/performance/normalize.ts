export type ActivityInput = { provider: string; externalId: string; sport: string; startedAt: string; endedAt: string; durationSeconds: number; distanceMeters?: number };
export function normalizeActivity(input: ActivityInput): ActivityInput {
 const provider = input.provider.trim().toLowerCase(), externalId = input.externalId.trim(), sport = input.sport.trim().toLowerCase();
 const start = Date.parse(input.startedAt), end = Date.parse(input.endedAt);
 if (!provider || !externalId || !sport || !Number.isFinite(start) || !Number.isFinite(end) || end <= start) throw new Error('Invalid activity identity or timestamps');
 if (!Number.isSafeInteger(input.durationSeconds) || input.durationSeconds <= 0 || input.durationSeconds > Math.ceil((end-start)/1000)+1) throw new Error('Invalid duration');
 if (input.distanceMeters !== undefined && (!Number.isFinite(input.distanceMeters) || input.distanceMeters < 0)) throw new Error('Invalid distance');
 return {...input,provider,externalId,sport,startedAt:new Date(start).toISOString(),endedAt:new Date(end).toISOString()};
}
// Candidate only: overlapping sessions must not be automatically merged.
export function possibleDuplicate(a: ActivityInput,b: ActivityInput): boolean {
 if(a.provider===b.provider && a.externalId===b.externalId) return true;
 if(a.provider===b.provider || a.sport!==b.sport) return false;
 const as=Date.parse(a.startedAt), ae=Date.parse(a.endedAt), bs=Date.parse(b.startedAt), be=Date.parse(b.endedAt);
 const overlap=Math.max(0,Math.min(ae,be)-Math.max(as,bs));
 return Math.abs(as-bs)<=120000 && overlap/Math.max(ae-as,be-bs)>=0.9;
}
