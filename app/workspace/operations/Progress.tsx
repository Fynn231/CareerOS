import type { progressFor } from '@/lib/submission-progress';
import s from './operations.module.css';

export function Progress({value}:{value:ReturnType<typeof progressFor>}) {
  return <section className={s.progress} aria-label="Career progress">
    <div><h2>Career progress</h2>
      {value ? <>
        <strong>Level {value.level} · {value.total} XP</strong>
        <progress aria-label="Progress within level" value={value.within} max={100}/>
        <p>{100-value.within} XP to the next level</p>
      </> : <p>Progress unavailable. Reload before checking your total.</p>}
    </div>
    <p>Each distinct main-track submission earns 20 XP when you explicitly report it or record a receipt or portal confirmation.
    Imports earn no points. Rejections never take points away. Only evidence changes the confirmed count.</p>
  </section>;
}
