import { useEffect } from 'react';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CompareProvider } from './context/CompareContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { ToastProvider } from './context/ToastContext';
import AppRoutes from './routes/AppRoutes';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo?.(0, 0); // newer browsers return a Promise here, so don't return it
  }, [pathname]);
  return null;
}

/** Providers only — kept separate so tests can render routes with a MemoryRouter. */
export function AppProviders({ children }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <FavoritesProvider>
          <CompareProvider>{children}</CompareProvider>
        </FavoritesProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default function App() {
  return (
    // Synchronous URL updates: controlled filter inputs (driven by the URL) never flicker.
    <BrowserRouter useTransitions={false}>
      <ScrollToTop />
      <AppProviders>
        <AppRoutes />
      </AppProviders>
    </BrowserRouter>
  );
}
