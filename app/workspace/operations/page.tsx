import { OperationsView } from './OperationsView';
import { SAMPLE_APPLICATIONS, SAMPLE_EVENTS } from '@/lib/operations-sample';

// Read-only. Shows fictional sample data until the receipt-aware records migration (held) is approved.
export default function OperationsPage() {
  return <OperationsView apps={SAMPLE_APPLICATIONS} events={SAMPLE_EVENTS} sample />;
}
