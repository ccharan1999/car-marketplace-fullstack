import axios from 'axios';
import { tokenStorage } from './tokenStorage';

const baseURL = import.meta.env.VITE_API_BASE_URL;

export const apiClient = axios.create({ baseURL, timeout: 20000 });

// Separate instance without interceptors, so refreshing can never loop.
const refreshClient = axios.create({ baseURL, timeout: 20000 });

let sessionExpiredHandler = () => {};
/** AuthContext registers what happens when the session can't be refreshed. */
export const onSessionExpired = (handler) => {
  sessionExpiredHandler = handler;
};

apiClient.interceptors.request.use((config) => {
  const access = tokenStorage.getAccess();
  if (access) config.headers.Authorization = `Bearer ${access}`;
  return config;
});

// Single-flight refresh: concurrent 401s wait for one refresh request, then retry.
let refreshPromise = null;

async function refreshTokens() {
  const refresh = tokenStorage.getRefresh();
  if (!refresh) throw new Error('No refresh token');
  const { data } = await refreshClient.post('/auth/refresh/', { refresh });
  tokenStorage.set(data);
  return data.access;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthCall = original?.url?.startsWith('/auth/');
    if (status !== 401 || !original || original._retry || isAuthCall || !tokenStorage.getRefresh()) {
      return Promise.reject(error);
    }
    original._retry = true;
    try {
      refreshPromise ??= refreshTokens().finally(() => {
        refreshPromise = null;
      });
      const access = await refreshPromise;
      original.headers.Authorization = `Bearer ${access}`;
      return apiClient(original);
    } catch {
      tokenStorage.clear();
      sessionExpiredHandler();
      return Promise.reject(error);
    }
  },
);
