import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import CarCard from '../../components/car/CarCard';
import { API, server } from '../../test/server';
import { renderApp } from '../../test/utils';
import { CAR, META } from '../../test/fixtures';
import BrowsePage from './BrowsePage';
import { filterChips, removeChip } from './filterChips';

describe('CarCard', () => {
  it('shows the design-spec fields and links to details', () => {
    renderApp(<CarCard car={CAR} />);
    const card = screen.getByRole('article');
    expect(within(card).getByText('Verified Listing')).toBeInTheDocument();
    expect(within(card).getByText('2022 · Used Car')).toBeInTheDocument();
    expect(within(card).getByText(/Chennai · Diesel · 45,000 km/)).toBeInTheDocument();
    expect(within(card).getByText('₹8,50,000')).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: /View details of 2022 Hyundai Creta SX/ })).toHaveAttribute(
      'href',
      '/cars/7',
    );
    expect(within(card).getByRole('img')).toHaveAttribute('alt', '2022 Hyundai Creta SX');
  });

  it('shows a fallback without a photo and sends guests to login from the heart', async () => {
    renderApp(<CarCard car={{ ...CAR, primary_image: null, is_verified: false }} />, { route: '/cars' });
    expect(screen.getByText('No photo')).toBeInTheDocument();
    expect(screen.queryByText('Verified Listing')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save to favourites' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/login?next=%2Fcars');
  });
});

describe('BrowsePage', () => {
  function mockList(capture) {
    server.use(
      http.get(`${API}/cars/`, ({ request }) => {
        capture?.(new URL(request.url).searchParams);
        return HttpResponse.json({ count: 1, next: null, previous: null, results: [CAR] });
      }),
    );
  }

  it('reads filters from the URL and sends them to the API', async () => {
    let sent;
    mockList((p) => (sent = p));
    renderApp(<BrowsePage />, {
      route: '/cars?fuel=diesel,petrol&city=Chennai&ordering=price',
      path: '/cars',
    });
    expect(await screen.findByText('1 car found')).toBeInTheDocument();
    expect(sent.get('fuel')).toBe('diesel,petrol');
    expect(sent.get('city')).toBe('Chennai');
    expect(sent.get('ordering')).toBe('price');
    expect(screen.getByRole('button', { name: 'Remove filter Chennai' })).toBeInTheDocument();
  });

  it('changing a filter updates the URL and resets to page 1', async () => {
    mockList();
    renderApp(<BrowsePage />, { route: '/cars?page=3', path: '/cars' });
    await screen.findByText('1 car found');
    const panel = screen.getByRole('complementary', { name: 'Filters' });
    await userEvent.click(await within(panel).findByRole('checkbox', { name: 'Diesel' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/cars?fuel=diesel'));
    expect(screen.getByTestId('location')).not.toHaveTextContent('page=');
  });

  it('shows an empty state with clear filters', async () => {
    server.use(http.get(`${API}/cars/`, () => HttpResponse.json({ count: 0, results: [] })));
    renderApp(<BrowsePage />, { route: '/cars?city=Pune', path: '/cars' });
    expect(await screen.findByText('No cars match these filters.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/cars$/);
  });

  it('shows an error with retry', async () => {
    server.use(
      http.get(`${API}/cars/`, () => HttpResponse.json({ error: { message: 'Boom' } }, { status: 500 })),
    );
    renderApp(<BrowsePage />, { route: '/cars', path: '/cars' });
    expect(await screen.findByText("We couldn't load this page.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});

describe('filter chips', () => {
  it('builds readable chips and removes one value at a time', () => {
    const filters = { fuel: ['petrol', 'diesel'], min_price: '300000', city: 'Pune' };
    const chips = filterChips(filters, { meta: META });
    expect(chips.map((c) => c.text)).toEqual(['₹300000 – any', 'Petrol', 'Diesel', 'Pune']);
    expect(removeChip(filters, chips[1]).fuel).toEqual(['diesel']);
    expect(removeChip(filters, chips[0])).not.toHaveProperty('min_price');
  });
});
