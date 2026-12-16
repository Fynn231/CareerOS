# Résumé and cover-letter quality standards

Generic standards for any résumé or letter CareerOS helps prepare. They contain no personal facts; a person's facts come
only from their own owner-confirmed record. **Claim verification (`lib/cover-letter-check.ts`) is a gate, not a measure of
quality.** A letter can pass every claim check and still be generic, so quality needs its own checks (section 4).

Source note: these come from the owner's working standards. The résumé research (Resumes.fyi benchmarks and the CareerOS
résumé-intelligence requirements built on it) is in `docs/resume-research.md`; read it for résumés. Its figures are
descriptive benchmarks, never requirements, and its design conclusions are not statistical findings.

## 1. Résumés

- **Factual accuracy is a gate, not points to trade away.** Every line is true, traceable to an owner-confirmed fact or a
  document, and never rounded up. A planned certification or course is not earned. A consulting or project arrangement is
  not employment with the client. A formatting or process metric is not the whole of an analysis.
- **Role-specific selection.** Choose the version that fits the exact posting; never replace a specialist version with a
  newer generic one. Record the choice, the reason, the runner-up and the gaps (already built: `lib/resume-selection.ts`).
- **Evidence density.** Prefer concrete, checkable accomplishments (what was done, with what, and the verified result) over
  duties and adjectives. Quantify only what the owner has confirmed. No invented numbers.
- **Layout.** One page, 10 pt or larger, clean consistent layout, right-aligned dates in one format, useful whitespace, no
  unnecessary summary block.
- **Education choice** follows the posting and what the owner has approved; never conceal something a required field asks for.
- **Parsing.** After upload, check the parsed fields against the source; a file that looks right can parse wrong.

## 2. Cover letters and screening answers

- Write to **one real person or team**, not résumé bullets in paragraphs. Do not regurgitate the résumé.
- Structure: a **company-specific reason** (specific to this employer and role) + **one relevant true story** + the value the
  person wants to provide. No generic flattery, no invented scene, no inflated technical depth.
- **Swap test:** replace the company name and role. If the letter still reads fine, it is too generic; rewrite.
- Authentic voice: natural warmth, curiosity and ambition, not boilerplate. A short natural joke only where the employer's
  tone allows it. Formal, security and regulatory employers need more restraint.
- No em dashes, no invented numbers, no unsupported claims. Document letters use Times New Roman 12 pt.
- Read it aloud: it should sound like the person.

## 3. Evidence and provenance

- Each fact is owner-confirmed, from a document, or inferred. Only owner-confirmed facts back a claim or fill a field.
- A story must be a real event the owner has confirmed; the system never invents or embellishes one.
- Unknown stays unknown. A missing fact becomes a question to the owner.

## 4. Quality rubric (supplements claim checking)

A reported 100-point letter rubric, used as a starting point and open to the owner's revision:

| Dimension | Points |
| --- | --- |
| Role fit | 20 |
| Evidence | 20 |
| Mission or company specificity | 15 |
| Authentic voice | 15 |
| Narrative and human impact | 15 |
| Mechanics | 10 |
| Judgment | 5 |

Implementation guidance:

- Deterministic checks (swap test, placeholder text, em dashes, length, résumé-sentence overlap, unsupported claims,
  wrong employer) are code and fully unit tested.
- Subjective dimensions (voice, narrative, judgment) are advisory: a reviewer or a model may score them, always labelled
  "advisory", never a pass/fail gate and never able to override a failed claim check.
- Keep a small fixture set of fictional good and bad letters with expected findings, as regression tests.
- Any generated draft is a draft for the owner to edit. It is never sent by the system.

## 5. Résumé rubric

Résumés are scored with the separate weighted rubric in `docs/resume-research.md` (section 3, item 7), after the factual-accuracy
gate. The letter rubric above does not apply to résumés, and the résumé research does not establish anything about letters.

## 6. Where this plugs in

Résumé intelligence, cover-letter drafting and application preparation all go through the provider-neutral generation
interface described in `docs/astra-handoff.md` (task on AI generation), then through the claim checker and the checks above.
