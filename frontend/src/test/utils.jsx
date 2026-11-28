import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LocationProbe from './LocationProbe';
import { AppProviders } from '../App';
import { tokenStorage } from '../api/tokenStorage';
import { __resetCatalogCache } from '../hooks/useCatalog';

/**
 * Render `ui` at `route` inside all app providers.
 * `path` is the route pattern (e.g. "/cars/:id"); `extraRoutes` adds targets for redirects.
 */
export function renderApp(ui, { route = '/', path = '*', extraRoutes = null, loggedIn = false } = {}) {
  __resetCatalogCache();
  if (loggedIn) tokenStorage.set({ access: 'test-access', refresh: 'test-refresh' });
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AppProviders>
        <Routes>
          <Route path={path} element={ui} />
          {extraRoutes}
        </Routes>
        <LocationProbe />
      </AppProviders>
    </MemoryRouter>,
  );
}
