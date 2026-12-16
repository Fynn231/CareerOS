import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { LoginForm } from './LoginForm';
const m = vi.hoisted(() => ({ signIn: vi.fn(), signUp: vi.fn() }));
vi.mock('./actions', () => ({ signInAction: m.signIn, signUpAction: m.signUp }));

const createForm = () => within(screen.getByRole('form', { name: 'Create account' }));

it('lets a person reveal and hide what they typed', async () => {
  const user = userEvent.setup();
  render(<LoginForm />);
  const signIn = within(screen.getByRole('form', { name: 'Sign in' }));
  const password = signIn.getByLabelText('Password');
  expect(password).toHaveAttribute('type', 'password');
  await user.type(password, 'hunter22');
  await user.click(signIn.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  expect(password).toHaveValue('hunter22');
  await user.click(signIn.getByRole('button', { name: 'Hide password' }));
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
});

it('keeps what was typed when the server answers with an error, and shows the reason', async () => {
  const user = userEvent.setup();
  m.signUp.mockResolvedValue({ error: 'That password is too weak. Use a longer one.' });
  render(<LoginForm />);
  const form = createForm();
  await user.type(form.getByLabelText('Email'), 'me@example.com');
  await user.type(form.getByLabelText(/^Password/), 'password1');
  await user.type(form.getByLabelText('Confirm password'), 'password1');
  await user.click(form.getByRole('button', { name: 'Sign up' }));
  expect(await screen.findByText('That password is too weak. Use a longer one.')).toBeInTheDocument();
  await waitFor(() => expect(form.getByRole('button', { name: 'Sign up' })).toBeEnabled());
  expect(form.getByLabelText('Email')).toHaveValue('me@example.com');
  expect(form.getByLabelText(/^Password/)).toHaveValue('password1');
  expect(form.getByLabelText('Confirm password')).toHaveValue('password1');
  expect(m.signUp).toHaveBeenCalledTimes(1);
  const sent = m.signUp.mock.calls[0][1] as FormData;
  expect(sent.get('confirmPassword')).toBe('password1');
});

it('keeps the sign-in email and password after a wrong-password answer', async () => {
  const user = userEvent.setup();
  m.signIn.mockResolvedValue({ error: 'Invalid email or password.' });
  render(<LoginForm />);
  const form = within(screen.getByRole('form', { name: 'Sign in' }));
  await user.type(form.getByLabelText('Email'), 'me@example.com');
  await user.type(form.getByLabelText('Password'), 'wrong-one');
  await user.click(form.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
  expect(form.getByLabelText('Email')).toHaveValue('me@example.com');
  expect(form.getByLabelText('Password')).toHaveValue('wrong-one');
});
