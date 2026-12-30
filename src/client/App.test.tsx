// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from './App.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('every click wakes the sound, because phones stop it when they lock', () => {
  const resume = vi.fn(() => Promise.resolve());
  vi.stubGlobal('AudioContext', class { resume = resume; });
  render(<App />);
  // iPhones don't count this one as permission to play sound.
  fireEvent.pointerDown(document.body);
  expect(resume).not.toHaveBeenCalled();
  fireEvent.click(document.body);
  fireEvent.click(document.body);
  expect(resume).toHaveBeenCalledTimes(2);
});
