# Résumé research and CareerOS implementation principles

Referenced from `docs/writing-standards.md`. Public findings first, then CareerOS design conclusions. The two are kept
separate on purpose: only the first section is an observation; everything after it is a product decision.

## 1. Sources

- https://resumes.fyi/explore
- https://resumes.fyi/resume-examples/new-grad

Originally reviewed on 2026-12-09 by the project owner. Rechecked against the new-graduate page on 2026-12-16; the figures
below match what that page states. The explore page lists filters only and gives no dataset figures.

## 2. Empirical observations

The new-graduate page reports **545 user-submitted new-graduate résumés** that the page says passed an employer's résumé
screen (it states 537 were read in full by its parser).

| Observation | Value as reported | Base on the page |
| --- | --- | --- |
| One page | 89% | 537 read in full |
| Include projects | 82% | no base given |
| Education before experience | 79% | 455 whose sections could be read |
| Internship or co-op experience | 73% | 537 read in full |
| Typical number of bullets | 17 | "typical résumé" |
| Typical number of listed skills | 26 | "typical résumé" |
| Bullets that carry a number | 47% | "typical résumé" |
| Disclose GPA | 26%, average 3.71 (4.0 scale) | 144 listing one |

**These are descriptive benchmarks, not requirements.** Limits to keep in mind:

- The collection is **self-selected** (uploaded by the people who wrote the résumés) and technology-heavy.
- Only some owners supplied proof (a "verified" badge); not every screening outcome is independently verified.
- The page does not say how "typical" is calculated (mean or median) or how the sample was chosen.
- Passing a résumé screen is **not** receiving an offer, and says nothing about causes.

Two example résumés are instructive for **structure only**: a UC San Diego example (engineering accomplishments that show
implementation choices, measurable performance gains and product outcomes) and a Seattle University example (internships,
deployed projects, research, technical methods and testing together establishing engineering credibility). Those
characterizations are the owner's reading, not figures from the page. Use the structural principles, never the wording,
personal details or accomplishments, and never copy a third party's résumé into this repository.

## 3. CareerOS résumé intelligence requirements

These are **product-design conclusions**, not statistical findings attributed to Resumes.fyi.

1. **Evidence density.** Maximize unique, relevant, defensible evidence per unit of page space. Do not confuse brevity with
   quality, or density with crowding. Do not remove a substantive accomplishment just to shorten the page; do identify
   repeated claims that use space without adding new evidence.
2. **Accomplishment architecture.** Prefer bullets that establish the problem or responsibility, the candidate's own
   contribution, the method or implementation, and a verified result, deliverable or outcome. Not every accomplishment
   needs a number. Never invent a metric to meet a format or score.
3. **Canonical candidate facts.** One authoritative record of employment dates, titles, education, credentials, skills,
   project milestones and approved metrics. Every generated variant inherits it; a revision cannot silently change a fact.
   Record provenance and verification status. Keep historical milestones as history, not as current results.
4. **Role-specific evidence selection.** Analyze the posting's actual responsibilities and qualifications first. Rank
   accomplishments by relevance, strength of evidence, specificity and differentiation; recent is not automatically
   relevant. Keep strong specialist variants: a newer generic résumé never supersedes an approved specialist one on its own.
5. **Project maturity and ownership.** Keep distinct: proposed, implemented, locally tested, deployed, and verified in
   production. Size, test count or code volume is implementation evidence, not business impact. Prefer verified
   effectiveness, adoption, reliability, time saved and operational results. Distinguish individual from team work, and
   AI-assisted development from unsupported claims of independent implementation.
6. **Document quality.** One page is the early-career default, not a universal rule. Keep readable type, sensible margins,
   consistent formatting and clean text extraction. Verify the **rendered PDF**: clipping, broken links, unintended
   pagination, wrong dates, and any mismatch between the displayed document and its parsed text.
7. **Quality evaluation.** Factual accuracy is a **mandatory gate**. After it passes, score with this internal rubric:

   | Dimension | Weight |
   | --- | --- |
   | Role relevance | 20% |
   | Accomplishments and impact | 20% |
   | Technical specificity | 15% |
   | Information density | 15% |
   | Meaningful quantification | 10% |
   | Formatting and parsing quality | 10% |
   | Professional narrative | 5% |
   | Factual integrity and provenance completeness | 5% |

   The weights are CareerOS design choices, **not** validated hiring probabilities or ATS scores, and the UI must not
   present them as such. Every score comes with an explanation, identified weaknesses and actionable improvements. A
   fabricated claim or a material factual inconsistency **fails review regardless of the score**.
8. **Revision and promotion controls.** Compare every generated revision with its closest approved counterpart and list
   additions, removals, factual changes and changes in role positioning. Never auto-replace an approved résumé because a
   newer one exists. Approved versions are immutable; promotion is explicit; rollback exists; document identity is verified
   before application preparation (the file attached is the approved file).
9. **Regression tests.** Using fictional candidate profiles only, tests must catch: employment-date regressions;
   unverified certifications; unsupported skills; invented numbers; team outcomes presented as individual; aspirations
   presented as completed functionality; duplicate or redundant bullets; wrong résumé selection; unnecessary removal of
   strong evidence; formatting overflow; and uploading a different document from the approved version.
10. **Scope.** This research informs résumé preparation and evaluation. It establishes no causal link between any formatting
    choice and hiring success, and says nothing about cover-letter effectiveness. Cover letters keep their own, separate
    authenticity and company-specificity standards (`docs/writing-standards.md`). No real candidate information and no
    third-party résumé content in fixtures.
