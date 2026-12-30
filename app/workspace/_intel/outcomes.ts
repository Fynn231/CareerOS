import type { ApplicationRecord, RecordEvent } from '@/lib/application-records';
import { MINIMUM_COHORT, outcomes, type Grouping } from '@/lib/outcomes';

export type { Grouping };
export const minimumConfirmations = MINIMUM_COHORT;

// Keep the engine's grouping and rate policy intact. A label or an unknown
// receipt cannot establish which file contributed to a version-specific rate.
export function outcomeCards(apps: ApplicationRecord[], events: RecordEvent[], group: Grouping) {
  return outcomes(apps, events, group).map(row => {
    const attributable = group === 'family' || (row.id.startsWith('file:') && row.id.length > 5);
    const remaining = Math.max(0, minimumConfirmations - row.confirmed);
    const rate = attributable && remaining === 0 ? row.rate : null;
    const note = !attributable
      ? row.id === 'conflict' ? 'Receipts disagree about the résumé. Check the timeline.'
        : 'The receipts do not identify a specific résumé file.'
      : remaining > 0 ? `The rate appears after ${remaining} more confirmation${remaining===1?'':'s'} in this group.`
      : rate === null ? 'The rate is unavailable for this group.' : null;
    return { ...row, remaining, rate, note };
  });
}
