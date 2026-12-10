/** Owner-entered skill tags on a résumé version. Mirrors public.valid_skill_tags() in the database. */
export const MAX_SKILL_TAGS = 40;
export const MAX_SKILL_TAG_CHARS = 60;
// Same as Postgres [[:cntrl:]] in UTF-8: C0, DEL and C1 controls.
const CONTROL = /\p{Cc}/u;
/** Postgres btrim() strips only ASCII spaces; char_length() counts code points. */
const sqlLength = (t: string) => [...t.replace(/^ +| +$/g, '')].length;

export const validSkillTags = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length <= MAX_SKILL_TAGS && value.every(t =>
    typeof t === 'string' && sqlLength(t) >= 1 && sqlLength(t) <= MAX_SKILL_TAG_CHARS && !CONTROL.test(t));

/** Parses "SQL, Python, help desk" into clean, de-duplicated tags (first spelling kept). */
export function parseSkillTags(text: string): { ok: true; tags: string[] } | { ok: false; error: string } {
  if (CONTROL.test(text.replace(/[\r\n]/g, ','))) return { ok: false, error: 'Tags cannot contain control characters.' };
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of text.split(/[,\r\n]+/)) {
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (!tag) continue;
    if ([...tag].length > MAX_SKILL_TAG_CHARS) return { ok: false, error: `Each tag must be ${MAX_SKILL_TAG_CHARS} characters or fewer.` };
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  if (tags.length > MAX_SKILL_TAGS) return { ok: false, error: `Use at most ${MAX_SKILL_TAGS} tags.` };
  return { ok: true, tags };
}
