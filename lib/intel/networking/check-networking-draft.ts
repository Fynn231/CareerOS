/**
 * Networking draft gate (pure, offline). Decides whether an outreach draft is READY FOR HUMAN REVIEW. It never sends, never
 * approves and never guesses a contact: the result always carries `authorization: 'none'`.
 *
 * Hard rules, in precedence order blocked > needs_source > needs_hook > ready_for_review:
 *  - The recipient's role must come from a recorded source (`roleSource`). Unverified role or contact stays `needs_source`.
 *  - **Recipient-name swap gate.** A draft needs at least one verified, specific, personal-professional detail (a hook) that it
 *    actually uses, and a first-person reason it resonates. If swapping the recipient's name would leave the message unchanged
 *    in substance, it is `needs_hook`. A corporate article plus a title is not a hook; the owner or a document must verify it.
 *  - Blocked: unfilled placeholders, invented prior contact, inferences about sensitive personal matters, and pressure or
 *    guarantees.
 * `ready_for_review` means the draft may go to the owner and the independent gates. It is not an approval.
 */
import { ISO_INSTANT, type Evidence, type IntelFinding, type NetworkingDraftInput, type NetworkingStatus, type NetworkingVerdict, type VerifiedHook } from '../contract';

const MAX_DRAFT = 8_000;
const STOP = new Set('about after again also because been before being could does from have into just like more most much only other over said same some such than that their them then there these they this those very what when where which while with would your you and for are but not the was were will our out too its has had how why who'.split(' '));
const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const distinctive = (s: string): string[] => [...new Set(words(s).filter(w => w.length >= 4 && !STOP.has(w)))];
const clip = (s: string): string => (s.length > 120 ? s.slice(0, 117) + '...' : s);

