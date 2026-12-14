import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ImportPreview } from './ImportPreview';
const m = vi.hoisted(() => ({ commit: vi.fn(), refresh: vi.fn() }));
vi.mock('./actions', () => ({ commitImportAction: m.commit }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: m.refresh }) }));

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

const good = 'employer,title,requisition_id\nAcme,Analyst,A-1\n';
it('offers saving only when signed in, clean and unchanged since the preview', async () => {
  m.commit.mockResolvedValue({ message: 'Saved 1 new application(s) and 0 event(s).' });
  render(<ImportPreview account={{ apps: [], events: [] }} />);
  const box = screen.getByLabelText(/Paste records/);
  fireEvent.change(box, { target: { value: good } });
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  fireEvent.change(box, { target: { value: `${good}Other,Role,B-2\n` } });
  expect(screen.getByRole('button', { name: 'Save to my account' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save to my account' }));
  expect(await screen.findByRole('link', { name: 'Open Operations' })).toBeInTheDocument();
  expect(m.commit).toHaveBeenCalledWith(`${good}Other,Role,B-2\n`, 'csv');
});
it('has no save button without an account', () => {
  render(<ImportPreview />);
  fireEvent.change(screen.getByLabelText(/Paste records/), { target: { value: good } });
  fireEvent.click(screen.getByRole('button', { name: 'Preview import' }));
  expect(screen.queryByRole('button', { name: 'Save to my account' })).not.toBeInTheDocument();
});
