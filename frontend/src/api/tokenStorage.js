const ACCESS = 'aurobotix.access';
const REFRESH = 'aurobotix.refresh';

/** JWT storage (localStorage, spec D6). Wrapped so the rest of the app never touches storage directly. */
export const tokenStorage = {
  getAccess: () => safeGet(ACCESS),
  getRefresh: () => safeGet(REFRESH),
  set({ access, refresh }) {
    if (access) localStorage.setItem(ACCESS, access);
    if (refresh) localStorage.setItem(REFRESH, refresh);
  },
  clear() {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
};

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
