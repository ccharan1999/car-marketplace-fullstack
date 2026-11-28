import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { API, server } from '../../test/server';
import { renderApp } from '../../test/utils';
import { USER } from '../../test/fixtures';
import { actionsFor } from '../listings/listingActions';
import { checkFiles } from './photoRules';
import SellCarPage from './SellCarPage';
import { defaultsFor, firstIncompleteStep } from './wizard';

const file = (name, type, sizeMb = 1) => new File([new Uint8Array(sizeMb * 1024 * 1024)], name, { type });

describe('photo rules', () => {
  it('accepts jpg/png/webp up to 5 MB and at most 10 photos', () => {
    const { valid, errors } = checkFiles(
      [file('a.jpg', 'image/jpeg'), file('b.gif', 'image/gif'), file('c.png', 'image/png', 6)],
      0,
    );
    expect(valid.map((f) => f.name)).toEqual(['a.jpg']);
    expect(errors).toEqual([
      'b.gif: only JPG, PNG or WebP images are allowed.',
      'c.png: file is larger than 5 MB.',
    ]);
    expect(checkFiles([file('d.webp', 'image/webp')], 10).errors[0]).toMatch(/at most 10 photos/);
  });
});

describe('wizard helpers', () => {
  it('resumes drafts at the first incomplete step', () => {
    expect(firstIncompleteStep(null)).toBe(0);
    expect(firstIncompleteStep({ status: 'draft', km_driven: null })).toBe(1);
    expect(
      firstIncompleteStep({
        status: 'draft',
        km_driven: 1,
        fuel: 'petrol',
        city: 'Pune',
        features: [],
        description: '',
      }),
    ).toBe(2);
    const complete = {
      status: 'draft',
      km_driven: 1,
      fuel: 'petrol',
      city: 'Pune',
      features: ['abs'],
      description: 'x',
      images: [{}],
      price: 1,
    };
    expect(firstIncompleteStep({ ...complete, images: [] })).toBe(3);
    expect(firstIncompleteStep(complete)).toBe(5);
    expect(firstIncompleteStep({ ...complete, status: 'active' })).toBe(0);
  });

  it('fills form defaults from a car', () => {
    expect(
      defaultsFor(0, {
        brand_id: 1,
        model_id: 10,
        variant: 'SX',
        manufacture_year: 2020,
        registration_year: 2021,
      }),
    ).toEqual({
      brand_id: '1',
      model_id: '10',
      variant: 'SX',
      manufacture_year: '2020',
      registration_year: '2021',
    });
    expect(defaultsFor(1, null).km_driven).toBe('');
  });

  it('offers the right listing actions per status', () => {
    expect(actionsFor({ id: 1, status: 'draft' })).toEqual({
      primary: ['Continue', '/sell-car/1'],
      buttons: ['delete'],
    });
    expect(actionsFor({ id: 1, status: 'active' }).buttons).toEqual(['deactivate', 'sold', 'delete']);
    expect(actionsFor({ id: 1, status: 'inactive', admin_note: 'hidden' }).buttons).toEqual([
      'sold',
      'delete',
    ]);
    expect(actionsFor({ id: 1, status: 'sold' })).toEqual({ primary: null, buttons: [] });
  });
});

describe('SellCarPage step 1', () => {
  beforeEach(() => {
    server.use(
      http.get(`${API}/users/me/`, () => HttpResponse.json(USER)),
      http.get(`${API}/users/me/listings/`, () =>
        HttpResponse.json({ count: 0, results: [], status_counts: {} }),
      ),
    );
  });

  it('blocks Continue until step 1 is valid', async () => {
    const create = vi.fn();
    server.use(http.post(`${API}/cars/`, create));
    renderApp(<SellCarPage />, { route: '/sell-car', path: '/sell-car/:id?', loggedIn: true });
    await userEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Choose a brand.')).toBeInTheDocument();
    expect(screen.getByText('Enter the variant (e.g. SX, VXi).')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it('saves a draft with step 1 only and moves on to step 2', async () => {
    let payload;
    server.use(
      http.post(`${API}/cars/`, async ({ request }) => {
        payload = await request.json();
        return HttpResponse.json(
          { id: 55, status: 'draft', is_owner: true, images: [], features: [], ...payload, brand_id: 1 },
          { status: 201 },
        );
      }),
    );
    renderApp(<SellCarPage />, { route: '/sell-car', path: '/sell-car/:id?', loggedIn: true });
    await userEvent.selectOptions(
      await screen.findByLabelText(/Brand/),
      await screen.findByRole('option', { name: 'Hyundai' }),
    );
    await userEvent.selectOptions(
      screen.getByLabelText(/Model/),
      await screen.findByRole('option', { name: 'Creta' }),
    );
    await userEvent.type(screen.getByLabelText(/Variant/), 'SX');
    await userEvent.selectOptions(screen.getByLabelText(/Manufacture year/), '2020');
    await userEvent.selectOptions(screen.getByLabelText(/Registration year/), '2021');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByText('Step 2 of 6: Condition')).toBeInTheDocument();
    expect(payload).toEqual({ model_id: 10, variant: 'SX', manufacture_year: 2020, registration_year: 2021 });
    expect(screen.getByTestId('location')).toHaveTextContent('/sell-car/55');
  });
});
