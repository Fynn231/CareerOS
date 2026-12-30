/**
 * Three-gate release rule (pure). Decides whether a review record is QUALITY-CLEARED. It never authorizes anything:
 * the result always carries `authorization: 'none'`. Rules are in docs/intel-contract.md section 4 and 9.
 *
 * Malformed records are rejected whole (reported in `invalid`), never repaired or merged.
 */
import {
  GATE_IDS, ISO_INSTANT, RELEASE_THRESHOLD, SHA256_HEX, VERDICTS,
  type GateId, type GateVerdict, type IntelFinding, type ReleaseDecision, type ReviewRecord,
} from '../contract';

const SEVERITIES = ['block', 'fix', 'note'] as const;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const isScore = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10;
// Date.parse rolls over impossible dates such as Feb 31, so require the instant to round-trip exactly.
const isInstant = (v: unknown): v is string => {
  if (typeof v !== 'string' || !ISO_INSTANT.test(v)) return false;
  const t = Date.parse(v);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 19) === v.slice(0, 19);
};
const isDigest = (v: unknown): v is string => typeof v === 'string' && SHA256_HEX.test(v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

const invalidFinding = (code: string, message: string): IntelFinding => ({
  code, severity: 'block', message, evidence: [{ ref: 'record' }],
});

function validateFindings(list: unknown, where: string, out: IntelFinding[]): void {
  if (!Array.isArray(list)) { out.push(invalidFinding('invalid_findings', `${where}: findings must be a list.`)); return; }
  list.forEach((f, i) => {
    if (!isObject(f) || !isText(f.code, 80) || !isText(f.message, 2000)
      || !(SEVERITIES as readonly unknown[]).includes(f.severity) || !Array.isArray(f.evidence)
      || !f.evidence.every(e => isObject(e) && isText(e.ref, 200))) {
      out.push(invalidFinding('invalid_finding', `${where}: finding ${i + 1} is malformed.`));
    } else if (f.severity === 'block' && f.evidence.length === 0) {
      out.push(invalidFinding('block_without_evidence', `${where}: a blocking finding needs evidence.`));
    }
  });
}

/** Returns every problem found with the record's shape. An empty list means the record is well formed. */
export function validateReviewRecord(record: unknown): IntelFinding[] {
  const out: IntelFinding[] = [];
  if (!isObject(record)) return [invalidFinding('invalid_record', 'The review record is not an object.')];
  if (!isText(record.workId, 200)) out.push(invalidFinding('invalid_work_id', 'workId must be non-empty text.'));
  if (!isDigest(record.packageSha256)) out.push(invalidFinding('invalid_digest', 'The record digest must be lowercase hex SHA-256.'));
  if (!isCount(record.unsupportedClaims)) out.push(invalidFinding('invalid_count', 'unsupportedClaims must be a non-negative integer.'));
  if (!isCount(record.missingFields)) out.push(invalidFinding('invalid_count', 'missingFields must be a non-negative integer.'));
  if (!Array.isArray(record.verdicts)) { out.push(invalidFinding('invalid_verdicts', 'verdicts must be a list.')); return out; }

  const seen = new Set<unknown>();
  record.verdicts.forEach((v: unknown, i: number) => {
    const where = `verdict ${i + 1}`;
    if (!isObject(v)) { out.push(invalidFinding('invalid_verdict', `${where} is not an object.`)); return; }
    if (!(GATE_IDS as readonly unknown[]).includes(v.gate)) out.push(invalidFinding('unexpected_gate', `${where}: gate must be 1, 2 or 3.`));
    else if (seen.has(v.gate)) out.push(invalidFinding('duplicate_gate', `${where}: gate ${String(v.gate)} appears more than once.`));
    else seen.add(v.gate);
    if (!isText(v.reviewerLabel, 80)) out.push(invalidFinding('invalid_reviewer', `${where}: reviewerLabel must be short non-empty text.`));
    if (!isDigest(v.packageSha256)) out.push(invalidFinding('invalid_digest', `${where}: digest must be lowercase hex SHA-256.`));
    if (!isInstant(v.decidedAt)) out.push(invalidFinding('invalid_instant', `${where}: decidedAt must be an ISO 8601 UTC instant.`));
    if (!(VERDICTS as readonly unknown[]).includes(v.verdict)) out.push(invalidFinding('invalid_verdict_value', `${where}: verdict must be PASS, FIX or PENDING.`));
    for (const key of ['factual', 'completion', 'writing'] as const) {
      if (v[key] !== null && !isScore(v[key])) out.push(invalidFinding('invalid_score', `${where}: ${key} must be null or a finite number from 0 to 10.`));
    }
    if ((v.gate === 1 || v.gate === 2) && v.writing !== null) out.push(invalidFinding('invalid_score', `${where}: only gate 3 may carry a writing score.`));
    validateFindings(v.findings, where, out);
  });
  return out;
}

const blocker = (code: string, message: string, ref: string): IntelFinding => ({ code, severity: 'block', message, evidence: [{ ref }] });

function gateBlockers(v: GateVerdict): IntelFinding[] {
  const out: IntelFinding[] = [];
  const ref = `gate:${v.gate}`;
  if (v.verdict === 'FIX') out.push(blocker('gate_fix', `Gate ${v.gate} asked for changes.`, ref));
  if (v.verdict === 'PASS') {
    const need: [string, number | null][] = [['factual', v.factual], ['completion', v.completion]];
    if (v.gate === 3) need.push(['writing', v.writing]);
    for (const [name, score] of need) {
      if (score === null) out.push(blocker('score_missing', `Gate ${v.gate} passed without a ${name} score.`, ref));
      else if (score < RELEASE_THRESHOLD) out.push(blocker('score_below_threshold', `Gate ${v.gate} ${name} score ${score} is below ${RELEASE_THRESHOLD}.`, ref));
    }
  }
  for (const f of v.findings) if (f.severity === 'block') out.push(f);
  return out;
}

export function evaluateRelease(record: ReviewRecord): ReleaseDecision {
  const invalid = validateReviewRecord(record);
  if (invalid.length > 0) {
    return { qualityCleared: false, pending: [...GATE_IDS], stale: [], blockers: [], invalid, authorization: 'none' };
  }

  const pending: GateId[] = [];
  const stale: GateId[] = [];
  const blockers: IntelFinding[] = [];
  for (const gate of GATE_IDS) {
    const v = record.verdicts.find(x => x.gate === gate);
    if (!v) { pending.push(gate); continue; }
    if (v.packageSha256 !== record.packageSha256) { stale.push(gate); pending.push(gate); continue; }
    if (v.verdict === 'PENDING') { pending.push(gate); continue; }
    blockers.push(...gateBlockers(v));
  }
  if (record.unsupportedClaims > 0) blockers.push(blocker('unsupported_claims', `${record.unsupportedClaims} unsupported claim(s) remain.`, 'record'));
  if (record.missingFields > 0) blockers.push(blocker('missing_fields', `${record.missingFields} required field(s) are missing.`, 'record'));

  return {
    qualityCleared: pending.length === 0 && blockers.length === 0,
    pending, stale, blockers, invalid: [], authorization: 'none',
  };
}
