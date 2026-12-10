/**
 * Converts a wall-clock time in a named IANA timezone to a UTC instant, independent of the
 * server's own timezone. Times that do not exist (spring-forward gap) or occur twice
 * (fall-back overlap) are rejected rather than guessed.
 */
const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function offsetMs(instant: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(instant));
  const n = (type: string) => Number(parts.find(p => p.type === type)?.value);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(instant / 1000) * 1000;
}

export type ZonedResult = { ok: true; iso: string } | { ok: false; reason: 'format' | 'invalid' | 'nonexistent' | 'ambiguous' };

export function zonedWallTimeToUtc(local: string, tz: string): ZonedResult {
  const m = LOCAL.exec(local);
  if (!m) return { ok: false, reason: 'format' };
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number);
  const wall = Date.UTC(y, mo - 1, d, h, mi, s);
  const check = new Date(wall);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) {
    return { ok: false, reason: 'invalid' };
  }
  // Try the offsets in effect a day either side; each candidate must map back to the same wall time.
  const offsets = new Set([offsetMs(wall - 86_400_000, tz), offsetMs(wall, tz), offsetMs(wall + 86_400_000, tz)]);
  const hits = new Set<number>();
  for (const off of offsets) {
    const candidate = wall - off;
    if (candidate + offsetMs(candidate, tz) === wall) hits.add(candidate);
  }
  if (hits.size === 0) return { ok: false, reason: 'nonexistent' };
  if (hits.size > 1) return { ok: false, reason: 'ambiguous' };
  return { ok: true, iso: new Date([...hits][0]).toISOString() };
}
