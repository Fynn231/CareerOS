import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
vi.mock('./actions', () => ({ recordEventAction: vi.fn() }));
vi.mock('react', async orig => {
  const real = await orig<typeof import('react')>();
  return { ...real, useActionState: () => [{ error: 'Bad deadline', values: { applicationId: 'a1', kind: 'assessment_invite', deadlineTz: 'America/Chicago', issue: 'kept' } }, vi.fn(), false] };
});
import { RecordEventForm } from './RecordEventForm';
it('keeps what the user typed after a failed save', () => {
  render(<RecordEventForm apps={[{ id: 'a1', employer: 'Real Employer', title: 'Analyst' }]} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Bad deadline');
  expect(screen.getByLabelText('Application')).toHaveValue('a1');
  expect(screen.getByLabelText('What happened')).toHaveValue('assessment_invite');
  expect(screen.getByLabelText(/Deadline timezone/)).toHaveValue('America/Chicago');
  expect(screen.getByLabelText('Issue')).toHaveValue('kept');
});
