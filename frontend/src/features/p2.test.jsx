import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import NotificationBell from '../components/layout/NotificationBell';
import { reportSchema } from '../schemas/report';
import { CAR, USER } from '../test/fixtures';
import { API, server } from '../test/server';
import { Route } from 'react-router-dom';
import { ProtectedRoute } from '../routes/guards';
import { renderApp } from '../test/utils';
import { mergeDaily, rangeFor, shortDate } from './admin/analyticsData';
import ReportDialog from './cars/ReportDialog';
import DashboardPage from './dashboard/DashboardPage';

describe('analytics helpers', () => {
  it('builds ranges and merges series by date', () => {
    expect(rangeFor(7, new Date(2026, 10, 27))).toEqual({ from: '2026-11-21', to: '2026-11-27', preset: 7 });
    const rows = mergeDaily(
      {
        a: [
          { date: '2026-11-02', count: 1 },
          { date: '2026-11-01', count: 3 },
        ],
        b: [{ date: '2026-11-01', count: 2 }],
      },
      ['a', 'b'],
    );
    expect(rows).toEqual([
      { date: '2026-11-01', a: 3, b: 2 },
      { date: '2026-11-02', a: 1, b: 0 },
    ]);
    expect(shortDate('2026-11-27')).toMatch(/27 Nov/);
  });
});

describe('report', () => {
  it('requires details for "Other"', () => {
    expect(reportSchema.safeParse({ reason: 'other', details: '' }).success).toBe(false);
    expect(reportSchema.safeParse({ reason: 'spam', details: '' }).success).toBe(true);
  });

  it('sends the report and closes', async () => {
    let body;
    const onClose = vi.fn();
    server.use(
      http.post(`${API}/cars/7/report/`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ id: 1, status: 'open' }, { status: 201 });
      }),
    );
    renderApp(<ReportDialog car={CAR} onClose={onClose} />);
    await userEvent.selectOptions(screen.getByLabelText(/What’s wrong/), 'wrong_price');
    await userEvent.type(screen.getByLabelText(/Details/), 'Way too cheap');
    await userEvent.click(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(body).toEqual({ reason: 'wrong_price', details: 'Way too cheap' });
    expect(screen.getByText('Thanks — our team will review this listing.')).toBeInTheDocument();
  });
});

describe('NotificationBell', () => {
  it('shows the unread count and marks all read', async () => {
    const readAll = vi.fn(() => HttpResponse.json({ marked_read: 2 }));
    server.use(
      http.get(`${API}/notifications/unread-count/`, () => HttpResponse.json({ count: 2 })),
      http.get(`${API}/notifications/`, () =>
        HttpResponse.json({
          count: 1,
          results: [
            {
              id: 5,
              type: 'listing_approved',
              title: 'Your listing is live',
              body: 'Creta',
              link: '/cars/7',
              is_read: false,
              updated_at: new Date().toISOString(),
            },
          ],
        }),
      ),
      http.post(`${API}/notifications/read-all/`, readAll),
    );
    renderApp(<NotificationBell />);
    expect(await screen.findByTestId('unread-count')).toHaveTextContent('2');
    await userEvent.click(screen.getByRole('button', { name: 'Notifications, 2 unread' }));
    expect(await screen.findByText('Your listing is live')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark all read' }));
    await waitFor(() => expect(screen.queryByTestId('unread-count')).not.toBeInTheDocument());
    expect(readAll).toHaveBeenCalled();
  });
});

// Rendered through ProtectedRoute, as in the app (the page assumes a logged-in user).
const renderDashboard = () =>
  renderApp(null, {
    route: '/dashboard',
    path: '/unused',
    loggedIn: true,
    extraRoutes: (
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardPage />} />
      </Route>
    ),
  });

describe('DashboardPage', () => {
  const base = {
    buying: { favorites: 0, enquiries_sent: 0, unread_messages: 0 },
    selling: {
      listings: { all: 0, active: 0, pending: 0, draft: 0, rejected: 0, inactive: 0, sold: 0 },
      enquiries_received: 0,
      unread_messages: 0,
      total_views: 0,
    },
  };

  beforeEach(() => {
    server.use(
      http.get(`${API}/users/me/`, () => HttpResponse.json(USER)),
      http.get(`${API}/users/me/recently-viewed/`, () => HttpResponse.json([])),
    );
  });

  it('shows onboarding for brand-new users', async () => {
    server.use(http.get(`${API}/users/me/dashboard/`, () => HttpResponse.json(base)));
    renderDashboard();
    expect(await screen.findByText('Sell your first car')).toBeInTheDocument();
  });

  it('shows buying and selling numbers', async () => {
    const data = {
      buying: { ...base.buying, favorites: 4 },
      selling: {
        ...base.selling,
        listings: { ...base.selling.listings, all: 2, active: 2 },
        total_views: 120,
      },
    };
    server.use(http.get(`${API}/users/me/dashboard/`, () => HttpResponse.json(data)));
    renderDashboard();
    expect(await screen.findByRole('heading', { name: 'Buying' })).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Active: 2' })).toHaveAttribute(
      'href',
      '/my-listings?status=active',
    );
  });
});
