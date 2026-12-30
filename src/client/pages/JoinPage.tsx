import { useState, type SubmitEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { JoinRequest } from '../../shared/contracts/api.ts';
import { MAX_NICKNAME, type JoinResult, type PublicRoom } from '../../shared/contracts/game.ts';
import { REALMS } from '../../shared/rules/constants.ts';
import { Button } from '../components/Button.tsx';
import { Confirm } from '../components/Confirm.tsx';
import { api } from '../lib/api.ts';
import { Failure, messageOf } from '../lib/failure.ts';
import { playerToken } from '../lib/playerToken.ts';

const AVATARS = [
  { emoji: '🧙', name: 'Wizard' },
  { emoji: '🧝', name: 'Elf' },
  { emoji: '🧛', name: 'Vampire' },
  { emoji: '🧟', name: 'Zombie' },
  { emoji: '🦸', name: 'Hero' },
  { emoji: '🦹', name: 'Villain' },
  { emoji: '🥷', name: 'Ninja' },
  { emoji: '🤖', name: 'Robot' },
  { emoji: '👽', name: 'Alien' },
  { emoji: '🐉', name: 'Dragon' },
  { emoji: '🦊', name: 'Fox' },
  { emoji: '🐺', name: 'Wolf' },
];

type Step = 'returning' | 'code' | 'nickname' | 'avatar' | 'joining';
const STEP_NUMBER: Record<Step, number> = { returning: 0, code: 1, nickname: 2, avatar: 3, joining: 3 };

function Steps({ now }: { now: number }) {
  return (
    <div className="mb-6 flex items-center justify-center" aria-label={`Step ${now} of 3`} role="img">
      {[1, 2, 3].map((n) => (
        <div key={n} className={n === 1 ? 'contents' : 'flex flex-1 items-center'}>
          {n > 1 && <div className={`step-line mx-2 ${now >= n ? 'completed' : ''}`} />}
          <div className={`step-indicator ${n < now ? 'completed' : n === now ? 'active' : 'pending'}`}>
            {n < now ? '✓' : n}
          </div>
        </div>
      ))}
    </div>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <h2 className="pixel-text mb-4 text-center text-lg text-green-400">{children}</h2>
);

const ErrorText = ({ children }: { children: string }) => (
  <p role="alert" id="join-error" className="mt-2 text-sm text-red-400">
    {children}
  </p>
);

export function JoinPage() {
  const navigate = useNavigate();
  const [saved] = useState(playerToken.get);
  const [step, setStep] = useState<Step>(saved ? 'returning' : 'code');
  const [confirming, setConfirming] = useState(false);
  const [code, setCode] = useState('');
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0].emoji);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  const go = (next: Step, problem: string | null = null) => {
    setStep(next);
    setError(problem);
  };

  async function findRoom(event: SubmitEvent) {
    event.preventDefault();
    if (code.length !== 6) {
      setError('Room code must be 6 characters');
      return;
    }
    setSearching(true);
    try {
      const found = await api<PublicRoom>(`/api/rooms/${code}`);
      if (found.status === 'completed') setError('This quest has already ended');
      else {
        setRoom(found);
        go('nickname');
      }
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setSearching(false);
    }
  }

  function chooseNickname(event: SubmitEvent) {
    event.preventDefault();
    if (nickname.trim()) go('avatar');
    else setError('Please enter a nickname');
  }

  async function join(event: SubmitEvent) {
    event.preventDefault();
    go('joining');
    const name = nickname.trim();
    const body: JoinRequest = { code, nickname: name, avatar, replaceToken: saved?.token };
    try {
      const joined = await api<JoinResult>('/api/join', { method: 'POST', body });
      playerToken.set({ token: joined.token, nickname: name, code: joined.code });
      await navigate('/lobby');
    } catch (failure) {
      const reason = failure instanceof Failure ? failure.code : null;
      if (reason === 'NICKNAME_TAKEN' || reason === 'INVALID_INPUT') go('nickname', messageOf(failure));
      else if (reason === 'OFFLINE') go('avatar', messageOf(failure));
      else go('code', messageOf(failure));
    }
  }

  const problem = error && <ErrorText>{error}</ErrorText>;
  const inputClass = `retro-input w-full rounded px-4 py-3 text-gray-100 ${error ? 'error shake' : ''}`;

  return (
    <main className="relative z-10 flex min-h-screen items-center justify-center p-4">
      <title>WebQuest Arena - Join the Quest!</title>
      <div className="w-full max-w-md">
        <div className="float-animation mb-8 text-center">
          <h1>
            <span className="pixel-title mb-2 block text-3xl text-green-400 sm:text-4xl">WEBQUEST</span>
            <span className="pixel-title block text-2xl text-yellow-400 sm:text-3xl">ARENA</span>
          </h1>
          <p className="mt-4 text-lg text-gray-400">Embark on your web development quest!</p>
        </div>

        <div className="retro-card pulse-glow rounded-lg p-6">
          {step !== 'returning' && <Steps now={STEP_NUMBER[step]} />}

          {step === 'returning' && saved && (
            <div className="space-y-4">
              <Heading>WELCOME BACK</Heading>
              <Button className="w-full px-6 py-3 text-xl" onClick={() => void navigate('/lobby')}>
                Continue as {saved.nickname}
              </Button>
              <Button color="slate" className="w-full px-6 py-3 text-lg" onClick={() => setConfirming(true)}>
                Join as a new player
              </Button>
            </div>
          )}

          {step === 'code' && (
            <form onSubmit={(event) => void findRoom(event)}>
              <Heading>
                <label htmlFor="code">ENTER ROOM CODE</label>
              </Heading>
              <div className="mb-4">
                <input
                  id="code"
                  className={`${inputClass} room-code-input`}
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                    setError(null);
                  }}
                  placeholder="XXXXXX"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-describedby="join-error"
                  autoFocus
                />
                {problem}
              </div>
              <Button type="submit" className="w-full px-6 py-3 text-xl" disabled={searching}>
                {searching ? 'SEARCHING...' : 'FIND QUEST'}
              </Button>
              <p className="mt-4 text-center text-sm text-gray-500">Ask your host for the 6-character room code</p>
            </form>
          )}

          {step === 'nickname' && room && (
            <form onSubmit={chooseNickname}>
              <div className="mb-4 rounded bg-slate-800/50 p-3 text-center">
                <p className="text-sm text-gray-400">Joining quest:</p>
                <p className="text-lg font-bold text-yellow-400">{room.name}</p>
                <div className="realm-preview mt-2">
                  {room.realms.map((realm) => (
                    <span key={realm} className="realm-badge" style={{ color: REALMS[realm].color }}>
                      {REALMS[realm].topic}
                    </span>
                  ))}
                </div>
              </div>
              <Heading>
                <label htmlFor="nickname">CHOOSE YOUR NAME</label>
              </Heading>
              <div className="mb-4">
                <input
                  id="nickname"
                  className={`${inputClass} text-center text-xl`}
                  value={nickname}
                  onChange={(event) => {
                    setNickname(event.target.value);
                    setError(null);
                  }}
                  placeholder="Enter nickname..."
                  maxLength={MAX_NICKNAME}
                  autoComplete="off"
                  aria-describedby="join-error"
                  autoFocus
                />
                <p className="mt-1 text-center text-sm text-gray-500">Max {MAX_NICKNAME} characters</p>
                {problem}
              </div>
              <div className="flex gap-3">
                <Button color="slate" className="px-4 py-3 text-lg" onClick={() => go('code')}>
                  BACK
                </Button>
                <Button type="submit" className="flex-1 px-6 py-3 text-xl">
                  NEXT
                </Button>
              </div>
            </form>
          )}

          {step === 'avatar' && (
            <form onSubmit={(event) => void join(event)}>
              <fieldset className="mb-6">
                <legend className="w-full">
                  <Heading>CHOOSE YOUR AVATAR</Heading>
                </legend>
                <div className="grid grid-cols-4 gap-3">
                  {AVATARS.map(({ emoji, name }) => (
                    <label
                      key={emoji}
                      title={name}
                      className={`avatar-option pixel-avatar pixel-avatar-lg has-focus-ring ${avatar === emoji ? 'selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="avatar"
                        className="sr-only"
                        aria-label={name}
                        checked={avatar === emoji}
                        onChange={() => setAvatar(emoji)}
                        autoFocus={avatar === emoji}
                      />
                      {emoji}
                    </label>
                  ))}
                </div>
              </fieldset>
              {problem}
              <div className="flex gap-3">
                <Button color="slate" className="px-4 py-3 text-lg" onClick={() => go('nickname')}>
                  BACK
                </Button>
                <Button type="submit" color="yellow" className="flex-1 px-6 py-3 text-xl">
                  JOIN QUEST!
                </Button>
              </div>
            </form>
          )}

          {step === 'joining' && (
            <div className="py-8 text-center" role="status">
              <div className="mb-4 animate-bounce text-4xl">{avatar}</div>
              <p className="text-xl text-green-400">Entering the arena...</p>
              <p className="mt-2 text-gray-500">Preparing your quest...</p>
            </div>
          )}
        </div>

        <div className="mt-6 text-center">
          <p className="text-gray-500">Are you the host?</p>
          <Link to="/host" className="text-green-400 underline hover:text-green-300">
            Go to Host Dashboard
          </Link>
        </div>
      </div>

      {confirming && saved && (
        <Confirm
          title="START OVER?"
          message={`${saved.nickname} can't be continued after you join as a new player. Results so far are kept for your teacher.`}
          action="Start over"
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            go('code');
          }}
        />
      )}
    </main>
  );
}
