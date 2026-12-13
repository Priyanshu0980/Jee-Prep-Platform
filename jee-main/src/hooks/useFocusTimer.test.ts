import { describe, expect, it } from 'vitest';
import { computeElapsedMs } from './useFocusTimer';

describe('computeElapsedMs', () => {
  it('returns accumulatedMs when paused (startedAtMs is null)', () => {
    expect(computeElapsedMs(null, 120_000, 999_999)).toBe(120_000);
  });

  it('computes accurate wall-clock elapsed time across tab inactivity or reloads', () => {
    const started = 1_700_000_000_000;
    const now = started + 45 * 60_000; // 45 minutes later
    expect(computeElapsedMs(started, 5 * 60_000, now)).toBe(50 * 60_000);
  });
});
