import { act, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { CompareProvider, useCompare } from '../../context/CompareContext';
import { CAR, USER } from '../../test/fixtures';
import { API, server } from '../../test/server';
import { renderApp } from '../../test/utils';
import { bestIds, COMPARE_ROWS } from './comparison';
import ComparePage from './ComparePage';

const car = (id, extra = {}) => ({ ...CAR, id, title: `Car ${id}`, available: true, ...extra });

describe('compare list', () => {
  it('holds at most 3 cars and persists to localStorage', () => {
    const { result } = renderHook(() => useCompare(), { wrapper: CompareProvider });
    act(() => {
      result.current.toggle(car(1));
      result.current.toggle(car(2));
      result.current.toggle(car(3));
    });
    let outcome;
    act(() => {
      outcome = result.current.toggle(car(4));
    });
    expect(outcome).toBe('full');
    expect(result.current.ids).toEqual([1, 2, 3]);
    expect(JSON.parse(localStorage.getItem('aurobotix.compare')).map((c) => c.id)).toEqual([1, 2, 3]);
    act(() => {
      result.current.toggle(car(2));
    });
    expect(result.current.ids).toEqual([1, 3]);
  });

  it('survives corrupt storage', () => {
    localStorage.setItem('aurobotix.compare', '{nope');
    const { result } = renderHook(() => useCompare(), { wrapper: CompareProvider });
    expect(result.current.items).toEqual([]);
  });
});

describe('best value highlighting', () => {
  const row = (key) => COMPARE_ROWS.find((r) => r.key === key);
  it('picks the lowest price, newest year and lowest km among available cars', () => {
    const cars = [
      car(1, { price: 500000, manufacture_year: 2019 }),
      car(2, { price: 400000, manufacture_year: 2022 }),
      car(3, { price: 100, available: false }),
    ];
    expect([...bestIds(cars, row('price'))]).toEqual([2]);
    expect([...bestIds(cars, row('manufacture_year'))]).toEqual([2]);
    expect(bestIds(cars, row('fuel')).size).toBe(0);
  });
  it('highlights nothing when all values tie or only one car is available', () => {
    expect(bestIds([car(1, { price: 5 }), car(2, { price: 5 })], row('price')).size).toBe(0);
    expect(bestIds([car(1)], row('price')).size).toBe(0);
  });
});

describe('ComparePage', () => {
  const guestCars = [car(1, { price: 500000 }), car(2, { price: 450000 })];

  it('shows an empty state with nothing selected', async () => {
    renderApp(<ComparePage />, { route: '/compare', path: '/compare' });
    expect(await screen.findByText('No cars selected yet.')).toBeInTheDocument();
  });

  it('guests compare prices only and are invited to log in', async () => {
    localStorage.setItem('aurobotix.compare', JSON.stringify([{ id: 1 }, { id: 2 }]));
    server.use(http.get(`${API}/cars/compare/`, () => HttpResponse.json(guestCars)));
    renderApp(<ComparePage />, { route: '/compare', path: '/compare' });
    expect(await screen.findByText(/Log in to compare full specs/)).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Car comparison' });
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((r) => r.textContent),
    ).toEqual(['Price']);
    expect(within(table).getByText('lowest')).toBeInTheDocument();
  });

  it('logged-in users see every spec row and can remove a car', async () => {
    localStorage.setItem('aurobotix.compare', JSON.stringify([{ id: 1 }, { id: 2 }]));
    server.use(
      http.get(`${API}/users/me/`, () => HttpResponse.json(USER)),
      http.get(`${API}/cars/compare/`, ({ request }) => {
        const ids = new URL(request.url).searchParams.get('ids').split(',').map(Number);
        return HttpResponse.json(
          guestCars.filter((c) => ids.includes(c.id)).map((c) => ({ ...c, owners: 1, features: ['abs'] })),
        );
      }),
    );
    renderApp(<ComparePage />, { route: '/compare', path: '/compare', loggedIn: true });
    expect(await screen.findByRole('rowheader', { name: 'Kilometres' })).toBeInTheDocument();
    expect(screen.getAllByRole('rowheader')).toHaveLength(COMPARE_ROWS.length);
    await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    expect(await screen.findByText('1 of 3 selected')).toBeInTheDocument();
  });
});
