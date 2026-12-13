import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

// Mock ResizeObserver for Recharts in jsdom
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
