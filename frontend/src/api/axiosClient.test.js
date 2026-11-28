import { http, HttpResponse } from 'msw';
import { API, server } from '../test/server';
import { apiClient, onSessionExpired } from './axiosClient';
import { parseApiError } from './errors';
import { tokenStorage } from './tokenStorage';

describe('axios client', () => {
  it('sends the bearer token', async () => {
    tokenStorage.set({ access: 'abc', refresh: 'r1' });
    server.use(
      http.get(`${API}/users/me/`, ({ request }) =>
        HttpResponse.json({ auth: request.headers.get('Authorization') }),
      ),
    );
    const { data } = await apiClient.get('/users/me/');
    expect(data.auth).toBe('Bearer abc');
  });

  it('refreshes once on 401 and retries concurrent requests', async () => {
    tokenStorage.set({ access: 'expired', refresh: 'r1' });
    let refreshCalls = 0;
    server.use(
      http.post(`${API}/auth/refresh/`, () => {
        refreshCalls += 1;
        return HttpResponse.json({ access: 'fresh', refresh: 'r2' });
      }),
      http.get(`${API}/users/me/`, ({ request }) =>
        request.headers.get('Authorization') === 'Bearer fresh'
          ? HttpResponse.json({ ok: true })
          : HttpResponse.json({ error: { code: 'token_invalid' } }, { status: 401 }),
      ),
    );
    const results = await Promise.all([apiClient.get('/users/me/'), apiClient.get('/users/me/')]);
    expect(results.map((r) => r.data.ok)).toEqual([true, true]);
    expect(refreshCalls).toBe(1);
    expect(tokenStorage.getRefresh()).toBe('r2');
  });

  it('clears tokens and reports session expiry when refresh fails', async () => {
    tokenStorage.set({ access: 'expired', refresh: 'bad' });
    const expired = vi.fn();
    onSessionExpired(expired);
    server.use(
      http.post(`${API}/auth/refresh/`, () => HttpResponse.json({}, { status: 401 })),
      http.get(`${API}/users/me/`, () => HttpResponse.json({}, { status: 401 })),
    );
    await expect(apiClient.get('/users/me/')).rejects.toBeTruthy();
    expect(tokenStorage.getAccess()).toBeNull();
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('parses API and network errors', async () => {
    server.use(
      http.post(`${API}/cars/`, () =>
        HttpResponse.json(
          { error: { code: 'validation_error', message: 'Fix it', fields: { price: ['Too low'] } } },
          { status: 400 },
        ),
      ),
    );
    const err = await apiClient.post('/cars/', {}).catch((e) => e);
    expect(parseApiError(err)).toMatchObject({
      status: 400,
      code: 'validation_error',
      fields: { price: ['Too low'] },
    });
    expect(parseApiError(new Error('offline')).code).toBe('network_error');
  });
});
