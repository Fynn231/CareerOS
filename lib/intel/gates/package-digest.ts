/**
 * Canonical digest of a ReviewPackage (pure, server-side: uses node:crypto). A review verdict is only valid for the exact package it
 * covered, so every caller must hash the SAME way. This hashes the complete package: job target, attachments (by name and file
 * digest), answers and copy. Lists are sorted so reordering alone does not change the digest; any change to a value does.
 * Returns null for a package that is not well formed, so a bad package can never produce a digest that looks valid.
 */
import { createHash } from 'node:crypto';
import { SHA256_HEX, type ReviewPackage, type Sha256Hex } from '../contract';

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const orNull = (v: unknown): v is string | null => v === null || isText(v, 2048);
const byKey = <T,>(list: T[], key: (x: T) => string): T[] => [...list].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));

export function reviewPackageDigest(pkg: ReviewPackage): Sha256Hex | null {
  const p = pkg as Partial<ReviewPackage> | null | undefined;
  if (!p || !isText(p.applicationId, 200) || !p.applicationId || !p.jobTarget || typeof p.jobTarget !== 'object') return null;
  const t = p.jobTarget;
  if (!isText(t.employer, 300) || !isText(t.title, 300) || !orNull(t.requisitionId) || !orNull(t.canonicalUrl)) return null;
  if (!Array.isArray(p.attachments) || !p.attachments.every(a => a && isText(a.name, 300) && !!a.name && typeof a.sha256 === 'string' && SHA256_HEX.test(a.sha256))) return null;
  if (!Array.isArray(p.answers) || !p.answers.every(a => a && isText(a.key, 200) && !!a.key && isText(a.value, 20_000))) return null;
  if (new Set(p.answers.map(a => a.key)).size !== p.answers.length) return null;
  if (!Array.isArray(p.copy) || !p.copy.every(c => c && (c.kind === 'resume' || c.kind === 'letter' || c.kind === 'message') && isText(c.text, 50_000))) return null;

  const canonical = {
    v: 1,
    applicationId: p.applicationId,
    jobTarget: { employer: t.employer, title: t.title, requisitionId: t.requisitionId, canonicalUrl: t.canonicalUrl },
    attachments: byKey(p.attachments, a => a.name + '\u0000' + a.sha256).map(a => ({ name: a.name, sha256: a.sha256 })),
    answers: byKey(p.answers, a => a.key).map(a => ({ key: a.key, value: a.value })),
    copy: byKey(p.copy, c => c.kind + '\u0000' + c.text).map(c => ({ kind: c.kind, text: c.text })),
  };
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
