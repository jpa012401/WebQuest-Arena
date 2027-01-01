import { ALL_REALMS, type PowerupType, type RealmId } from './constants.ts';

export const BADGES = [
  { id: 'first_blood', name: 'First Blood', description: 'Answer the first question correctly', icon: '🩸' },
  { id: 'speed_demon', name: 'Speed Demon', description: 'Complete any realm in under 2 minutes', icon: '💨' },
  { id: 'perfectionist', name: 'Perfectionist', description: 'Get 100% on any realm', icon: '💯' },
  { id: 'html_hero', name: 'HTML Hero', description: 'Master Foundation Village', icon: '🏠' },
  { id: 'css_sorcerer', name: 'CSS Sorcerer', description: 'Master Style Sanctuary', icon: '🎨' },
  { id: 'box_model_maven', name: 'Box Model Maven', description: 'Master Box Kingdom', icon: '📦' },
  { id: 'tailwind_titan', name: 'Tailwind Titan', description: 'Master Wind Temple', icon: '🌀' },
  { id: 'responsive_ranger', name: 'Responsive Ranger', description: 'Master Responsive Realm', icon: '📱' },
  { id: 'js_warrior', name: 'JS Warrior', description: 'Master Script Citadel', icon: '⚔️' },
  { id: 'ux_sage', name: 'UX Sage', description: 'Master Experience Peak', icon: '🧙' },
  { id: 'master_architect', name: 'Master Architect', description: "Master Architect's Keep", icon: '🏰' },
  { id: 'security_sentinel', name: 'Security Sentinel', description: 'Master Shadow Vault', icon: '🔐' },
  { id: 'full_stack_knight', name: 'Full Stack Knight', description: 'Complete realms 1 to 7 with 80% or more', icon: '🛡️' },
  { id: 'speedrunner', name: 'Speedrunner', description: 'Finish the entire quest in under 15 minutes', icon: '🏃' },
  { id: 'streak_master', name: 'Streak Master', description: 'Get 10 correct answers in a row', icon: '🌟' },
  { id: 'combo_master', name: 'Combo Master', description: 'Reach the maximum combo multiplier (2.5x)', icon: '🔥' },
  { id: 'quick_draw', name: 'Quick Draw', description: 'Answer correctly in under 3 seconds', icon: '⚡' },
  { id: 'sharp_shooter', name: 'Sharp Shooter', description: 'Get 5 correct answers in a row without hints', icon: '🎯' },
  { id: 'ice_cold', name: 'Ice Cold', description: 'Use Time Freeze 3 times', icon: '❄️' },
  { id: 'fifty_fifty_fan', name: '50/50 Fan', description: 'Use 50/50 3 times', icon: '½' },
  { id: 'skipper', name: 'Skipper', description: 'Skip 5 questions', icon: '⏭️' },
  { id: 'purist', name: 'Purist', description: 'Complete a realm without hints or power-ups', icon: '✨' },
  { id: 'hint_hunter', name: 'Hint Hunter', description: 'Use hints on 10 different questions', icon: '💡' },
] as const;

export type Badge = (typeof BADGES)[number];
export type BadgeId = Badge['id'];

const REALM_BADGES: Readonly<Record<RealmId, BadgeId>> = {
  1: 'html_hero',
  2: 'css_sorcerer',
  3: 'box_model_maven',
  4: 'tailwind_titan',
  5: 'responsive_ranger',
  6: 'js_warrior',
  7: 'ux_sage',
  8: 'master_architect',
  9: 'security_sentinel',
};

export type Outcome = 'correct' | 'partial' | 'wrong' | 'skipped' | 'timeout';
export type AttemptSummary = {
  realm: RealmId;
  /** Null while the question is still open. */
  outcome: Outcome | null;
  timeTakenMs: number;
  hintUsed: boolean;
  powerups: PowerupType[];
};

type RealmResult = { finished: boolean; share: number; timeMs: number; unaided: boolean };

function realmResult(attempts: AttemptSummary[], total: number): RealmResult {
  const closed = attempts.filter((a) => a.outcome !== null);
  return {
    finished: total > 0 && closed.length === total,
    share: closed.filter((a) => a.outcome === 'correct').length / total,
    timeMs: closed.reduce((sum, a) => sum + a.timeTakenMs, 0),
    unaided: attempts.every((a) => !a.hintUsed && a.powerups.length === 0),
  };
}

function longestRuns(attempts: AttemptSummary[]) {
  let streak = 0;
  let unaided = 0;
  let longestStreak = 0;
  let longestUnaided = 0;
  for (const a of attempts) {
    if (a.outcome === null) continue;
    if (a.outcome === 'correct') streak++;
    else if (a.outcome !== 'partial') streak = 0;
    unaided = a.outcome === 'correct' && !a.hintUsed ? unaided + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
    longestUnaided = Math.max(longestUnaided, unaided);
  }
  return { longestStreak, longestUnaided };
}

/** Every badge earned so far. `attempts` are in play order, and `realmTotals` counts the session's questions. */
export function earnedBadges(i: {
  attempts: AttemptSummary[];
  realmTotals: Partial<Record<RealmId, number>>;
}): BadgeId[] {
  const { attempts } = i;
  const realms = ALL_REALMS.filter((realm) => i.realmTotals[realm]).map((realm) => ({
    realm,
    ...realmResult(attempts.filter((a) => a.realm === realm), i.realmTotals[realm] ?? 0),
  }));
  const finished = realms.filter((r) => r.finished);
  const questDone = realms.length > 0 && finished.length === realms.length;
  const mastered = finished.filter((r) => r.share >= 0.8);
  const { longestStreak, longestUnaided } = longestRuns(attempts);
  const uses = (type: PowerupType) => attempts.filter((a) => a.powerups.includes(type)).length;

  const earned: Partial<Record<BadgeId, boolean>> = {
    first_blood: attempts.length > 0 && attempts[0].outcome === 'correct',
    speed_demon: finished.some((r) => r.timeMs < 120_000),
    perfectionist: finished.some((r) => r.share === 1),
    full_stack_knight: mastered.filter((r) => r.realm <= 7).length === 7,
    speedrunner: questDone && finished.reduce((sum, r) => sum + r.timeMs, 0) < 900_000,
    streak_master: longestStreak >= 10,
    combo_master: longestStreak >= 6,
    quick_draw: attempts.some((a) => a.outcome === 'correct' && a.timeTakenMs < 3_000),
    sharp_shooter: longestUnaided >= 5,
    ice_cold: uses('timeFreeze') >= 3,
    fifty_fifty_fan: uses('fiftyFifty') >= 3,
    skipper: uses('skip') >= 5,
    purist: finished.some((r) => r.unaided),
    hint_hunter: attempts.filter((a) => a.hintUsed).length >= 10,
  };
  for (const { realm } of mastered) earned[REALM_BADGES[realm]] = true;
  return BADGES.map((b) => b.id).filter((id) => earned[id]);
}