const PLACEHOLDER = /\[[^\]]*\]|\b(?:TODO|TBD|INSERT HERE)\b|\{\{[^}]*\}\}|\bXXX\b|lorem ipsum/i;
const FALSE_RELATIONSHIP = /\b(?:as we (?:discussed|talked|spoke)|great (?:speaking|meeting|talking) with you|our (?:last|previous|recent) (?:call|conversation|meeting|chat)|when we (?:met|spoke)|following up on our)\b/i;
const SENSITIVE = /\byour (?:divorce|illness|diagnosis|health|religion|age|pregnan\w+|disability|family (?:problems|troubles)|politics|sexuality)\b/i;
const PRESSURE = /\b(?:guarantee[sd]?|act now|urgent(?:ly)?|last chance|don'?t miss|limited time)\b/i;
const PERSONAL_LINK = /\b(?:stuck with me|resonat\w*|caught my|inspired me|reminded me|mirrors my|relate[sd]? to|speaks to me|because i\b|as someone who|i (?:also|too)\b)/i;
const GREETING = /^\s*(?:hello|hi|dear|hey)\s+([^,\n]+)[,\n]/i;

const f = (code: string, severity: IntelFinding['severity'], message: string, evidence: Evidence[]): IntelFinding => ({ code, severity, message, evidence });
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const validRef = (e: unknown): e is Evidence => typeof e === 'object' && e !== null && isText((e as Evidence).ref, 200);

function validHook(h: unknown): h is VerifiedHook {
  if (typeof h !== 'object' || h === null) return false;
  const x = h as VerifiedHook;
  return isText(x.id, 80) && isText(x.text, 500) && validRef(x.source) && (x.verifiedBy === 'owner' || x.verifiedBy === 'document');
}

export function checkNetworkingDraft(input: NetworkingDraftInput): NetworkingVerdict {
  const i = input as Partial<NetworkingDraftInput> | null | undefined;
  const blocked = (message: string): NetworkingVerdict => ({ status: 'blocked', findings: [f('invalid_input', 'block', message, [{ ref: 'input' }])], authorization: 'none' });
  if (!i || !isText(i.recipientId, 200)) return blocked('The recipient id is missing.');
  if (!isText(i.draft, MAX_DRAFT)) return blocked('The draft is missing, empty or too long.');
  if (typeof i.now !== 'string' || !ISO_INSTANT.test(i.now) || !Number.isFinite(Date.parse(i.now))) return blocked('now must be an ISO 8601 UTC instant.');
  if (!Array.isArray(i.hooks) || !i.hooks.every(validHook)) return blocked('Every hook needs an id, text, a source ref and verifiedBy owner or document.');
  if (new Set(i.hooks.map(h => h.id)).size !== i.hooks.length) return blocked('Hook ids must be unique.');
  if (i.roleSource !== null && !validRef(i.roleSource)) return blocked('roleSource must be an evidence ref or null.');

  const { recipientId, draft, hooks, roleSource } = i as NetworkingDraftInput;
  const ref = `draft:${recipientId}`;
  const findings: IntelFinding[] = [];
  let status: NetworkingStatus = 'ready_for_review';
  const raise = (to: NetworkingStatus) => {
    const order: NetworkingStatus[] = ['ready_for_review', 'needs_hook', 'needs_source', 'blocked'];
    if (order.indexOf(to) > order.indexOf(status)) status = to;
  };

  // Hard blocks.
  const blockRules: [RegExp, string, string][] = [
    [PLACEHOLDER, 'placeholder', 'The draft contains an unfilled placeholder.'],
    [FALSE_RELATIONSHIP, 'invented_contact', 'The draft refers to a prior conversation. Only say this if a recorded contact exists.'],
    [SENSITIVE, 'sensitive_inference', 'The draft refers to a sensitive personal matter. Remove it; use only professional public work.'],
    [PRESSURE, 'pressure', 'The draft uses pressure or a guarantee. Keep the ask small and optional.'],
  ];
  for (const [re, code, message] of blockRules) {
    const m = draft.match(re);
    if (m) { findings.push(f(code, 'block', message, [{ ref, excerpt: clip(m[0]) }])); raise('blocked'); }
  }

  // Recorded source for the recipient's role.
  if (!roleSource) {
    findings.push(f('role_unverified', 'fix', 'The recipient\'s role and contact are not backed by a recorded source. Do not guess them.', [{ ref }]));
    raise('needs_source');
  }

  // Recipient-name swap gate.
  const greeting = draft.match(GREETING);
  const body = greeting ? draft.slice(greeting[0].length) : draft;
  const bodyWords = new Set(words(body));
  const used = hooks.filter(h => {
    const terms = distinctive(h.text);
    const hit = terms.filter(t => bodyWords.has(t)).length;
    return terms.length > 0 && hit >= Math.min(2, terms.length);
  });
  if (hooks.length === 0) {
    findings.push(f('no_hook', 'fix', 'No verified personal-professional detail is recorded for this recipient. Swapping the name would change nothing.', [{ ref }]));
    raise('needs_hook');
  } else if (used.length === 0) {
    findings.push(f('hook_unused', 'fix', 'The draft does not use any verified detail. Swapping the recipient\'s name would leave it unchanged.', [{ ref }, ...hooks.map(h => ({ ref: `hook:${h.id}` }))]));
    raise('needs_hook');
  } else if (!PERSONAL_LINK.test(body)) {
    findings.push(f('no_personal_link', 'fix', 'The draft uses a verified detail but does not say, in the first person, why it resonates.', [{ ref }, ...used.map(h => ({ ref: `hook:${h.id}` }))]));
    raise('needs_hook');
  }

  // Craft notes. They never change the status.
  const count = words(draft).length;
  if (count < 25 || count > 200) findings.push(f('length', 'note', 'Outreach works best between about 25 and 200 words.', [{ ref }]));
  if (draft.includes('—')) findings.push(f('em_dash', 'note', 'Replace em dashes with natural punctuation.', [{ ref }]));
  findings.push(f('review_only', 'note', 'Ready for review is not approval. The owner and the independent gates still decide, and nothing is sent from here.', []));

  return { status, findings, authorization: 'none' };
}
