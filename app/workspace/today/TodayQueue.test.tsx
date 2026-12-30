import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { TodayQueue } from './TodayQueue';
import { updateTodayIntentAction } from './actions';
const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('./actions', () => ({ updateTodayIntentAction: vi.fn(), setEventDoneAction: vi.fn() }));
const row = { id: '11111111-1111-4111-8111-111111111111', company: 'Fictional Co', role: 'Engineer', stage: 'saved', posting_url: 'https://example.invalid/job', planned_application_date: null };
const props = { applications: [row], available: true, complete: true, today: '2026-10-22' };
beforeEach(() => { vi.clearAllMocks(); vi.mocked(updateTodayIntentAction).mockResolvedValue({ message: 'Application plan saved.' }); });
it('schedules today, reschedules and explicitly clears using date-only intents', async () => {
    const user = userEvent.setup();
    render(<TodayQueue {...props}/>);
    await user.click(screen.getByRole('button', { name: 'Plan for today' }));
    await waitFor(() => expect(updateTodayIntentAction).toHaveBeenCalledTimes(1));
    let form = vi.mocked(updateTodayIntentAction).mock.calls[0][1];
    expect(Object.fromEntries(form)).toEqual({ id: row.id, intent: 'schedule', date: props.today });
    expect(await screen.findByRole('status')).toHaveTextContent('Application plan saved.');
    const date = screen.getByLabelText('Planned application date');
    await user.type(date, '2026-11-01');
    await user.click(screen.getByRole('button', { name: 'Save date' }));
    await waitFor(() => expect(updateTodayIntentAction).toHaveBeenCalledTimes(2));
    form = vi.mocked(updateTodayIntentAction).mock.calls[1][1];
    expect(form.get('date')).toBe('2026-11-01');
    await user.click(screen.getByRole('button', { name: 'Clear plan' }));
    await waitFor(() => expect(updateTodayIntentAction).toHaveBeenCalledTimes(3));
    expect(Object.fromEntries(vi.mocked(updateTodayIntentAction).mock.calls[2][1])).toEqual({ id: row.id, intent: 'clear' });
});
it('does not mutate anything when opening a safe posting and makes status changes explicit elsewhere', async () => {
    const user = userEvent.setup();
    render(<TodayQueue {...props}/>);
    const link = screen.getByRole('link', { name: 'Open saved posting' });
    expect(link).toHaveAttribute('href', row.posting_url);
    expect(screen.getByRole('link', {name:'Prepare'})).toHaveAttribute('href', `/workspace/prepare?application=${row.id}`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await user.click(link);
    expect(updateTodayIntentAction).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Update application status' })).toHaveAttribute('href', '/workspace');
    expect(screen.getByText(/does not submit an application/)).toBeInTheDocument();
});
it.each(['javascript:alert(1)', 'data:text/html,x', null])('does not fabricate a posting for %s', url => { render(<TodayQueue {...props} applications={[{ ...row, posting_url: url }]}/>); expect(screen.queryByRole('link', { name: 'Open saved posting' })).not.toBeInTheDocument(); expect(screen.getByText(/Posting unavailable/)).toBeInTheDocument(); });
it('retains date draft and error acknowledgement without refresh on failed save', async () => {
    vi.mocked(updateTodayIntentAction).mockResolvedValue({ error: 'Unable to update application plan.' });
    const user = userEvent.setup();
    render(<TodayQueue {...props}/>);
    const input = screen.getByLabelText('Planned application date');
    await user.type(input, '2026-11-03');
    await user.click(screen.getByRole('button', { name: 'Save date' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to update');
    expect(input).toHaveValue('2026-11-03');
    expect(refresh).not.toHaveBeenCalled();
});
it('announces pending, disables mutation and refreshes only after acknowledged success', async () => {
    let resolve!: (value: {
        message: string;
    }) => void;
    vi.mocked(updateTodayIntentAction).mockImplementation(() => new Promise(r => { resolve = r; }));
    const user = userEvent.setup();
    render(<TodayQueue {...props}/>);
    await user.click(screen.getByRole('button', { name: 'Plan for today' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Saving');
    expect(screen.getByRole('button', { name: 'Clear plan' })).toBeDisabled();
    expect(refresh).not.toHaveBeenCalled();
    resolve({ message: 'Saved plan.' });
    expect(await screen.findByText('Saved plan.')).toHaveAttribute('role', 'status');
    await waitFor(() => expect(refresh).toHaveBeenCalled());
});
it('separates today and overdue saved intent without marking applied jobs as saved', () => {
    render(<TodayQueue {...props} applications={[{ ...row, planned_application_date: props.today }, { ...row, id: '22222222-2222-4222-8222-222222222222', company: 'Overdue Co', planned_application_date: '2026-10-21' }, { ...row, id: '33333333-3333-4333-8333-333333333333', company: 'Already applied', stage: 'applied', planned_application_date: props.today }]}/>);
    expect(within(screen.getByRole('region', { name: 'Today' })).getByText('Fictional Co')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Past planned dates' })).getByText('Overdue Co')).toBeInTheDocument();
    expect(screen.queryByText('Already applied')).not.toBeInTheDocument();
    expect(screen.getByText(/Past plans are not proof/)).toBeInTheDocument();
});
it('syncs a changed persisted date after clearing a plan while preserving drafts on unchanged refreshes', async () => {
    const user = userEvent.setup();
    const futureRow = { ...row, planned_application_date: '2026-10-23' };
    const { rerender } = render(<TodayQueue {...props} applications={[futureRow]} />);
    const input = screen.getByLabelText('Planned application date');
    expect(input).toHaveValue('2026-10-23');
    await user.clear(input);
    await user.type(input, '2026-10-24');
    rerender(<TodayQueue {...props} applications={[{ ...futureRow }]} />);
    expect(input).toHaveValue('2026-10-24');
    await user.click(screen.getByRole('button', { name: 'Clear plan' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Application plan saved.');
    rerender(<TodayQueue {...props} applications={[{ ...row, planned_application_date: null }]} />);
    expect(await screen.findByText('Saved job · No planned date')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Planned application date')).toHaveValue(''));
});

it('shows truthful empty, incomplete and unavailable states without false inventory claims', () => {
    const { rerender } = render(<TodayQueue {...props} applications={[]}/>);
    expect(screen.getByText(/No saved jobs yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add an application' })).toHaveAttribute('href', '/workspace');
    rerender(<TodayQueue {...props} applications={[]} complete={false}/>);
    expect(screen.getByRole('alert')).toHaveTextContent(/may be incomplete/);
    expect(screen.queryByText(/No saved jobs yet/)).not.toBeInTheDocument();
    rerender(<TodayQueue {...props} available={false} notice='Migration unavailable'/>);
    expect(screen.getByRole('status')).toHaveTextContent('Migration unavailable');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<TodayQueue {...props} error='Load failed'/>);
    expect(screen.getByRole('alert')).toHaveTextContent('Load failed');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
it('offers no redundant plan button for a job already planned today, and labels the date control by state', () => {
    render(<TodayQueue {...props} applications={[{ ...row, planned_application_date: props.today }]}/>);
    expect(screen.queryByRole('button', { name: 'Plan for today' })).not.toBeInTheDocument();
    expect(screen.getByText('Change or clear date')).toBeInTheDocument();
});
it('shows no job counts when the list may be incomplete', () => {
    render(<TodayQueue {...props} complete={false}/>);
    expect(screen.queryByText(/planned today ·/)).not.toBeInTheDocument();
});

it('offers Mark done on receipt items and Reopen under Recently done', () => {
  const card = { kind: 'interview' as const, applicationId: 'a', employer: 'Acme', title: 'Analyst', deadlineLabel: null, eventId: 'e1' };
  render(<TodayQueue today="2026-12-14" applications={[]} available complete
    attention={{ queue: [card], blocked: [], done: [{ ...card, employer: 'Beta', eventId: 'e2' }], complete: true }} />);
  expect(screen.getByRole('button', { name: 'Mark done: Interview at Acme, Analyst' })).toBeInTheDocument();
  expect(screen.getByText('Recently done (1)')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Reopen: Interview at Beta, Analyst', hidden: true })).toBeInTheDocument();
});

it('leads with the ranked deadline, then another unblocked planned role, and suppresses advice on a partial read',()=>{
  const a={...row,planned_application_date:props.today};
  const b={...a,id:'22222222-2222-4222-8222-222222222222',company:'Cedar'};
  const blocked=[{applicationId:a.id,employer:a.company,title:a.role,issue:'Paused',group:'policy',tried:'',saved:'',nextAction:'Review'}];
  const invite={kind:'assessment' as const,applicationId:a.id,employer:a.company,title:a.role,deadlineLabel:'2 PM Pacific'};
  const view=(queue:typeof invite[],complete=true)=><TodayQueue {...props} applications={[a,b]} attention={{blocked,queue,complete}}/>;
  const {rerender}=render(view([invite]));
  const action=()=>within(screen.getByRole('region',{name:'Next action'}));
  expect(action().getByRole('link',{name:'Review assessment'})).toHaveAttribute('href','/workspace/operations/'+a.id);
  expect(action().getByText(/2 PM Pacific/)).toBeInTheDocument();
  rerender(view([]));
  expect(action().getByRole('link')).toHaveAttribute('href','/workspace/prepare?application='+b.id);
  rerender(view([],false));
  expect(screen.queryByRole('region',{name:'Next action'})).toBeNull();
});

it('filters only saved jobs, keeps a date draft mounted and restores the full group on a jump',async()=>{
  const user=userEvent.setup();
  const a={...row,company:'Cloud Crossing',role:'Data analyst'};
  const b={...row,id:'33333333-3333-4333-8333-333333333333',company:'Meadow',planned_application_date:props.today};
  render(<TodayQueue {...props} applications={[a,b]}/>);
  const filter=screen.getByRole('searchbox',{name:'Filter saved jobs'});
  const group=screen.getByRole('region',{name:'Other saved jobs'});
  await user.click(within(group).getByText('Set a date'));
  const date=within(group).getByLabelText('Planned application date');
  await user.type(date,'2026-11-05');
  await user.type(filter,'meadow');
  expect(group).not.toBeVisible();
  expect(screen.getByText(/1 of 2 saved jobs shown/)).toBeVisible();
  expect(screen.getByRole('region',{name:'Next action'})).toBeVisible();
  await user.clear(filter);
  await user.type(filter,'analyst CLOUD');
  expect(group).toBeVisible();
  expect(date).toHaveValue('2026-11-05');
  await user.type(filter,' missing');
  expect(screen.getByText(/No matching saved jobs/)).toBeVisible();
  await user.click(screen.getByRole('link',{name:'1 Other saved jobs'}));
  expect(filter).toHaveValue('');
  expect(date).toHaveValue('2026-11-05');
  expect(updateTodayIntentAction).not.toHaveBeenCalled();
});

it('withholds totals and filtering on partial reads while keeping loaded rows visible',async()=>{
  const user=userEvent.setup();
  const view=render(<TodayQueue {...props}/>);
  await user.type(screen.getByRole('searchbox'),'missing');
  view.rerender(<TodayQueue {...props} complete={false}/>);
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(screen.queryByRole('navigation',{name:'Jump to saved jobs'})).toBeNull();
  expect(screen.getByText('Fictional Co')).toBeVisible();
});
