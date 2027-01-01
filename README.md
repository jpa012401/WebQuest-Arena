# WebQuest Arena

A live web-development quiz for the classroom, played as a retro quest. One laptop runs the game, and
students join from their own phones or laptops on the same Wi-Fi. No internet is needed during class.

- Nine realms, from HTML basics to design patterns and web security, with 108 questions of nine types
- XP, streaks, badges, hints and power-ups, plus a review with explanations at the end
- A host page to run the game live, edit the questions, and see what the class got wrong

## Install

You need [Node.js](https://nodejs.org) 22.18 or newer. Do this once, with internet:

```bash
npm ci
npm run build
```

## Run a class

1. Connect the laptop and the students' devices to the same Wi-Fi.
2. Run `npm start`. It prints the address for students, the address for you, and your **host PIN**.
3. If the computer asks whether to allow incoming connections, choose **Allow**. Otherwise students can't connect.
4. Open the host address, enter the PIN, and create a session.
5. Students open the student address and enter the six-character room code. Press **Start game** when they are in.

Students can refresh, lose Wi-Fi or lock their phone and carry on where they were. If the laptop itself
restarts, run `npm start` again: the game waits, paused, until you resume it.

**Students can't open the page?** Try the next address if several are printed. Some school networks stop
devices from reaching each other; a phone hotspot usually gets around that.

## Settings

Set these before `npm start`, for example `PORT=8080 npm start`.

| Name | Default | What it does |
|---|---|---|
| `PORT` | `3000` | The port in the address |
| `HOST_PIN` | made on the first start, then kept | Your PIN. Setting another one logs every host out |
| `DB_PATH` | `data/webquest.db` | Where everything is saved |
| `PUBLIC_URL` | not set | The `https://` address, only when the game is hosted behind a Cloudflare Tunnel |

To host it online instead of on a laptop, follow [docs/guides/deploy.md](docs/guides/deploy.md).

## Back up

Questions, sessions and results are all in the `data` folder. Stop the server, then copy the folder.

## Commands

| Command | What it does |
|---|---|
| `npm start` | Run the built game |
| `npm run build` | Build the pages. Needed after any change to them |
| `npm run dev` | Development: pages on http://localhost:5173, reloading as you edit |
| `npm run db:seed` | Put the original 108 questions back, undoing any edits to them. Questions you added and all results stay |
| `npm run typecheck`, `npm run lint`, `npm test` | Checks |
| `npm run test:e2e` | Full games in Chromium and WebKit. Run `npx playwright install chromium webkit` once |
| `HOST_PIN=... npm run test:load` | 40 students against a running server |

Working on the code? Start with [AGENTS.md](AGENTS.md).

The first version was an experiment with the [Ralph Loop](https://www.aihero.dev/getting-started-with-ralph).
It is still in the git history.

## License

MIT
