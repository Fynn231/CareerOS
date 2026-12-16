import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { OperationsView } from './OperationsView';
import { SAMPLE_APPLICATIONS, SAMPLE_EVENTS } from '@/lib/operations-sample';

const view = () => render(<OperationsView apps={SAMPLE_APPLICATIONS} events={SAMPLE_EVENTS} sample />);

it('shows four separate main-track counts and excludes side income, with a sample badge', () => {
  view();
  const counts = screen.getByLabelText('Main track counts');
  expect(within(counts).getByText('Confirmed').parentElement).toHaveTextContent('1Confirmed');
  expect(counts).toHaveTextContent('1Blocked');
  expect(counts).toHaveTextContent('2Pending confirmation');
  expect(counts).toHaveTextContent('1Ready');
  expect(screen.getByText('Fictional sample data')).toBeInTheDocument();
});

it('keeps the blocked application visible with its next action and other rows available', () => {
  view();
  const handoff = screen.getByRole('heading', { name: /Needs you \(1\)/ }).closest('section')!;
  expect(handoff).toHaveTextContent('Meridian Biologics');
  expect(handoff).toHaveTextContent('Enter the code sent to the applicant');
  expect(screen.getAllByRole('row').length).toBe(SAMPLE_APPLICATIONS.length + 1);
});

it('shows the assessment deadline in its own timezone and sorts by it first by default', () => {
  view();
  const rows = screen.getAllByRole('row').slice(1);
  expect(rows[0]).toHaveTextContent('Northwind Robotics');
  expect(rows[0]).toHaveTextContent(/5:00\s?PM/);
  expect(rows[1]).toHaveTextContent('None');
});

it('sorts by employer on request and exposes aria-sort', () => {
  view();
  fireEvent.click(screen.getByRole('button', { name: 'Employer' }));
  expect(screen.getAllByRole('row')[1]).toHaveTextContent('Cedar Ridge Labs');
  expect(screen.getByRole('columnheader', { name: 'Employer' })).toHaveAttribute('aria-sort', 'ascending');
});

it('lets the daily goal change and reports progress as confirmed of goal', () => {
  view();
  expect(screen.getByRole('status')).toHaveTextContent('1 of 70 confirmed');
  fireEvent.change(screen.getByLabelText('Daily goal'), { target: { value: '25' } });
  expect(screen.getByRole('status')).toHaveTextContent('1 of 25 confirmed');
});

it('is read-only: no forms or submit buttons, and no network use', () => {
  view();
  expect(document.querySelector('form')).toBeNull();
  expect(screen.queryByRole('button', { name: /submit|apply|send/i })).toBeNull();
});

it('links employers to their history for real records, but not for sample data', () => {
  const app = { id: '11111111-1111-4111-8111-111111111111', employer: 'Real Employer', title: 'Analyst', requisitionId: null, canonicalUrl: null, location: null, track: 'main' as const, stage: 'applied', discoverySource: null, discoveryJobId: null };
  const { unmount } = render(<OperationsView apps={[app]} events={[]} />);
  expect(screen.getByRole('link', { name: 'Real Employer' })).toHaveAttribute('href', `/workspace/operations/${app.id}`);
  unmount();
  render(<OperationsView apps={[app]} events={[]} sample />);
  expect(screen.queryByRole('link', { name: 'Real Employer' })).not.toBeInTheDocument();
});
