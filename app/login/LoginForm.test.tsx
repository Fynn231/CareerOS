import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { LoginForm } from './LoginForm';
vi.mock('./actions', () => ({ signInAction: vi.fn(), signUpAction: vi.fn() }));

const createForm = () => within(screen.getByRole('form', { name: 'Create account' }));

it('lets a person reveal and hide what they typed', async () => {
  const user = userEvent.setup();
  render(<LoginForm />);
  const signIn = within(screen.getByRole('form', { name: 'Sign in' }));
  const password = signIn.getByLabelText('Password');
  expect(password).toHaveAttribute('type', 'password');
  await user.type(password, 'hunter22');
  await user.click(signIn.getByRole('button', { name: /Show/ }));
  expect(password).toHaveAttribute('type', 'text');
  expect(password).toHaveValue('hunter22');
  await user.click(signIn.getByRole('button', { name: /Hide/ }));
  expect(password).toHaveAttribute('type', 'password');
});

it('asks to confirm the password when creating an account and flags a mismatch as it is typed', async () => {
  const user = userEvent.setup();
  render(<LoginForm />);
  const form = createForm();
  await user.type(form.getByLabelText(/^Password/), 'correct-horse');
  const confirm = form.getByLabelText('Confirm password');
  await user.type(confirm, 'correct-hors');
  expect(screen.getByText('The two passwords do not match.')).toBeInTheDocument();
  expect(form.getByRole('button', { name: 'Sign up' })).toBeDisabled();
  await user.type(confirm, 'e');
  expect(screen.queryByText('The two passwords do not match.')).not.toBeInTheDocument();
  expect(form.getByRole('button', { name: 'Sign up' })).toBeEnabled();
});

it('uses the right autocomplete hints so a password manager can help', () => {
  render(<LoginForm />);
  expect(within(screen.getByRole('form', { name: 'Sign in' })).getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password');
  expect(createForm().getByLabelText('Confirm password')).toHaveAttribute('autocomplete', 'new-password');
  fireEvent.change(createForm().getByLabelText('Confirm password'), { target: { value: '' } });
});
