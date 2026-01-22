# WebQuest Arena

A fully local, gamified assessment platform for testing web development fundamentals through an RPG-style quest adventure.

## Purpose

This project is made for testing the capability of Ralph Loop, an autonomous AI agent workflow. For more information about Ralph Loop, see: https://www.aihero.dev/getting-started-with-ralph

## Ralph Loop Scripts

This project includes two bash scripts for running Claude in autonomous agent mode:

### `ralph-ounce.sh`

A single-iteration script that runs Claude once to complete one task from the PRD.

```bash
./ralph-ounce.sh
```

Claude will:
1. Read the PRD and progress file
2. Find the next incomplete task and implement it
3. Commit changes
4. Update progress.txt with what was done

### `afk-ralph.sh`

A looping script that runs Claude autonomously for multiple iterations until the PRD is complete.

```bash
./afk-ralph.sh <iterations>
```

Example: `./afk-ralph.sh 10` will run up to 10 iterations.

Claude will loop through tasks, and the script will exit early if Claude outputs `<promise>COMPLETE</promise>` indicating the PRD is finished.

## Tech Stack

- **Backend**: Node.js with Express
- **Database**: SQLite (better-sqlite3)
- **Real-time**: Socket.IO
- **Frontend**: Static files served from `/public`

## Getting Started

```bash
# Install dependencies
npm install

# Initialize the database
npm run db:init

# Seed with sample data
npm run db:seed

# Start the server
npm start

# Or run in development mode with hot reload
npm run dev
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Start the production server |
| `npm run dev` | Start with nodemon for development |
| `npm run db:init` | Initialize the database |
| `npm run db:seed` | Seed the database |
| `npm run db:reset` | Reset and reseed the database |
| `npm run test:load` | Run load tests |

## License

MIT
