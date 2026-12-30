import { useEffect } from 'react';
import { Link } from 'react-router';
import type { QuestComplete, RealmComplete } from '../../../shared/contracts/game.ts';
import { REALMS } from '../../../shared/rules/constants.ts';
import { Button } from '../../components/Button.tsx';
import { Dots, Overlay } from '../../components/Overlay.tsx';
import { formatTime } from '../../lib/format.ts';
import { sound } from '../../lib/sound.ts';

export const PausedScreen = () => (
  <Overlay label="GAME PAUSED">
    <h2 className="pixel-title mb-4 text-3xl text-yellow-400">GAME PAUSED</h2>
    <p className="text-xl text-gray-400">The host has paused the quest</p>
    <p className="mt-2 text-gray-500">Please wait for the host to resume...</p>
    <Dots color="yellow" />
  </Overlay>
);

export const ReconnectingScreen = () => (
  <Overlay label="CONNECTION LOST">
    <h2 className="pixel-title mb-4 text-3xl text-red-400">CONNECTION LOST</h2>
    <p className="mb-2 text-xl text-gray-400">Attempting to reconnect...</p>
    <Dots color="red" />
    <p className="mt-4 text-sm text-gray-500">Don&apos;t close this page - your progress is saved!</p>
  </Overlay>
);

export function RealmScreen({ realm, onNext }: { realm: RealmComplete; onNext: () => void }) {
  useEffect(sound.realmComplete, []);
  const { name, icon } = REALMS[realm.realm];
  return (
    <Overlay label="REALM CONQUERED!">
      <div className="pop-in">
        <div className="mb-4 text-6xl" aria-hidden="true">
          {icon}
        </div>
        <h2 className="pixel-title mb-2 text-2xl text-green-400">REALM CONQUERED!</h2>
        <p className="mb-2 text-xl text-white">{name}</p>
        <p className="mb-4 text-lg text-yellow-400">{`+${realm.bonusXp} XP Bonus`}</p>
        <div className="mb-6 text-gray-400">
          <p>{`Score: ${realm.scorePct}%`}</p>
          <p>{`Time: ${formatTime(realm.timeMs)}`}</p>
        </div>
        <Button className="px-8 py-3 text-xl" onClick={onNext}>
          {realm.nextRealm === null ? 'View Results' : 'Continue Quest'}
        </Button>
      </div>
    </Overlay>
  );
}

export function QuestScreen({ quest }: { quest: QuestComplete }) {
  useEffect(sound.questComplete, []);
  return (
    <Overlay label="QUEST COMPLETE!">
      <div className="pop-in">
        <div className="mb-4 text-8xl" aria-hidden="true">
          🎉
        </div>
        <h2 className="pixel-title mb-4 text-3xl text-yellow-400">QUEST COMPLETE!</h2>
        <p className="mb-2 text-2xl text-white">Final Score</p>
        <p className="pixel-title mb-6 text-4xl text-green-400">{`${quest.totalXp} XP`}</p>
        <ul className="mb-6 flex max-w-2xl flex-wrap justify-center gap-3">
          {quest.badges.map((badge) => (
            <li key={badge.id} className="w-24" title={badge.description}>
              <span className="block text-3xl" aria-hidden="true">
                {badge.icon}
              </span>
              <span className="text-xs text-gray-300">{badge.name}</span>
            </li>
          ))}
        </ul>
        <Link
          to="/review"
          className="retro-btn inline-block rounded-lg border-blue-400 bg-blue-600 px-8 py-3 text-xl text-white hover:bg-blue-500"
        >
          View Review
        </Link>
      </div>
    </Overlay>
  );
}
