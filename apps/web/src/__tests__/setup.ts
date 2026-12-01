import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Provide a clean default mock for fetch in JSDOM unit tests
globalThis.fetch = vi.fn(async () => {
  return new Response(JSON.stringify({ status: 'ok' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
});
