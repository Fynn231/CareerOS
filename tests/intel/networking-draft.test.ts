import { describe, expect, it } from 'vitest';
import { checkNetworkingDraft } from '../../lib/intel/networking/check-networking-draft';
import type { NetworkingDraftInput } from '../../lib/intel/contract';
import { networkingDrafts as fx, NOW } from '../fixtures/intel';

const withHook = fx.withHook;
const make = (over: Partial<NetworkingDraftInput> = {}): NetworkingDraftInput => ({ ...withHook, ...over });
const codes = (i: NetworkingDraftInput) => checkNetworkingDraft(i).findings.map(f => f.code);
const status = (i: NetworkingDraftInput) => checkNetworkingDraft(i).status;

describe('checkNetworkingDraft', () => {
  it('marks a sourced, hook-using, personal draft ready for review, never approved', () => {
    const v = checkNetworkingDraft(withHook);
    expect(v.status).toBe('ready_for_review');
    expect(v.authorization).toBe('none');
    expect(v.findings.map(f => f.code)).toContain('review_only');
    expect(v.findings.some(f => f.severity === 'block')).toBe(false);
  });

  it('needs a hook when none is verified', () => {
    expect(status(fx.noHook)).toBe('needs_hook');
    expect(codes(fx.noHook)).toContain('no_hook');
  });

  it('needs a recorded source for the role, even when the draft is otherwise good', () => {
    expect(status(fx.nameSwap)).toBe('needs_source');
    expect(codes(fx.nameSwap)).toContain('role_unverified');
  });

  it('applies the recipient-name swap gate: changing only the name must not change a good verdict', () => {
    const other = make({ draft: withHook.draft.replace('Sam', 'Jordan') });
    expect(status(other)).toBe(status(withHook));
    expect(codes(other)).toEqual(codes(withHook));
  });

  it('fails the swap gate when the draft ignores the verified detail, however personal the name makes it look', () => {
    const generic = make({ draft: 'Hello Sam, I admire your company and your impressive career. Could we talk for 15 minutes about how you got started in the field?' });
    expect(status(generic)).toBe('needs_hook');
    expect(codes(generic)).toContain('hook_unused');
  });

  it('needs the first-person reason the detail resonates', () => {
    const flat = make({ draft: 'Hello Sam, you published a short write-up on tidy dashboards. Could we talk for 15 minutes about how you got started in the field?' });
    expect(status(flat)).toBe('needs_hook');
    expect(codes(flat)).toContain('no_personal_link');
  });

  it('does not count a hook the draft only matches through the greeting name', () => {
    const named = make({
      hooks: [{ id: 'h', text: 'Works on dashboards.', source: { ref: 'doc:1' }, verifiedBy: 'document' }],
      draft: 'Hello Dashboards Sam, I would value 15 minutes of your time to hear how you got started in the field, because it resonates with me.',
    });
    expect(status(named)).toBe('needs_hook');
  });

  it('blocks placeholders, invented prior contact, sensitive inferences and pressure, each with evidence', () => {
    const cases: [string, string][] = [
      ['placeholder', ' [Company name]'],
      ['invented_contact', ' As we discussed last week, thanks again.'],
      ['sensitive_inference', ' I was sorry to hear about your illness.'],
      ['pressure', ' This is urgent and I guarantee a quick chat.'],
    ];
    for (const [code, extra] of cases) {
      const v = checkNetworkingDraft(make({ draft: withHook.draft + extra }));
      expect(v.status, code).toBe('blocked');
      const b = v.findings.find(x => x.code === code)!;
      expect(b.severity).toBe('block');
      expect(b.evidence.length).toBeGreaterThan(0);
    }
  });

  it('keeps the stricter status when several problems stack', () => {
    const v = checkNetworkingDraft({ ...fx.noHook, roleSource: null, draft: fx.noHook.draft + ' [x]' });
    expect(v.status).toBe('blocked');
    expect(v.findings.map(f => f.code)).toEqual(expect.arrayContaining(['placeholder', 'role_unverified', 'no_hook']));
  });

  it('keeps length and em dash as notes that do not change the status', () => {
    const v = checkNetworkingDraft(make({ draft: withHook.draft + ' Thanks — truly.' }));
    expect(v.status).toBe('ready_for_review');
    expect(v.findings.find(f => f.code === 'em_dash')?.severity).toBe('note');
    expect(checkNetworkingDraft(make({ draft: 'Hello Sam, your write-up on tidy dashboards stuck with me.' })).findings.map(f => f.code)).toContain('length');
  });

  it('rejects malformed input as blocked without throwing', () => {
    const bad: unknown[] = [
      null, undefined, {}, make({ recipientId: '' }), make({ draft: '  ' }), make({ draft: 'x'.repeat(8_001) }), make({ now: 'today' }),
      make({ hooks: [{ id: 'h', text: 'ok', source: { ref: '' }, verifiedBy: 'document' }] }),
      make({ hooks: [{ id: 'h', text: 'ok text', source: { ref: 'doc:1' }, verifiedBy: 'guess' as never }] }),
      make({ hooks: [...withHook.hooks, ...withHook.hooks] }),
      make({ roleSource: { ref: '' } }), make({ hooks: 'none' as never }),
    ];
    for (const b of bad) {
      const v = checkNetworkingDraft(b as NetworkingDraftInput);
      expect(v.status).toBe('blocked');
      expect(v.findings[0].code).toBe('invalid_input');
      expect(v.authorization).toBe('none');
    }
  });

  it('is deterministic and does not mutate its input', () => {
    const input = structuredClone(withHook);
    const a = checkNetworkingDraft(input);
    expect(checkNetworkingDraft(input)).toEqual(a);
    expect(input).toEqual(withHook);
    expect(NOW).toBe(input.now);
  });

  it('gives every fix or block finding an evidence ref', () => {
    for (const d of Object.values(fx)) for (const f of checkNetworkingDraft(d).findings) if (f.severity !== 'note') expect(f.evidence.length).toBeGreaterThan(0);
  });
});
