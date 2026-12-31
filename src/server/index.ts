import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { config } from './config.ts';
import { openDb } from './db/open.ts';
import { createGameService } from './game/GameService.ts';
import { createHostAuth } from './http/hostAuth.ts';
import { lanAddresses } from './lanAddresses.ts';
import { createSockets } from './sockets/sockets.ts';

const { port, dbPath, hostPin, publicUrl } = config;
const now = () => Date.now();
const db = openDb(dbPath);
const game = createGameService(db, { now, random: Math.random });
const hostAuth = createHostAuth(db, { pin: hostPin, now });
const sockets = createSockets({ game, hostAuth });
const clientDir = fileURLToPath(new URL('../../dist/client', import.meta.url));
const addresses = lanAddresses(networkInterfaces()).map((ip) => `http://${ip}:${port}`);
const server = createServer(createApp({ db, game, hostAuth, clientDir, addresses, publicUrl, notify: sockets.notify }));
sockets.attach(server);

server.on('error', (error: NodeJS.ErrnoException) => {
  const busy = error.code === 'EADDRINUSE';
  console.error(busy ? `Port ${port} is already in use. Close the other program, or set PORT to another number.` : error);
  process.exit(1);
});

server.listen(port, () => {
  // Only once the port is ours: another server on it could still be running a game from the same file.
  const paused = game.recoverAfterRestart();
  const local = addresses.length ? addresses : [`http://localhost:${port} (no network found)`];
  const student = publicUrl ? [publicUrl] : local;
  const lines = [
    'WebQuest Arena is running.',
    '',
    `Students open:  ${student.join('\n                ')}`,
    `Host opens:     ${publicUrl ?? `http://localhost:${port}`}/host`,
    `Host PIN:       ${hostAuth.pin}`,
  ];
  if (paused > 0) lines.push('', `${paused} unfinished game(s) are paused. Resume them from the host page.`);
  if (!existsSync(join(clientDir, 'index.html'))) lines.push('', 'The pages are not built yet. Run: npm run build');
  console.log(lines.join('\n'));
});

const STOP_WAIT_MS = 1500;
let stopping = false;
async function stop() {
  const finish = () => {
    db.close();
    process.exit(0);
  };
  if (stopping) finish();
  stopping = true;
  // A phone that has gone quiet would hold the server open. Everything is already saved.
  setTimeout(finish, STOP_WAIT_MS);
  await sockets.close();
  finish();
}
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
