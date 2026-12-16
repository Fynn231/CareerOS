import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import Page from './page';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadOperationsRecords } from '@/lib/operations-query';
vi.mock('@/lib/supabase/config', () => ({ getSupabasePublicConfig: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: vi.fn() }));
vi.mock('@/lib/operations-query', () => ({ loadOperationsRecords: vi.fn() }));
vi.mock('../actions', () => ({ recordEventAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => { throw new Error('NOT_FOUND'); }), redirect: vi.fn(() => { throw new Error('REDIRECT'); }),
}));
const id = '11111111-1111-4111-8111-111111111111';
const app = { id, employer: 'Real Employer', title: 'Analyst', requisitionId: 'R-1', canonicalUrl: null, location: null, track: 'main' as const, stage: 'applied', discoverySource: null, discoveryJobId: null };
const page = (value = id) => Page({ params: Promise.resolve({ id: value }) });
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSupabasePublicConfig).mockReturnValue({ url: 'https://example.invalid', anonKey: 'fixture' });
  vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: {} as never, error: null });
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: [app], events: [], available: true, complete: true });
});
it('shows the owner\'s application with its status, history and a form preselected to it', async () => {
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: [app], available: true, complete: true,
    events: [{ applicationId: id, kind: 'blocker_opened', occurredAt: '2026-12-02T12:00:00Z', dedupeKey: null, deadlineAt: null, deadlineTz: null, completedAt: null, detail: { issue: 'Email code needed', nextAction: 'Enter the code' } }] });
  render(await page());
  expect(screen.getByRole('heading', { level: 1, name: 'Real Employer' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Status: Blocked' })).toBeInTheDocument();
  expect(screen.getByText('Blocked: Email code needed. Next: Enter the code.')).toBeInTheDocument();
  expect(screen.getByLabelText('What happened')).toHaveValue('blocker_resolved');
  expect(screen.getByLabelText('Application')).toHaveValue(id);
});
it('answers not found for a bad id, a missing config, or an application that is not the owner\'s', async () => {
  await expect(page('nope')).rejects.toThrow('NOT_FOUND');
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: [], events: [], available: true, complete: true });
  await expect(page()).rejects.toThrow('NOT_FOUND');
  vi.mocked(getSupabasePublicConfig).mockReturnValue(null);
  await expect(page()).rejects.toThrow('NOT_FOUND');
});
it('never says not found when the list may be incomplete', async () => {
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: [], events: [], available: true, complete: false });
  render(await page());
  expect(screen.getByRole('alert')).toHaveTextContent('may be incomplete');
});
it('redirects signed-out visitors', async () => {
  vi.mocked(getVerifiedUser).mockResolvedValue({ user: null, client: null, error: new Error('x') });
  await expect(page()).rejects.toThrow('REDIRECT');
  expect(loadOperationsRecords).not.toHaveBeenCalled();
});
