import '@testing-library/jest-dom/vitest';
import axios from 'axios';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from './server';

// MSW v3 intercepts fetch (not jsdom XHR), so tests use axios' fetch adapter.
// The browser keeps the default XHR adapter (needed for upload progress).
axios.defaults.adapter = 'fetch';

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  localStorage.clear();
});
afterAll(() => server.close());
