// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { playerToken } from './playerToken.ts';

afterEach(() => localStorage.clear());

const ann = { token: 't', nickname: 'Ann', code: 'ABCDEF' };

test('remembers the player until cleared', () => {
  expect(playerToken.get()).toBeNull();
  playerToken.set(ann);
  expect(playerToken.get()).toEqual(ann);
  playerToken.clear();
  expect(playerToken.get()).toBeNull();
});

test.each(['{broken', 'null', '"text"', '{"token":1}'])('ignores broken saved data: %s', (saved) => {
  localStorage.setItem('webquest_player', saved);
  expect(playerToken.get()).toBeNull();
});

test('works for this visit when the browser blocks storage', () => {
  const blocked = () => {
    throw new Error('blocked');
  };
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
  playerToken.set(ann);
  expect(playerToken.get()).toEqual(ann);
});
