import { describe, expect, it } from 'vitest';
import { zonedWallTimeToUtc } from './zoned-time';

describe('zonedWallTimeToUtc', () => {
  it('uses the stated timezone, not the server timezone', () => {
    expect(zonedWallTimeToUtc('2026-12-10T17:00', 'America/Chicago')).toEqual({ ok: true, iso: '2026-12-10T23:00:00.000Z' });
    expect(zonedWallTimeToUtc('2026-07-10T17:00', 'America/Chicago')).toEqual({ ok: true, iso: '2026-07-10T22:00:00.000Z' });
    expect(zonedWallTimeToUtc('2026-12-10T09:30:15', 'Asia/Kolkata')).toEqual({ ok: true, iso: '2026-12-10T04:00:15.000Z' });
    expect(zonedWallTimeToUtc('2026-12-10T17:00', 'UTC')).toEqual({ ok: true, iso: '2026-12-10T17:00:00.000Z' });
  });
  it('rejects malformed, impossible, nonexistent and ambiguous times', () => {
    expect(zonedWallTimeToUtc('2026-12-10 17:00', 'UTC')).toEqual({ ok: false, reason: 'format' });
    expect(zonedWallTimeToUtc('2026-12-10T17:00Z', 'UTC')).toEqual({ ok: false, reason: 'format' });
    expect(zonedWallTimeToUtc('2026-02-30T10:00', 'UTC')).toEqual({ ok: false, reason: 'invalid' });
    expect(zonedWallTimeToUtc('2026-12-10T24:00', 'UTC')).toEqual({ ok: false, reason: 'invalid' });
    expect(zonedWallTimeToUtc('2026-03-08T02:30', 'America/Chicago')).toEqual({ ok: false, reason: 'nonexistent' });
    expect(zonedWallTimeToUtc('2026-11-01T01:30', 'America/Chicago')).toEqual({ ok: false, reason: 'ambiguous' });
  });
});
