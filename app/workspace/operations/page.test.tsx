import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import Page, { dynamic } from './page';
import { getSupabasePublicConfig } from '@/lib/supabase/config';
import { getVerifiedUser } from '@/lib/supabase/server';
import { loadOperationsRecords } from '@/lib/operations-query';
import { redirect } from 'next/navigation';
vi.mock('@/lib/supabase/config', () => ({ getSupabasePublicConfig: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getVerifiedUser: vi.fn() }));
vi.mock('@/lib/operations-query', () => ({ loadOperationsRecords: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('REDIRECT'); }) }));
const client = { from: vi.fn() };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSupabasePublicConfig).mockReturnValue({ url: 'https://example.invalid', anonKey: 'fixture' });
  vi.mocked(getVerifiedUser).mockResolvedValue({ user: { id: 'owner' } as never, client: client as never, error: null });
});
const app = { id: 'a1', employer: 'Real Employer', title: 'Analyst', requisitionId: null, canonicalUrl: null, location: null, track: 'main' as const, stage: 'applied', discoverySource: null, discoveryJobId: null };
it('shows the signed-in owner records, not sample data', async () => {
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: [app], events: [], available: true, complete: true });
  render(await Page());
  expect(dynamic).toBe('force-dynamic');
  expect(loadOperationsRecords).toHaveBeenCalledWith(client, 'owner');
  expect(screen.getByText('Real Employer')).toBeInTheDocument();
  expect(screen.queryByText('Fictional sample data')).not.toBeInTheDocument();
});
it('warns when the load may be incomplete', async () => {
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: [app], events: [], available: true, complete: false });
  render(await Page());
  expect(screen.getByRole('alert')).toHaveTextContent('may be incomplete');
});
it('uses labelled sample data only when Supabase is not configured', async () => {
  vi.mocked(getSupabasePublicConfig).mockReturnValue(null);
  render(await Page());
  expect(screen.getByText('Fictional sample data')).toBeInTheDocument();
  expect(getVerifiedUser).not.toHaveBeenCalled();
});
it('redirects unverified sessions and shows unavailable as a notice, not an empty table', async () => {
  vi.mocked(getVerifiedUser).mockResolvedValueOnce({ user: null, client: null, error: new Error('x') });
  await expect(Page()).rejects.toThrow('REDIRECT');
  expect(redirect).toHaveBeenCalledWith('/login');
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: null, events: [], available: false, complete: false, notice: 'Apply the migration.' });
  render(await Page());
  expect(screen.getByRole('status')).toHaveTextContent('Apply the migration.');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
it('keeps the record-event form inside the main landmark and the wide table keyboard-scrollable', async () => {
  vi.mocked(loadOperationsRecords).mockResolvedValue({ apps: [app], events: [], available: true, complete: true });
  render(await Page());
  const main = screen.getByRole('main');
  expect(main).toContainElement(screen.getByRole('heading', { name: 'Record an event' }));
  const region = screen.getByRole('region', { name: /Applications table/ });
  expect(region).toHaveAttribute('tabindex', '0');
  expect(region).toContainElement(screen.getByRole('table'));
});
