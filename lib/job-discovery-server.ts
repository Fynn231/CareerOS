import { sandboxEnabled } from './supabase/sandbox.mjs';
import { getSource, parseJob, validJobId, isExcludedTitle, type DiscoveryJob } from './job-discovery';
import type { JobSourceText } from './job-relevance';
export type DiscoveryFeed = {jobs: DiscoveryJob[]; checkedAt: string | null; partial: boolean; excluded: number; invalid: number; error?: string};
type Options = {fetcher?: typeof fetch; now?: () => Date};
const MAX_BYTES = 4_000_000;
const MAX_JOBS = 1000;
const FAILURE = 'Unable to load this provider. Retry later.';

// Only constructed literal-host / registered-board URLs reach fetch. This module
// is consumed by server pages/actions only, never a client component.
function endpoint(source: unknown, id?: unknown): string {
  const config = getSource(source);
  if (!config || (id !== undefined && !validJobId(source, id))) throw new Error('Invalid discovery identity.');
  return config.provider === 'Greenhouse'
    ? `https://boards-api.greenhouse.io/v1/boards/${config.board}/jobs${id === undefined ? '' : `/${id}`}`
    : `https://api.lever.co/v0/postings/${config.board}${id === undefined ? '' : `/${id}`}?mode=json${id === undefined ? '&limit=1001' : ''}`;
}
async function publicJson(url: string, fetcher: typeof fetch): Promise<unknown> {
  if (sandboxEnabled()) throw new Error('Live boards are disabled in the sandbox.');
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => {controller.abort(); reject(new Error(FAILURE));}, 10_000); });
  try {
    return await Promise.race([deadline, (async () => {
      const response = await fetcher(url, {method:'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal});
      if (!response.ok || response.redirected || !response.body) throw new Error(FAILURE);
      const size = response.headers.get('content-length');
      if (size && (!/^\d+$/.test(size) || Number(size) > MAX_BYTES)) throw new Error(FAILURE);
      reader = response.body.getReader();
      const chunks: Uint8Array[] = []; let length = 0;
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        length += chunk.value.byteLength;
        if (length > MAX_BYTES) throw new Error(FAILURE);
        chunks.push(chunk.value);
      }
      const bytes = new Uint8Array(length); let offset = 0;
      for (const chunk of chunks) {bytes.set(chunk, offset); offset += chunk.length;}
      return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes));
    })()]);
  } finally {
    clearTimeout(timer); controller.abort();
    if (reader) void reader.cancel().catch(() => undefined);
  }
}
export async function loadDiscoveryFeed(source: unknown, options: Options = {}): Promise<DiscoveryFeed> {
  try {
    const url = endpoint(source);
    const raw = await publicJson(url, options.fetcher ?? fetch);
    const config = getSource(source)!;
    const gh = raw as {jobs?: unknown; meta?: {total?: unknown}} | null;
    const rows = config.provider === 'Greenhouse' ? gh?.jobs : raw;
    if (!Array.isArray(rows)) throw new Error(FAILURE);
    const total = config.provider === 'Greenhouse' ? gh?.meta?.total : rows.length;
    if (total !== undefined && (!Number.isSafeInteger(total) || (total as number) < rows.length)) throw new Error(FAILURE);
    let excluded = 0, invalid = 0;
    const jobs: DiscoveryJob[] = [];
    const seen = new Set<string>();
    for (const row of rows.slice(0, MAX_JOBS)) {
      const job = parseJob(source, row);
      if (job && seen.has(job.id)) {invalid++; continue;}
      if (job) {seen.add(job.id); jobs.push(job);}
      else {
        const title = row?.title ?? row?.text;
        if (isExcludedTitle(title)) excluded++;
        else invalid++;
      }
    }
    return {jobs, checkedAt:(options.now?.() ?? new Date()).toISOString(), partial:total === undefined || invalid > 0 || rows.length > MAX_JOBS || (typeof total === 'number' && total > rows.length), excluded, invalid};
  } catch {
    return {jobs:[],checkedAt:null,partial:false,excluded:0,invalid:0,error:FAILURE};
  }
}
export async function fetchSelectedJob(source: unknown, id: unknown, options: Options = {}): Promise<DiscoveryJob> {
  if (!validJobId(source, id)) throw new Error('Invalid discovery identity.');
  const url = endpoint(source, id);
  try {
    const job = parseJob(source, await publicJson(url, options.fetcher ?? fetch));
    if (!job || job.id !== id) throw new Error();
    return job;
  } catch { throw new Error('This job is no longer listed or cannot be verified.'); }
}

// Text-only, deliberately conservative extraction, not an HTML renderer. Decode
// common provider entities before stripping markup; no resource is ever loaded.
// Reject oversize text rather than silently truncating a mandatory requirement.
function qualificationPlainText(value: unknown): string {
  if (typeof value !== 'string' || value.length > 120_000) throw new Error();
  const entities: Record<string,string> = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};
  let text=value;
  for(let pass=0;pass<2;pass++) text=text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,entity:string)=>{
    if(entity[0]!=='#') return entities[entity.toLowerCase()];
    const code=entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):Number(entity.slice(1));
    return code>0&&code<=0x10ffff&&!(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):' ';
  });
  return text.replace(/<!--[\s\S]*?(?:-->|$)/g,' ').replace(/<(script|style|iframe|object|svg|template)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,' ').replace(/<[^>]*(?:>|$)/g,' ').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
}
export async function fetchQualificationJobText(source:unknown,id:unknown,options:Options={}):Promise<JobSourceText> {
  try {
    if(!validJobId(source,id)) throw new Error();
    const raw=await publicJson(endpoint(source,id),options.fetcher??fetch);
    const job=parseJob(source,raw);
    if(!job||job.id!==id) throw new Error();
    const data=raw as Record<string,unknown>;
    let text:string;
    if(getSource(source)!.provider==='Greenhouse') text=qualificationPlainText(data.content);
    else {
      const lists=data.lists===undefined?[]:data.lists;
      if(!Array.isArray(lists)||lists.length>100) throw new Error();
      const parts=[data.descriptionPlain??data.description,...lists.flatMap(list=>{
        if(!list||typeof list!=='object') throw new Error();
        return [list.text,list.content];
      }),data.additionalPlain??data.additional];
      text=parts.filter(part=>part!==undefined&&part!==null).map(qualificationPlainText).filter(Boolean).join(' ');
    }
    if(!text||text.length>120_000) throw new Error();
    return {status:'available',source:job.source,jobId:job.id,url:job.url,retrievedAt:(options.now?.()??new Date()).toISOString(),text};
  } catch {return {status:'unavailable',reason:'Public job text could not be retrieved safely. Use manual review; employer-backed requirements remain Unknown. Reload to retry.'};}
}
