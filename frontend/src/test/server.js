import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { META } from './fixtures';

export const API = 'http://api.test/api/v1';

/** Default handlers shared by every component test; override per test with server.use(...). */
export const handlers = [
  http.get(`${API}/meta/`, () => HttpResponse.json(META)),
  http.get(`${API}/brands/`, () =>
    HttpResponse.json([
      { id: 1, name: 'Hyundai', is_active: true },
      { id: 2, name: 'Tata', is_active: true },
    ]),
  ),
  http.get(`${API}/brands/:id/models/`, () =>
    HttpResponse.json([{ id: 10, name: 'Creta', body_type: 'suv' }]),
  ),
  http.get(`${API}/favorites/ids/`, () => HttpResponse.json([])),
];

export const server = setupServer(...handlers);
