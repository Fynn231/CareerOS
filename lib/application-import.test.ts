import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseImport, previewImport } from './application-import';
import { countApplications, type ApplicationRecord } from './application-records';

const csv = readFileSync(path.join(__dirname, '../tests/fixtures/anonymized-applications.csv'), 'utf8');

describe('parseImport', () => {
  it('parses the anonymized CSV fixture, including quoted commas', () => {
    const { rows, errors } = parseImport('employer,title\n"Acme, Inc.","Analyst, Junior"\n', 'csv');
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({ employer: 'Acme, Inc.', title: 'Analyst, Junior' });
    expect(parseImport(csv, 'csv').rows).toHaveLength(8);
  });
  it('parses JSON arrays and reports a non-array as an error', () => {
    expect(parseImport('[{"employer":"A","title":"B"}]', 'json').rows).toHaveLength(1);
    expect(parseImport('{"x":1}', 'json').errors[0].message).toMatch(/array/i);
    expect(parseImport('not json', 'json').errors).toHaveLength(1);
  });
});

describe('previewImport on the fixture', () => {
  const { rows } = parseImport(csv, 'csv');
  const preview = previewImport(rows, [], []);

  it('labels the second receipt for the same requisition as a duplicate that does not raise the count', () => {
    expect(preview.rows[0].label).toBe('new');
    expect(preview.rows[1].label).toBe('duplicate_receipt');
    expect(preview.summary.confirmedMain).toBe(1);
  });
  it('keeps a different requisition at the same employer as a separate new record', () => {
    expect(preview.rows[2].label).toBe('new');
    expect(preview.rows[2].matchId).not.toBe(preview.rows[0].matchId);
  });
  it('flags the same employer and title without requisition IDs for review instead of merging', () => {
    expect(preview.rows[5].label).toBe('needs_review');
    expect(preview.rows[5].reason).toMatch(/requisition/i);
  });
  it('counts applied-without-evidence as pending confirmation and excludes side income from main counts', () => {
    expect(preview.summary.pendingConfirmation).toBeGreaterThanOrEqual(1);
    expect(preview.summary.sideIncomeConfirmed).toBe(1);
    expect(preview.summary.confirmedMain).toBe(1);
  });
  it('reports blocker and deadline rows without inventing data', () => {
    expect(preview.summary.blocked).toBe(1);
    // The fixture has one row needing review, which now blocks commit until resolved.
    expect(preview.summary.canCommit).toBe(false);
  });
});

describe('previewImport against existing records', () => {
  const existing: ApplicationRecord[] = [{
    id: 'e1', employer: 'Harbor County IT', title: 'Help Desk Analyst', requisitionId: 'REQ-1042', canonicalUrl: null,
    location: null, track: 'main', stage: 'applied', discoverySource: null, discoveryJobId: null,
  }];
  const events = [{ applicationId: 'e1', kind: 'portal_confirmation' as const, occurredAt: '2026-12-08T00:00:00Z', dedupeKey: 'conf-harbor-1042', deadlineAt: null, deadlineTz: null, completedAt: null, detail: null }];

  it('labels a re-import of an already recorded receipt as a duplicate and keeps the count at 1', () => {
    const rows = parseImport('employer,title,requisition_id,status,evidence_kind,evidence_date,evidence_id\nHarbor County IT,Help Desk Analyst,REQ-1042,applied,portal_confirmation,2026-12-08,conf-harbor-1042\n', 'csv').rows;
    const p = previewImport(rows, existing, events);
    expect(p.rows[0].label).toBe('duplicate_receipt');
    expect(p.summary.confirmedMain).toBe(1);
    expect(countApplications(existing, events).confirmed).toBe(1);
  });
});

describe('malformed rows', () => {
  it('reports each bad row, makes no row importable and sets canCommit to false', () => {
    const text = 'employer,title,track,evidence_kind,deadline,deadline_tz,canonical_url\n,No Employer,main,,,,\nOk Co,Role,weird,,,,\nOk Co,Role,main,bogus,,,\nOk Co,Role,main,,2026-12-10T17:00,,\nOk Co,Role,main,,2026-12-10T17:00,Not/AZone,\nOk Co,Role,main,,,,javascript:alert(1)\n';
    const p = previewImport(parseImport(text, 'csv').rows, [], []);
    expect(p.rows.map(r => r.label)).toEqual(Array(6).fill('invalid'));
    expect(p.rows.every(r => r.reason)).toBe(true);
    expect(p.summary.canCommit).toBe(false);
  });
});

describe('fixtures contain no real-looking personal data', () => {
  it('uses only example.com URLs and no email addresses or phone numbers', () => {
    expect(csv).not.toMatch(/@/);
    expect(csv).not.toMatch(/\d{3}[-. ]\d{3}[-. ]\d{4}/);
    for (const url of csv.match(/https?:\/\/[^,\s]+/g) ?? []) expect(url).toMatch(/^https:\/\/example\.com\//);
  });
});

import { MAX_IMPORT_CHARS, MAX_IMPORT_ROWS, parseImport as parseBounded, previewImport as previewBounded } from './application-import';
describe('import limits and commit gating', () => {
  it('rejects oversized and over-long imports without parsing them', () => {
    expect(parseBounded('x'.repeat(MAX_IMPORT_CHARS + 1), 'csv').errors[0].message).toMatch(/too large/);
    const rows = 'employer,title\n' + Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `E${i},T`).join('\n');
    expect(parseBounded(rows, 'csv').errors[0].message).toMatch(/more than/);
  });
  it('blocks commit while any row still needs review', () => {
    const existing = [{ id: 'a', employer: 'Acme', title: 'Analyst', requisitionId: null, canonicalUrl: null, location: null, track: 'main' as const, stage: 'saved', discoverySource: null, discoveryJobId: null }];
    const p = previewBounded([{ employer: 'Acme', title: 'Analyst' }], existing, []);
    expect(p.summary.needsReview).toBe(1);
    expect(p.summary.canCommit).toBe(false);
  });
  it('keeps saved résumé labels for review without treating them as selected documents', () => {
    const p = previewBounded([{ employer: 'Beta', title: 'Tech', resume_version: 'v1' }], [], []);
    expect(p.summary.reviewResume).toBe(1);
    expect(p.summary.ready).toBe(0);
    expect(p.rows[0].raw.resume_version).toBe("v1");
  });
});
