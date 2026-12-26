import Link from 'next/link';
import type {Comparison} from '@/lib/fixture-reconciliation';
import s from './comparison.module.css';

export function FixtureComparison({items}:{items:Comparison[]|null}) {
  return <details className={s.panel}>
    <summary>Compare fictional inbox and calendar</summary>
    <p>Local practice only. No account is connected. A match never changes your tracker or confirmation count.</p>
    {items===null ? <p role="alert">Comparison paused. The records are incomplete or inconsistent. Check the source before proceeding.</p> :
      <ul>{items.map(item=><li key={item.evidence}>
        <strong>{item.employer} · {item.requisition}</strong>
        <p>{item.stage==='interview_invite'?'Interview':'Receipt'} · {item.date.replace('T',' ')} · {item.zone}</p>
        <p>{item.from==='Both'?'Inbox and calendar':item.from} · {item.evidence}</p>
        <p>{item.status}</p>
        {item.applicationId && <Link href={'/workspace/operations/'+item.applicationId}>Check {item.requisition} timeline</Link>}
      </li>)}</ul>}
  </details>;
}
