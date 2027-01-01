// A whole class plays one game to the end.
// Usage: HOST_PIN=... node tests/load/load.ts [players=40] [url=http://localhost:3000]
import { io } from 'socket.io-client';
import type { PlayerStats } from '../../src/shared/contracts/api.ts';
import type { Replies, Reply, RequestName, RequestPayload } from '../../src/shared/contracts/events.ts';
import type { JoinResult, Session } from '../../src/shared/contracts/game.ts';
import type { Question } from '../../src/shared/contracts/question.ts';

const [count = '40', base = 'http://localhost:3000'] = process.argv.slice(2);
const pin = process.env.HOST_PIN;
if (!pin) throw new Error('Set HOST_PIN to the PIN the server printed.');

const MAX_P95_MS = 200;
const REPLY_TIMEOUT_MS = 10_000;
const times: number[] = [];
const problems: string[] = [];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function timed<T>(work: Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await work;
  times.push(performance.now() - start);
  return result;
}

let cookie = '';
async function http<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers = { 'content-type': 'application/json', cookie };
  const reply = await timed(fetch(base + path, { method, headers, body: JSON.stringify(body) }));
  if (!reply.ok) throw new Error(`${method} ${path}: ${reply.status} ${await reply.text()}`);
  cookie ||= reply.headers.get('set-cookie')?.split(';')[0] ?? '';
  return (reply.status === 204 ? undefined : await reply.json()) as T;
}

function connect(options: Parameters<typeof io>[1]) {
  const socket = io(base, { ...options, forceNew: true });
  socket.on('connect_error', (error) => problems.push(`Connection: ${error.message}`));
  return {
    socket,
    ask: async <E extends RequestName>(event: E, payload: RequestPayload<E>): Promise<Replies[E]> => {
      const reply = (await timed(socket.timeout(REPLY_TIMEOUT_MS).emitWithAck(event, payload))) as Reply<Replies[E]>;
      if (!reply.ok) throw new Error(`${event}: ${reply.error.message}`);
      return reply.data;
    },
  };
}

await http('/api/host/login', 'POST', { pin });
const bank = new Map((await http<Question[]>('/api/questions')).map((q) => [q.question + (q.code_snippet ?? ''), q]));
const settings = { enabledRealms: [1, 2, 3, 4, 5, 6, 7, 8, 9], timeLimit: 'question', showLeaderboard: true };
const { code } = await http<Session>('/api/host/sessions', 'POST', { name: 'Load test', settings });
const host = connect({ auth: { host: true }, extraHeaders: { cookie } });
await host.ask('host:watch', { code });

const students = await Promise.all(
  Array.from({ length: Number(count) }, async (_, i) => {
    const nickname = `Student ${i + 1}`;
    const { token } = await http<JoinResult>('/api/join', 'POST', { code, nickname, avatar: '🤖' });
    return { nickname, ...connect({ auth: { token } }) };
  }),
);
await host.ask('host:action', { code, action: 'start' });

/** Plays every question, about 70% right. Returns the score shown at the end. */
async function play({ ask }: (typeof students)[number]): Promise<number> {
  for (;;) {
    const state = await ask('play:next', {});
    if (state.phase === 'finished') return state.player.xp;
    if (!state.question) throw new Error(`No question in phase ${state.phase}`);
    await sleep(200 + Math.random() * 800);
    const { id, question, code_snippet } = state.question;
    const right = bank.get(question + (code_snippet ?? ''))?.correct_answer;
    if (right === undefined) throw new Error(`Not in the bank: ${question}`);
    await ask('play:answer', { questionId: id, answer: Math.random() < 0.7 ? right : 'wrong' });
  }
}

const started = performance.now();
const scores = new Map<string, number>();
await Promise.all(
  students.map(async (student) => {
    try {
      scores.set(student.nickname, await play(student));
    } catch (error) {
      problems.push(`${student.nickname}: ${String(error)}`);
    }
  }),
);
const seconds = Math.round((performance.now() - started) / 1000);

const saved = await http<PlayerStats[]>(`/api/analytics/sessions/${code}/players`);
for (const { nickname, xp, status } of saved) {
  if (status !== 'finished') problems.push(`${nickname} did not finish`);
  if (scores.get(nickname) !== xp) problems.push(`${nickname} saw ${scores.get(nickname) ?? 'no score'}, the server has ${xp}`);
}
if (saved.length !== students.length) problems.push(`${saved.length} of ${students.length} students are in the results`);

times.sort((a, b) => a - b);
const percentile = (p: number) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * p))]);
const p95 = percentile(0.95);
if (p95 > MAX_P95_MS) problems.push(`95% of replies took up to ${p95} ms, over ${MAX_P95_MS} ms`);

for (const { socket } of [host, ...students]) socket.close();
await http(`/api/host/sessions/${code}`, 'DELETE');

console.log(`${students.length} students finished in ${seconds} s with ${times.length} requests.`);
console.log(`Reply times: half within ${percentile(0.5)} ms, 95% within ${p95} ms, slowest ${percentile(1)} ms.`);
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n${problems.slice(0, 20).join('\n')}`);
  process.exitCode = 1;
}
