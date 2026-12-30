import {registerBoards,type SourceKey} from './board-registry';
export type {SourceKey} from './board-registry';
export const builtInBoards = [
  { key: 'greenhouse:cloudflare', company: 'Cloudflare', provider: 'Greenhouse', board: 'cloudflare' },
  { key: 'greenhouse:figma', company: 'Figma', provider: 'Greenhouse', board: 'figma' },
  { key: 'lever:spotify', company: 'Spotify', provider: 'Lever', board: 'spotify' },
] as const;
export const SOURCES = registerBoards(builtInBoards,process.env.NEXT_PUBLIC_CAREEROS_JOB_BOARDS);
export type DiscoveryJob = { source: SourceKey; id: string; company: string; title: string; location: string; url: string; updatedAt: string | null; publishedAt: string | null };
export function getSource(key: unknown) { return SOURCES.find(source => source.key === key) ?? null; }
export function validJobId(source: unknown, id: unknown): id is string {
  const config = getSource(source);
  if (!config || typeof id !== 'string') return false;
  return config.provider === 'Greenhouse'
    ? /^[1-9][0-9]{0,15}$/.test(id) && Number.isSafeInteger(Number(id))
    : id.length === 36 && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
}
const record = (v: unknown): Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
const text = (v: unknown, limit: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= limit ? v.trim() : null;
const timestamp = (v: unknown) => typeof v === 'string' && v.length <= 40 && /^\d{4}-\d\d-\d\dT/.test(v) && Number.isFinite(Date.parse(v)) ? v : null;
export const isExcludedTitle = (title: unknown): boolean => typeof title === 'string' && /\b(sales|account executive|account manager|business development|commission|driver|driving|delivery rider)\b/i.test(title);
export function parseJob(source: unknown, value: unknown): DiscoveryJob | null {
  const config = getSource(source); if (!config) return null;
  const raw = record(value);
  const id = typeof raw.id === 'number' && Number.isSafeInteger(raw.id) ? String(raw.id) : raw.id;
  if (!validJobId(source, id)) return null;
  const title = text(config.provider === 'Greenhouse' ? raw.title : raw.text, 120);
  if (!title || isExcludedTitle(title)) return null;
  const url = canonicalPostingUrl(config.key, id, config.provider === 'Greenhouse' ? raw.absolute_url : raw.hostedUrl);
  if (!url) return null;
  return {source: config.key, id, company: config.company, title, location: text(config.provider === 'Greenhouse' ? record(raw.location).name : record(raw.categories).location, 300) ?? 'Location unknown', url, updatedAt: timestamp(raw.updated_at), publishedAt: config.provider === 'Greenhouse' ? timestamp(raw.first_published) : null};
}

// No arbitrary posting hosts, credentials, ports, escapes or path normalization.
// Query values never become fetch targets. Canonical identity ignores approved tracking fields.
export function canonicalPostingUrl(source: unknown, id: unknown, value: unknown): string | null {
  const config = getSource(source);
  if (!config || !validJobId(source, id) || typeof value !== 'string' || value.length > 2048 || /[\s\\\u0000-\u001f\u007f]/.test(value)) return null;
  const hosts = config.provider === 'Greenhouse' ? ['boards.greenhouse.io', 'job-boards.greenhouse.io'] : ['jobs.lever.co'];
  const path = config.provider === 'Greenhouse' ? `/${config.board}/jobs/${id}` : `/${config.board}/${id}`;
  const base = hosts.find(host => value === `https://${host}${path}` || value.startsWith(`https://${host}${path}?`));
  if (!base) return null;
  try {
    const url = new URL(value);
    if (url.hash || [...url.searchParams].some(([key, v]) => !['gh_jid', 'lever-source', 'utm_source', 'utm_medium', 'utm_campaign'].includes(key) || v.length > 200 || (key === 'gh_jid' && v !== id))) return null;
    return `https://${hosts[0]}${path}`;
  } catch { return null; }
}
// A pipe separates alternatives. Within a keyword group every word must
// match. Locations keep phrase matching so "New York" stays together.
export function filterJobs(jobs: DiscoveryJob[], keywords: string, location: string, hideSenior = false): DiscoveryJob[] {
  const terms = (input: string) => input.slice(0, 120).toLowerCase().split('|').map(part => part.trim()).filter(Boolean);
  const groups = terms(keywords).map(part => part.split(/\s+/));
  const places = terms(location);
  return jobs.filter(job => {
    if (hideSenior && /\b(senior|sr|staff|principal|director|vp)\b/i.test(job.title)) return false;
    const heading = (job.title + ' ' + job.company).toLowerCase();
    return (!groups.length || groups.some(group => group.every(word => heading.includes(word)))) &&
      (!places.length || places.some(place => job.location.toLowerCase().includes(place)));
  });
}
