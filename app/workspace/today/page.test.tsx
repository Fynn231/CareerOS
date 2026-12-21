import { render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import Page, { dynamic } from './page';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadTodayApplications } from '@/lib/today-queue-query';
import { loadOperationsRecords } from '@/lib/operations-query';
import { redirect } from 'next/navigation';
vi.mock('@/lib/supabase/config', () => ({ getSupabasePublicConfig: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: vi.fn() }));
vi.mock('@/lib/operations-query', () => ({ loadOperationsRecords: vi.fn() }));
vi.mock('@/lib/today-queue-query', () => ({ loadTodayApplications: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), redirect: vi.fn(() => { throw new Error('REDIRECT'); }) }));
vi.mock('./actions', () => ({ updateTodayIntentAction: vi.fn(), setEventDoneAction: vi.fn() }));
const client = { from: vi.fn() };
beforeEach(() => { vi.resetAllMocks(); vi.mocked(getSupabasePublicConfig).mockReturnValue({ url: 'https://example.invalid', anonKey: 'fixture' }); vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: client as never, error: null }); vi.mocked(loadTodayApplications).mockResolvedValue({ applications: [], available: true, complete: true }); vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: null, events: [], available: false, complete: false }); });
it('composes dynamic authenticated owner query and real queue', async () => { expect(dynamic).toBe('force-dynamic'); render(await Page()); expect(getVerifiedUser).toHaveBeenCalledWith({ readOnly: true }); expect(loadTodayApplications).toHaveBeenCalledWith(client, 'owner'); expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument(); expect(screen.getByText(/No saved jobs yet/)).toBeInTheDocument(); });
it('does not access provider when configuration is missing', async () => { vi.mocked(getSupabasePublicConfig).mockReturnValue(null); render(await Page()); expect(screen.getByRole('status')).toHaveTextContent('Supabase is not configured'); expect(getVerifiedUser).not.toHaveBeenCalled(); expect(loadTodayApplications).not.toHaveBeenCalled(); });
it('redirects unverified sessions before reading applications', async () => { vi.mocked(getVerifiedUser).mockResolvedValue({ user: null, client: null, error: new Error('unauthorized') }); await expect(Page()).rejects.toThrow('REDIRECT'); expect(redirect).toHaveBeenCalledWith('/login'); expect(loadTodayApplications).not.toHaveBeenCalled(); });
it('renders migration unavailable as disabled workflow rather than empty success', async () => { vi.mocked(loadTodayApplications).mockResolvedValue({ applications: null, available: false, complete: false, notice: 'Apply the database migration first.' }); render(await Page()); expect(screen.getByRole('status')).toHaveTextContent('migration'); expect(screen.queryByRole('button')).not.toBeInTheDocument(); expect(screen.queryByText(/No saved jobs yet/)).not.toBeInTheDocument(); });

it('shows deadlines and blockers from receipt records for the signed-in owner', async () => {
  vi.mocked(loadOperationsRecords).mockResolvedValue({ available: true, complete: true,
    apps: [{ id: 'a1', employer: 'Northwind Robotics', title: 'Junior QA Analyst', requisitionId: null, canonicalUrl: null, location: null, track: 'main', stage: 'screening', discoverySource: null, discoveryJobId: null },
      { id: 'a2', employer: 'Meridian Biologics', title: 'IT Systems Analyst', requisitionId: null, canonicalUrl: null, location: null, track: 'main', stage: 'saved', discoverySource: null, discoveryJobId: null }],
    events: [{ applicationId: 'a1', kind: 'assessment_invite', occurredAt: '2026-12-09T13:00:00Z', dedupeKey: null, deadlineAt: '2026-12-10T23:00:00Z', deadlineTz: 'America/Chicago', completedAt: null, detail: null },
      { applicationId: 'a2', kind: 'blocker_opened', occurredAt: '2026-12-09T14:00:00Z', dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: { issue: 'Email code needed', nextAction: 'Enter the code' } }] });
  render(await Page());
  expect(loadOperationsRecords).toHaveBeenCalledWith(client, 'owner');
  expect(screen.getByRole('heading', { name: 'Needs your attention' })).toBeInTheDocument();
  expect(screen.getByText('Assessment')).toBeInTheDocument();
  for (const name of ['Next action','Needs your attention']) {
    expect(within(screen.getByRole('region',{name})).getByText(/CST/)).toBeInTheDocument();
  }
  expect(screen.getByText(/Blocked: Email code needed. Next: Enter the code./)).toBeInTheDocument();
});
it('omits the attention panel when receipt records are unavailable', async () => { render(await Page()); expect(screen.queryByRole('heading', { name: 'Needs your attention' })).not.toBeInTheDocument(); });
it('shows a failed receipt load as an alert, not as nothing to do', async () => {
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: null, events: [], available: false, complete: false, error: 'x' });
  render(await Page());
  expect(screen.getByRole('heading', { name: 'Needs your attention' })).toBeInTheDocument();
  expect(screen.getByText(/Receipt records could not be loaded/)).toHaveAttribute('role', 'alert');
});
