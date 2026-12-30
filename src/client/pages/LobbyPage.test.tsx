// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { playerToken } from '../lib/playerToken.ts';
import { connection, playState, renderAt } from '../testing.tsx';
import { LobbyPage } from './LobbyPage.tsx';
import { PlayerScreen } from './PlayerLayout.tsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

const tick = () => {
  act(() => {
    vi.advanceTimersByTime(1000);
  });
};
const count = () => screen.getByRole('dialog').querySelector('.countdown-number')?.textContent;

test('shows the players and realms, and names are only ever text', () => {
  const players = [
    { id: 'ann', nickname: 'Ann', avatar: '🧙' },
    { id: 'b', nickname: '<b>Bob</b>', avatar: '🤖' },
  ];
  renderAt('/lobby', <LobbyPage />, connection({ players }));
  expect(screen.getByText('<b>Bob</b>')).toBeTruthy();
  expect(screen.getByText('2 in lobby')).toBeTruthy();
  expect(screen.getByText('Foundation Village')).toBeTruthy();
  expect(screen.getByText('Style Sanctuary')).toBeTruthy();
  expect(screen.queryByText('Box Kingdom')).toBeNull();
});

test('counts down when the host starts, then plays', () => {
  vi.useFakeTimers();
  const { update } = renderAt('/lobby', <LobbyPage />);
  update(connection({ state: playState({ phase: 'ready' }) }));
  expect(screen.getByText('QUEST BEGINS IN')).toBeTruthy();
  expect(count()).toBe('3');
  tick();
  expect(count()).toBe('2');
  tick();
  tick();
  expect(count()).toBe('GO!');
  tick();
  expect(screen.getByText('went to /play')).toBeTruthy();
});

test('a late student skips the countdown, and an ended game goes to the review', () => {
  renderAt('/lobby', <LobbyPage />, connection({ state: playState({ phase: 'ready' }) }));
  expect(screen.getByText('went to /play')).toBeTruthy();
  cleanup();
  renderAt('/lobby', <LobbyPage />, connection({ state: playState({ phase: 'ended' }) }));
  expect(screen.getByText('went to /review')).toBeTruthy();
});

test('leaving asks first, then forgets the player', async () => {
  const user = userEvent.setup();
  playerToken.set({ token: 't', nickname: 'Ann', code: 'ABCDEF' });
  const player = connection();
  renderAt('/lobby', <LobbyPage />, player);
  await user.click(screen.getByRole('button', { name: 'Leave Quest' }));
  expect(player.ask).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Leave' }));
  expect(await screen.findByText('went to /')).toBeTruthy();
  expect(player.ask).toHaveBeenCalledWith('player:leave', {});
  expect(playerToken.get()).toBeNull();
});

test('a removed, replaced or doubled tab says so instead of playing', async () => {
  const show = (over: Parameters<typeof connection>[0]) => {
    cleanup();
    const player = connection(over);
    renderAt('/lobby', <PlayerScreen player={player}>the game</PlayerScreen>, player);
    return player;
  };
  show({ status: 'removed' });
  expect(screen.getByText('REMOVED FROM GAME')).toBeTruthy();
  expect(screen.queryByText('the game')).toBeNull();

  show({ status: 'replaced' });
  expect(screen.getByText('This player was replaced')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByRole('link').getAttribute('href')).toBe('/');

  const { useThisTab } = show({ status: 'superseded' });
  expect(screen.getByText('Open in another tab')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Use this tab' }));
  expect(useThisTab).toHaveBeenCalled();

  show({});
  expect(screen.getByText('the game')).toBeTruthy();
});
