# Fantasy Rankings Hub

A small web app for a fantasy football friend group: a shared Base Ranking
pulled from FantasyPros/Underdog exports, everyone's own personal rankings,
a Group Consensus view (average of everyone's board, with movement vs.
Base), and an Individual view to see any one friend's board.

See [`PROJECT_PLAN.md`](./PROJECT_PLAN.md) for the full design rationale,
data model, and hosting plan.

## Tech stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS
- Prisma ORM 7 (rust-free client) + PostgreSQL
- Auth.js (NextAuth v5) — simple username/password, no OAuth
- dnd-kit for drag-and-drop ranking edits
- papaparse for CSV import/export

## Local setup

### 1. Install dependencies

```bash
npm install
```

### 2. Set up a Postgres database

Any Postgres works for local dev. For hosting, use
[Neon](https://neon.tech) — its free tier scales to zero after a few
minutes of inactivity and auto-wakes in under a second on the next
request, which suits a friend project that gets bursts of activity (draft
week) followed by long quiet stretches. Supabase's free tier pauses the
whole project after 7 days idle and needs a manual dashboard restart to
come back — a worse fit here, and its bundled auth/storage/realtime
features go unused since we already built our own auth. A local Postgres
(e.g. via `brew install postgresql` or Docker) also works fine for local
dev only.

Copy `.env.example` to `.env` and fill in your real connection string and a
random `AUTH_SECRET`:

```bash
cp .env.example .env
# then edit .env
```

Generate a secret with:

```bash
openssl rand -base64 32
```

### 3. Create the database schema

For local development, the fastest option is:

```bash
npm run db:push
```

Once you're ready to deploy and want a real migration history (recommended
before hosting this anywhere shared), use:

```bash
npm run db:migrate
```

### 4. Seed the base rankings

The repo includes 3 real ranking export CSVs at the project root:

- `HPPR_Including_Yahoo.csv` — FantasyPros Half-PPR consensus
- `PPR_Including_ESPN_and_Sleeper.csv` — FantasyPros PPR consensus
- `rankings-....csv` — a raw Underdog ADP/player-pool export

Running the seed script parses all three, creates canonical `players`
records (de-duplicated by normalized name across sources), stores each
source's ranking, and promotes the FantasyPros consensus rank as the Base
Ranking for each format (Underdog is kept as a comparison-only source —
see `PROJECT_PLAN.md` §8 for why):

```bash
npm run db:seed
```

### 5. Run the app

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000), sign up with any
username/password (no invite code needed — see `PROJECT_PLAN.md` §2), and
start ranking.

## Useful scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Sync the Prisma schema to the DB without a migration file (fast local iteration) |
| `npm run db:migrate` | Create + apply a versioned migration (use before deploying) |
| `npm run db:seed` | Re-run the CSV importers |
| `npm run db:studio` | Open Prisma Studio to browse the DB |

## Project structure

```
prisma/
  schema.prisma          Data model (players, rankings, users, groups...)
  seed.ts                Imports the 3 CSVs via the importer adapters
src/
  auth.ts                Auth.js config (Credentials provider, JWT sessions)
  lib/
    prisma.ts            Prisma client singleton (pg driver adapter)
    rankings.ts           Base/consensus/individual ranking queries
    importers/            FantasyPros + Underdog CSV parsing adapters
  actions/                Server Actions (sign up, log in, save rankings)
  components/             NavBar, rankings table, drag-and-drop editor
  app/
    login/, signup/       Auth pages
    rankings/
      base/                Read-only Base Rankings
      consensus/           Group Consensus (avg rank + delta vs. Base)
      players/[username]/  One friend's board
      mine/                Your editable board (drag-and-drop + CSV export)
```

## Known limitations (v1)

- No self-serve "forgot password" — an admin resets it directly in the DB
  (see `PROJECT_PLAN.md` §4 for the reasoning).
- Player name matching across sources is exact-normalized-name only, not
  true fuzzy matching — good enough for a few hundred fantasy-relevant
  players, but a deep bench player with very different name formatting
  between sources could end up as two records.
- The drag-and-drop editor renders the full list (up to ~600 players for
  PPR) without virtualization — fine for reordering nearby players, a bit
  heavy for dragging across hundreds of rows at once.
