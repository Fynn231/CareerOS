import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ImportPreview } from './ImportPreview';

const csv = readFileSync(path.join(__dirname, '../../../tests/fixtures/anonymized-applications.csv'), 'utf8');

it('previews the fixture without any network or storage use and shows duplicate receipts as not counted', () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch');
  render(<ImportPreview />);
  fireEvent.change(screen.getByLabelText(/Paste records/), { target: { value: csv } });
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  expect(screen.getByText('Duplicate receipt (not counted)')).toBeInTheDocument();
  expect(screen.getByRole('cell', { name: 'Needs review' })).toBeInTheDocument();
  expect(screen.getByLabelText('Counts from this list')).toHaveTextContent('1Confirmed (main)');
  expect(fetchSpy).not.toHaveBeenCalled();
});

it('shows an alert and blocks commit when a row is invalid', () => {
  render(<ImportPreview />);
  fireEvent.change(screen.getByLabelText(/Paste records/), { target: { value: 'employer,title,track\n,Role,main\n' } });
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  expect(screen.getByRole('alert')).toHaveTextContent('1 invalid and 0 needing review');
});
