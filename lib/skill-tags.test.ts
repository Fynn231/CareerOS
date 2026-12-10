import { describe, expect, it } from 'vitest';
import { parseSkillTags, validSkillTags } from './skill-tags';

describe('skill tags', () => {
  it('splits, trims, collapses spaces and de-duplicates case-insensitively', () => {
    expect(parseSkillTags(' SQL, python ,\nhelp   desk, sql,, ')).toEqual({ ok: true, tags: ['SQL', 'python', 'help desk'] });
    expect(parseSkillTags('')).toEqual({ ok: true, tags: [] });
  });
  it('enforces the same limits as the database', () => {
    expect(parseSkillTags('x'.repeat(61)).ok).toBe(false);
    expect(parseSkillTags(Array.from({ length: 41 }, (_, i) => `t${i}`).join(',')).ok).toBe(false);
    expect(parseSkillTags('a\u0007b').ok).toBe(false);
    expect(validSkillTags(['SQL'])).toBe(true);
    expect(validSkillTags([''])).toBe(false);
    expect(validSkillTags('SQL')).toBe(false);
    expect(parseSkillTags('a\u0085b').ok).toBe(false);
    expect(parseSkillTags('😀'.repeat(60))).toEqual({ ok: true, tags: ['😀'.repeat(60)] });
  });
  it('accepts every value the database accepts, so one row cannot disable the library', () => {
    expect(validSkillTags(['\u00a0'])).toBe(true);
    expect(validSkillTags(['😀'.repeat(60)])).toBe(true);
    expect(validSkillTags(['😀'.repeat(61)])).toBe(false);
    expect(validSkillTags(['   '])).toBe(false);
  });
});
