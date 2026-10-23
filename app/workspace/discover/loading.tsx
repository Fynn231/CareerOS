import s from './DiscoverWorkspace.module.css';
export default function DiscoverLoading() {
  return <main className={s.page}><div className={s.content}><h1>Discover real jobs</h1><p className={s.notice} role="status">Loading public job listings and checking private account access… No jobs have been saved.</p></div></main>;
}
