import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route } from 'react-router-dom';
import { API, server } from '../test/server';
import { renderApp } from '../test/utils';
import { ADMIN, USER } from '../test/fixtures';
import { AdminRoute, ProtectedRoute } from './guards';

const protectedTree = (
  <Route element={<ProtectedRoute />}>
    <Route path="/favorites" element={<p>Favourites page</p>} />
  </Route>
);

describe('route guards', () => {
  it('sends guests to login with ?next=', async () => {
    renderApp(null, {
      route: '/favorites',
      path: '/unused',
      extraRoutes: [protectedTree, <Route key="l" path="/login" element={<p>Login page</p>} />],
    });
    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login?next=%2Ffavorites');
  });

  it('lets logged-in users through', async () => {
    server.use(http.get(`${API}/users/me/`, () => HttpResponse.json(USER)));
    renderApp(null, { route: '/favorites', path: '/unused', loggedIn: true, extraRoutes: protectedTree });
    expect(await screen.findByText('Favourites page')).toBeInTheDocument();
  });

  it('keeps non-admins out of the admin console', async () => {
    server.use(http.get(`${API}/users/me/`, () => HttpResponse.json(USER)));
    renderApp(null, {
      route: '/admin',
      path: '/unused',
      loggedIn: true,
      extraRoutes: [
        <Route key="a" path="/admin" element={<AdminRoute />}>
          <Route index element={<p>Admin home</p>} />
        </Route>,
        <Route key="h" path="/" element={<p>Home</p>} />,
      ],
    });
    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(await screen.findByText('You do not have permission to access this page.')).toBeInTheDocument();
  });

  it('lets admins into the admin console', async () => {
    server.use(http.get(`${API}/users/me/`, () => HttpResponse.json(ADMIN)));
    renderApp(null, {
      route: '/admin',
      path: '/unused',
      loggedIn: true,
      extraRoutes: (
        <Route path="/admin" element={<AdminRoute />}>
          <Route index element={<p>Admin home</p>} />
        </Route>
      ),
    });
    expect(await screen.findByText('Admin home')).toBeInTheDocument();
  });
});
