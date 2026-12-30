import { useState } from 'react';
import { Link } from 'react-router';
import type { Review } from '../../shared/contracts/game.ts';
import { Button } from '../components/Button.tsx';
import { Message } from '../components/Message.tsx';
import { ReviewContent } from '../features/review/ReviewContent.tsx';
import { playerToken } from '../lib/playerToken.ts';
import { useLoad } from '../lib/useLoad.ts';

const HomeLink = ({ text }: { text: string }) => (
  <Link to="/" className="retro-btn inline-block rounded border-slate-500 bg-slate-700 px-4 py-2 text-lg text-white hover:bg-slate-600">
    {text}
  </Link>
);

export function ReviewPage() {
  const [saved] = useState(playerToken.get);
  const { data, error, reload } = useLoad<Review>(saved ? '/api/player/review' : null, saved?.token);

  if (!saved) {
    return (
      <Message title="NO QUEST DATA FOUND">
        <p>Unable to load your quest review. Please try joining a new session.</p>
        <HomeLink text="Return Home" />
      </Message>
    );
  }
  if (error) {
    return (
      <Message title="REVIEW NOT LOADED" color="red">
        <p>{error}</p>
        <div className="flex justify-center gap-3">
          <Button className="px-4 py-2 text-lg" onClick={() => void reload()}>
            Try again
          </Button>
          <HomeLink text="Return Home" />
        </div>
      </Message>
    );
  }
  if (!data) return <Message title="LOADING..." />;

  const { player } = data;
  return (
    <div className="relative z-10 min-h-screen">
      <title>Quest Review - WebQuest Arena</title>
      <header className="border-b-4 border-green-500 bg-slate-900/80 px-4 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="pixel-title text-lg text-green-400">QUEST REVIEW</h1>
            <p className="truncate text-lg text-gray-400">{`${player.avatar} ${player.nickname} · ${data.session.name}`}</p>
          </div>
          <div className="flex items-center gap-4">
            <p className="text-center">
              <span className="block text-2xl font-bold text-green-400">{player.totalXp}</span>
              <span className="whitespace-nowrap text-xs text-gray-400">TOTAL XP</span>
            </p>
            <HomeLink text="Exit" />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-4">
        <ReviewContent review={data} allowRetry />
      </main>
    </div>
  );
}
