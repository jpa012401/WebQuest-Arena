import { expect, test } from 'vitest';
import { BADGES, earnedBadges, type AttemptSummary, type BadgeId } from './badges.ts';
import { ALL_REALMS, type PowerupType, type RealmId } from './constants.ts';

const a = (over: Partial<AttemptSummary> = {}): AttemptSummary => ({
  realm: 1,
  outcome: 'correct',
  timeTakenMs: 20_000,
  hintUsed: false,
  powerups: [],
  ...over,
});
const times = (n: number, over: Partial<AttemptSummary> = {}) => Array.from({ length: n }, () => a(over));
const right = (n: number, over: Partial<AttemptSummary> = {}) => times(n, over);
const wrong = (n: number, over: Partial<AttemptSummary> = {}) => times(n, { outcome: 'wrong', ...over });
const used = (n: number, ...powerups: PowerupType[]) => times(n, { powerups });

/** Badges for these attempts, where each realm has as many questions as attempts unless told otherwise. */
function badges(attempts: AttemptSummary[], realmTotals?: Partial<Record<RealmId, number>>) {
  const totals: Partial<Record<RealmId, number>> = {};
  for (const { realm } of attempts) totals[realm] = (totals[realm] ?? 0) + 1;
  return earnedBadges({ attempts, realmTotals: realmTotals ?? totals });
}
const everyRealm = (over: Partial<AttemptSummary> = {}) => ALL_REALMS.map((realm) => a({ realm, ...over }));
const mostly = (realm: RealmId) => [...right(4, { realm }), ...wrong(1, { realm })];
const barely = (realm: RealmId) => [...right(3, { realm }), ...wrong(1, { realm })];

test('there are 23 badges with different ids', () => {
  expect(new Set(BADGES.map((b) => b.id)).size).toBe(23);
});

test.each<[BadgeId, AttemptSummary[], AttemptSummary[]]>([
  ['first_blood', [a(), ...wrong(1)], [...wrong(1), a()]],
  ['speed_demon', right(4, { timeTakenMs: 29_000 }), right(4, { timeTakenMs: 30_000 })],
  ['perfectionist', right(3), [...right(2), a({ outcome: 'partial' })]],
  ['html_hero', mostly(1), barely(1)],
  ['css_sorcerer', mostly(2), barely(2)],
  ['box_model_maven', mostly(3), barely(3)],
  ['tailwind_titan', mostly(4), barely(4)],
  ['responsive_ranger', mostly(5), barely(5)],
  ['js_warrior', mostly(6), barely(6)],
  ['ux_sage', mostly(7), barely(7)],
  ['master_architect', mostly(8), barely(8)],
  ['security_sentinel', mostly(9), barely(9)],
  ['full_stack_knight', everyRealm(), everyRealm().slice(1)],
  ['speedrunner', everyRealm({ timeTakenMs: 99_000 }), everyRealm({ timeTakenMs: 100_000 })],
  ['streak_master', right(10), right(9)],
  ['combo_master', right(6), right(5)],
  ['quick_draw', right(1, { timeTakenMs: 2_999 }), [...right(1, { timeTakenMs: 3_000 }), ...wrong(1, { timeTakenMs: 1 })]],
  ['sharp_shooter', right(5), [...right(4), a({ hintUsed: true }), ...right(4)]],
  ['ice_cold', used(3, 'timeFreeze'), used(2, 'timeFreeze')],
  ['fifty_fifty_fan', used(3, 'fiftyFifty'), used(2, 'fiftyFifty')],
  ['skipper', used(5, 'skip'), used(4, 'skip')],
  ['purist', wrong(2), [...wrong(1), a({ hintUsed: true })]],
  ['hint_hunter', times(10, { hintUsed: true }), times(9, { hintUsed: true })],
])('%s', (id, earned, missed) => {
  expect(badges(earned)).toContain(id);
  expect(badges(missed)).not.toContain(id);
});

test('realm badges wait until the realm is finished', () => {
  const ids = badges(right(4), { 1: 5 });
  for (const id of ['speed_demon', 'perfectionist', 'html_hero', 'purist', 'speedrunner'] as const) {
    expect(ids).not.toContain(id);
  }
});

test('a partly right answer neither grows nor breaks the streak', () => {
  expect(badges([...right(5), a({ outcome: 'partial' })])).not.toContain('combo_master');
  expect(badges([...right(5), a({ outcome: 'partial' }), a()])).toContain('combo_master');
});

test('a partly right answer ends the no-hint run', () => {
  expect(badges([...right(4), a({ outcome: 'partial' }), ...right(4)])).not.toContain('sharp_shooter');
});

test('power-ups and hints on an open question already count', () => {
  const open = a({ outcome: null, hintUsed: true, powerups: ['timeFreeze'] });
  expect(badges([...used(2, 'timeFreeze'), open])).toContain('ice_cold');
  expect(badges([...times(9, { hintUsed: true }), open])).toContain('hint_hunter');
  expect(badges([open], { 1: 1 })).not.toContain('speed_demon');
});

test('one realm is not the full stack', () => {
  expect(badges(right(5))).not.toContain('full_stack_knight');
});

test('the full stack is the first seven realms, with or without the later ones', () => {
  const seven = everyRealm().slice(0, 7);
  expect(badges(seven)).toContain('full_stack_knight');
  expect(badges([...seven, ...wrong(1, { realm: 8 }), ...wrong(1, { realm: 9 })])).toContain('full_stack_knight');
});
