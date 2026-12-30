import { expect, test } from 'vitest';
import { LEVEL_THRESHOLDS, LEVEL_TITLES, REALMS } from './constants.ts';

test('realm details match the original game', () => {
  expect(REALMS[4]).toEqual({ name: 'Wind Temple', icon: '🌀', color: '#eab308', topic: 'Tailwind CSS' });
});

test('there are ten levels, each with a title', () => {
  expect(LEVEL_THRESHOLDS).toHaveLength(10);
  expect(LEVEL_TITLES).toHaveLength(10);
  expect(LEVEL_THRESHOLDS[9]).toBe(3200);
});
