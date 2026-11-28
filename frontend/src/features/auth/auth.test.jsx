import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { Route } from 'react-router-dom';
import { GuestOnlyRoute } from '../../routes/guards';
import { API, server } from '../../test/server';
import { renderApp } from '../../test/utils';
import { USER } from '../../test/fixtures';
import LoginPage from './LoginPage';
import RegisterPage from './RegisterPage';

describe('LoginPage', () => {
  it('validates before calling the API', async () => {
    const login = vi.fn();
    server.use(http.post(`${API}/auth/login/`, login));
    renderApp(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required.')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('logs in and returns to the ?next= page', async () => {
    server.use(
      http.post(`${API}/auth/login/`, () => HttpResponse.json({ access: 'a', refresh: 'r', user: USER })),
    );
    // The redirect after login is done by GuestOnlyRoute, so render the page through it.
    renderApp(null, {
      route: '/login?next=%2Fcars%2F7',
      path: '/unused',
      extraRoutes: [
        <Route key="guest" element={<GuestOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>,
        <Route key="car" path="/cars/:id" element={<p>Car page</p>} />,
      ],
    });
    await userEvent.type(screen.getByLabelText('Email'), 'arjun@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rd1');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Car page')).toBeInTheDocument();
    expect(localStorage.getItem('aurobotix.access')).toBe('a');
  });

  it('offers to resend verification for unverified accounts', async () => {
    const resend = vi.fn(() => HttpResponse.json({ message: 'ok' }));
    server.use(
      http.post(`${API}/auth/login/`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'email_not_verified',
              message: 'Please verify your email before signing in.',
              email: 'a@b.co',
            },
          },
          { status: 403 },
        ),
      ),
      http.post(`${API}/auth/resend-verification/`, resend),
    );
    renderApp(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Resend verification email' }));
    await waitFor(() => expect(resend).toHaveBeenCalled());
  });

  it('shows invalid credentials', async () => {
    server.use(
      http.post(`${API}/auth/login/`, () =>
        HttpResponse.json(
          { error: { code: 'invalid_credentials', message: 'Invalid email or password.' } },
          { status: 401 },
        ),
      ),
    );
    renderApp(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.co');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument();
  });
});

describe('RegisterPage', () => {
  async function fill() {
    await userEvent.type(screen.getByLabelText(/Full name/), 'Arjun Mehta');
    await userEvent.type(screen.getByLabelText(/^Email/), 'arjun@example.com');
    await userEvent.type(screen.getByLabelText(/Mobile number/), '9876543210');
    await userEvent.selectOptions(
      await screen.findByLabelText(/City/),
      await screen.findByRole('option', { name: 'Chennai' }),
    );
    await userEvent.type(screen.getByLabelText(/^Password/), 'Passw0rd1');
    await userEvent.type(screen.getByLabelText(/Confirm password/), 'Passw0rd1');
    await userEvent.click(screen.getByRole('checkbox'));
  }

  it('shows field errors and does not submit', async () => {
    renderApp(<RegisterPage />, { route: '/register', path: '/register' });
    await userEvent.type(screen.getByLabelText(/Mobile number/), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter a valid 10-digit Indian mobile number.')).toBeInTheDocument();
    expect(screen.getByText('You must accept the terms to register.')).toBeInTheDocument();
  });

  it('registers and asks the user to check their email', async () => {
    server.use(
      http.post(`${API}/auth/register/`, () => HttpResponse.json({ message: 'ok' }, { status: 201 })),
    );
    renderApp(<RegisterPage />, { route: '/register', path: '/register' });
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
  });

  it('maps server field errors onto the form', async () => {
    server.use(
      http.post(`${API}/auth/register/`, () =>
        HttpResponse.json(
          {
            error: {
              code: 'validation_error',
              message: 'x',
              fields: { email: ['An account with this email already exists.'] },
            },
          },
          { status: 400 },
        ),
      ),
    );
    renderApp(<RegisterPage />, { route: '/register', path: '/register' });
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument();
  });
});
