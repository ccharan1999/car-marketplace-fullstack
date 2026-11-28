import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onSessionExpired } from '../api/axiosClient';
import { authApi, usersApi } from '../api/endpoints';
import { tokenStorage } from '../api/tokenStorage';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(Boolean(tokenStorage.getAccess()));
  const [sessionExpired, setSessionExpired] = useState(false);

  // Restore the session on page load.
  useEffect(() => {
    if (!tokenStorage.getAccess()) return;
    usersApi
      .me()
      .then(setUser)
      .catch(() => tokenStorage.clear())
      .finally(() => setInitializing(false));
  }, []);

  useEffect(() => {
    onSessionExpired(() => {
      setUser(null);
      setSessionExpired(true);
    });
  }, []);

  const login = useCallback(async (credentials) => {
    const { access, refresh, user: loggedIn } = await authApi.login(credentials);
    tokenStorage.set({ access, refresh });
    setUser(loggedIn);
    setSessionExpired(false);
    return loggedIn;
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefresh();
    try {
      if (refresh) await authApi.logout(refresh);
    } catch {
      // Logging out locally is enough if the server call fails.
    }
    tokenStorage.clear();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const fresh = await usersApi.me();
    setUser(fresh);
    return fresh;
  }, []);

  const value = useMemo(
    () => ({
      user,
      setUser,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      initializing,
      sessionExpired,
      clearSessionExpired: () => setSessionExpired(false),
      login,
      logout,
      refreshUser,
    }),
    [user, initializing, sessionExpired, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
