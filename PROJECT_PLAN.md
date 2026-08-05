# Fantasy Rankings Hub — Project Plan

> **Status:** Initial scaffold is built — Next.js + Prisma + Postgres project
> with working sign up/login, a CSV importer for the 3 provided rankings
> files, and all 4 core views (Base, Consensus, Individual, My Rankings with
> drag-and-drop + CSV export). See [`README.md`](./README.md) for how to run
> it locally. This doc remains the design reference; update it as decisions
> change.

A web app where a group of friends can compare fantasy football rankings: a
"base" ranking pulled from external sources (Underdog, Yahoo, etc.), each
friend's personalized ranking derived from that base, a consensus/group view
showing how the group collectively ranks players (and how that differs from
base), and an individual view to inspect any one person's board.

---

## 1. Core Concepts & Data Model

Getting the data model right early avoids painful migrations later. Here's
the mental model:

- **Player** — a canonical player record (name, position, team, bye week,
  etc.) that every ranking (source or personal) points to.
- **Source** — an external rankings provider (Underdog, Yahoo, ESPN, "My
  Base Ranking", etc.).
- **SourceRanking** — one row per (source, player, ranking set): the rank
  a given source assigned a player, for a given format/season.
- **BaseRanking** — the aggregated/derived "official" ranking your group
  treats as ground truth. This can be computed (e.g. weighted average of
  sources) or hand-curated by you. Store it as its own ranking set so it's
  stable even if source data changes later.
- **User** — a friend with an account.
- **Group** (aka "League" or "Pod") — the friend group sharing a set of
  rankings. Supports multiple friend groups down the line without a
  redesign.
- **UserRanking** — one row per (user, player, ranking set): a friend's
  personal rank for a player. Starts as a copy of the Base Ranking, then
  the user reorders it.
- **RankingSet** — metadata tying everything together: season, scoring
  format (PPR / Half-PPR / Standard), ranking type (redraft, dynasty,
  rookie), and draft-vs-in-season status. Every SourceRanking, BaseRanking,
  and UserRanking belongs to a RankingSet so you can support multiple
  formats/seasons without collisions.

### Suggested Postgres Schema (simplified)

```sql
CREATE TABLE players (
  id            SERIAL PRIMARY KEY,
  full_name     TEXT NOT NULL,        -- for DST, this is the team name, e.g. "Las Vegas Raiders"
  position      TEXT NOT NULL,        -- QB, RB, WR, TE, K, DST
  nfl_team      TEXT,
  bye_week      SMALLINT,
  external_ids  JSONB DEFAULT '{}',   -- {"yahoo": "...", "underdog": "<Underdog playerId UUID>"}
  created_at    TIMESTAMPTZ DEFAULT now(),
  updated_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE ranking_sets (
  id            SERIAL PRIMARY KEY,
  season        SMALLINT NOT NULL,
  format        TEXT NOT NULL,        -- ppr, half_ppr, standard
  ranking_type  TEXT NOT NULL,        -- redraft, dynasty, rookie
  label         TEXT NOT NULL,        -- "2026 PPR Redraft"
  created_at    TIMESTAMPTZ DEFAULT now(),
  UNIQUE (season, format, ranking_type)
);

CREATE TABLE sources (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL UNIQUE, -- "Underdog", "Yahoo", "Base"
  kind          TEXT NOT NULL         -- external, base, consensus
);

CREATE TABLE source_rankings (
  id              SERIAL PRIMARY KEY,
  source_id       INTEGER REFERENCES sources(id),
  ranking_set_id  INTEGER REFERENCES ranking_sets(id),
  player_id       INTEGER REFERENCES players(id),
  rank            INTEGER NOT NULL,
  raw             JSONB DEFAULT '{}',   -- per-site breakdown, e.g. {"ESPN":2,"Sleeper":3,"ADP":"2.0"}
  imported_at     TIMESTAMPTZ DEFAULT now(),
  UNIQUE (source_id, ranking_set_id, player_id)
);

CREATE TABLE base_rankings (
  id              SERIAL PRIMARY KEY,
  ranking_set_id  INTEGER REFERENCES ranking_sets(id),
  player_id       INTEGER REFERENCES players(id),
  rank            INTEGER NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (ranking_set_id, player_id)
);

CREATE TABLE groups (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  invite_code   TEXT UNIQUE,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE users (
  id             SERIAL PRIMARY KEY,
  username       TEXT UNIQUE NOT NULL,  -- simple handle, e.g. "mike" — no email required
  display_name   TEXT NOT NULL,
  password_hash  TEXT NOT NULL,         -- bcrypt/argon2 hash, never store plaintext
  created_at     TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE group_members (
  group_id  INTEGER REFERENCES groups(id),
  user_id   INTEGER REFERENCES users(id),
  role      TEXT DEFAULT 'member',    -- admin, member
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE user_rankings (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER REFERENCES users(id),
  group_id        INTEGER REFERENCES groups(id),
  ranking_set_id  INTEGER REFERENCES ranking_sets(id),
  player_id       INTEGER REFERENCES players(id),
  rank            INTEGER NOT NULL,
  updated_at      TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, group_id, ranking_set_id, player_id)
);
```

The **consensus/group view** is *derived*, not stored: average each
player's rank across all `user_rankings` rows for a group + ranking set,
then re-sort. Consider a materialized view or a scheduled job that
recomputes it and caches the result (`group_consensus_rankings` table) so
the UI doesn't recompute on every page load once groups get large.

```sql
CREATE MATERIALIZED VIEW group_consensus_rankings AS
SELECT
  group_id,
  ranking_set_id,
  player_id,
  AVG(rank)::NUMERIC(6,2) AS avg_rank,
  COUNT(*) AS voter_count
FROM user_rankings
GROUP BY group_id, ranking_set_id, player_id;
```

Rank deltas ("rose 4 spots vs base") are just:
`base_rankings.rank - consensus.rank` (positive = player rose).

---

## 2. Core Features / Views

1. **Base Rankings view** — read-only "official" board pulled/aggregated
   from Underdog, Yahoo, and any other sources you configure. Supports
   filtering by position, format, ranking type.
2. **Group Consensus view** — average of every friend's personal rankings
   in the group, sorted, with a movement indicator per player (▲/▼ and
   number of spots) relative to Base. Should also show voter count (how
   many friends have submitted rankings) and maybe a "spread" (min/max
   rank across friends) to highlight controversial players.
3. **Individual view** — pick a friend from the group, see their full
   board, and optionally show their delta vs. Base or vs. Consensus too.
4. **My Rankings (edit) view** — drag-and-drop reorder of players
   (seeded from Base the first time), autosave or explicit "Save," and
   "Export to CSV" button.
5. **Admin / Data Ingestion** (you) — upload/import rankings from
   Underdog and Yahoo (see §3), manage which sources feed the Base
   ranking and how they're weighted, create new Ranking Sets each season.
6. **Auth & Groups** — fully open, self-serve sign up/sign in: a friend
   visits the hosted URL, picks a username + password, and they're in —
   no invite code needed for v1 (the URL itself is only ever shared with
   friends, and the schema still supports invite-code-gated multi-group
   later if you ever need it). New accounts auto-join the single default
   friend group. Just needs to be enough for a friend to log back in
   later and pick up editing their rankings where they left off — not
   bank-grade auth.

### Nice-to-haves for later
- Historical snapshots (see how rankings shifted week to week).
- Per-player notes/comments/tiering (draw tier breaks, not just ordinal rank).
- Mock draft / draft-day mode that highlights your live board.
- Push/email notification when someone updates the source rankings.
- Positional rank in addition to overall rank.

---

## 3. Data Ingestion Notes (based on the sample files you provided)

You dropped in 3 real CSVs — worth basing the importer design on their
actual shapes rather than assuming a single generic format. Here's what
they look like and what that means for the plan:

### 3.1 File shapes observed

**`HPPR_Including_Yahoo.csv`** (341 rows) and
**`PPR_Including_ESPN_and_Sleeper.csv`** (592 rows) — these are
**FantasyPros-style wide consensus exports**, not a single platform's
proprietary rankings. Columns:

```
Rank, Player (Bye), POS, <Site1>, <Site2>, ..., AVG, Real-Time
```

- One is a Half-PPR consensus configured to include Yahoo among the
  contributing sites; the other is a PPR consensus including ESPN/Sleeper.
  So really each file = "a custom multi-expert consensus, for one scoring
  format." Both files' final `Rank` column is already a usable ranking on
  its own — a great candidate to seed `base_rankings` directly per format,
  while still storing the raw per-site numbers in `source_rankings.raw`
  for future drill-down (e.g. "here's what ESPN vs. Sleeper each thought").
- `Player (Bye)` is a single string like `"Bijan Robinson   ATL (11)"`
  (name, 2+ spaces, team code, bye in parens) — needs a parser, e.g.:
  `/^(.+?)\s{2,}([A-Z]{2,3})\s\((\d+)\)$/`.
- Defenses break that pattern: `"Las Vegas Raiders DST   (13)"` has no
  separate person name — team name *is* the player name. Handle
  `POS` starting with `DST` as a special case (`full_name` = team name,
  no distinct "team code" token to extract the same way).
- `POS` combines position + positional rank, e.g. `RB1`, `WR2`, `DST24` —
  parse with `/^([A-Z]+)(\d+)$/` to get `position` and `position_rank`.
- Missing per-site values are the literal string `—` (em dash), not
  blank — treat as `NULL`, not `0`.

**The Underdog file** (`rankings-*.csv`, 1448 rows) — a raw **Underdog
player-pool/ADP export**, not an expert-ranking export:

```
id, playerId, firstName, lastName, adp, projectedPoints, salary,
positionRank, slotName, teamName, lineupStatus, byeWeek
```

- Already has clean separate `firstName`/`lastName`/`teamName`/`byeWeek`
  fields — no regex parsing needed, and `playerId` (Underdog's own UUID)
  is a perfect value to store in `players.external_ids.underdog` for
  future re-imports/matching.
- There's no explicit "rank" column. `adp` is round.pick notation
  (`"1.1"`, `"2.0"`, `"11.6"`) which is ambiguous to convert to a single
  number without knowing league size — but the **rows are already sorted
  by ADP ascending**, so the simplest, correct approach is to derive
  `rank = row index + 1` at import time rather than parsing the ADP
  string mathematically. Keep the raw `adp` string in
  `source_rankings.raw` for display ("ADP: 2.0") even though `rank` is
  what drives comparisons.
- `positionRank` (e.g. `"RB2"`) parses the same way as the FantasyPros
  `POS` column above.
- `salary` is Underdog-specific (best ball salary-cap drafts) — not
  needed for rankings, but harmless to keep in `raw` if you ever want a
  "value vs. rank" view later.

### 3.2 Importer design

Given the two genuinely different shapes above, don't build one "generic
CSV mapper" UI for MVP — build two concrete **importer adapters** (same
interface, different parsing logic), which is cheaper to ship and still
respects Open/Closed: adding a 3rd shape later (e.g. a straight
Yahoo OAuth pull) means adding a new adapter, not touching the other two.

```
interface RankingImportAdapter {
  sourceName: string;               // "FantasyPros Consensus", "Underdog ADP"
  parse(fileContents: string): NormalizedRankingRow[];
}

type NormalizedRankingRow = {
  firstName: string;
  lastName: string;
  team: string | null;
  byeWeek: number | null;
  position: string;                 // QB, RB, WR, TE, K, DST
  rank: number;
  raw: Record<string, unknown>;     // everything else, kept for drill-down
};
```

- `FantasyProsWideAdapter` — handles the `Player (Bye)` + `POS` parsing,
  em-dash-as-null, DST special case, and per-site columns → `raw`.
- `UnderdogAdpAdapter` — handles direct fields + row-index-as-rank.
- Both adapters resolve/create `players` rows using fuzzy name + team
  matching (e.g. `pg_trgm` in Postgres or the `fuzzysort` JS library) so
  "Jr."/suffix/team-abbreviation differences between sources don't create
  duplicate player records.
- Import flow: admin picks a file → picks which adapter/ranking_set it
  maps to → preview parsed rows (catch obvious mismatches before writing)
  → commit to `source_rankings` (and optionally promote to
  `base_rankings` if it's the format's designated base source).
- **Yahoo's official Fantasy API** (OAuth2) is available if you want a
  live pull later instead of manual FantasyPros exports — not needed for
  v1 since the FantasyPros consensus file already covers "Yahoo as one of
  the inputs."

---

## 4. Tech Stack Recommendation

| Layer | Recommendation | Why |
|---|---|---|
| Frontend | **Next.js 15 (App Router) + React + TypeScript** | Single deployable for FE+BE, great Vercel hosting story, huge ecosystem |
| Styling | **Tailwind CSS** + a component kit (shadcn/ui) | Fast to build clean UI, easy drag-and-drop styling |
| Drag & drop | **dnd-kit** | Modern, accessible, actively maintained reordering library |
| API layer | **tRPC** (or Next.js Route Handlers if you prefer plain REST) | End-to-end type safety between FE/BE without hand-written API contracts |
| ORM | **Prisma** | Type-safe schema/migrations against Postgres, easy to model the tables above |
| Database | **PostgreSQL** | Relational integrity for rankings/players; great for aggregate queries (AVG rank, etc.) |
| Auth | **Auth.js (NextAuth) Credentials provider** — plain username + password | No OAuth app registration needed; just enough to log back in and re-edit rankings, which is all this needs |
| CSV export | **papaparse** (client) or **csv-stringify** (server) | Straightforward CSV generation |
| Hosting (app) | **Vercel** | Native Next.js support, zero-config CI/CD from GitHub |
| Hosting (DB) | **Neon** (managed Postgres, free tier scales to zero and auto-wakes in <1s) | Don't want to manage your own Postgres box; unlike Supabase's free tier (pauses the whole project after 7 days idle, manual restart to recover), Neon suits a friend app with bursty, intermittent usage — and we don't need Supabase's bundled auth/storage since Auth.js already covers login |
| Background jobs (optional) | **Vercel Cron** or a small **Inngest**/**Trigger.dev** job for recomputing consensus rankings & CSV imports | Keep heavy aggregation off the request path as data grows |
| Monitoring/Errors | **Sentry** (free tier fine for a friend project) | Catch issues early |

**On auth:** username + password via Auth.js's Credentials provider,
passwords hashed with `bcrypt` (or `argon2`), sessions via a signed
JWT/cookie. You (the admin) create each friend's initial account — or add
a simple "sign up with invite code" form — and there's no self-serve
"forgot password" flow for v1 (email delivery isn't worth the setup for a
handful of friends); you can just reset a password directly in the DB if
someone forgets. This can always be upgraded to OAuth or magic links
later without touching the rest of the schema.

This is a "boring, well-trodden path" stack chosen for speed of building
solo/small-team and cheap/free hosting — you can ship an MVP in a couple
of weekends without fighting infra.

### Alternative if you'd rather split FE/BE
If you prefer a separate API service (e.g. you want to reuse the backend
for a mobile app later): **FastAPI (Python) or Express/Fastify (Node)** +
**SQLAlchemy/Prisma** + Postgres, with a separate **React (Vite)**
frontend, deployed as two services (e.g. Render/Railway for API,
Vercel/Netlify for frontend). More moving parts, not necessary for v1.

---

## 5. Architecture Overview

```mermaid
flowchart TD
    subgraph Ingestion
        UD[Underdog CSV export] --> IMP[Admin Import Tool]
        YH[Yahoo API / CSV] --> IMP
        IMP --> SR[(source_rankings)]
        SR --> BR[(base_rankings\ncomputed/curated)]
    end

    subgraph App["Next.js App (Vercel)"]
        UI[React UI: Base / Consensus / Individual / My Rankings]
        API[tRPC API Routes]
        UI <--> API
    end

    API --> DB[(PostgreSQL - Neon)]
    BR --> DB
    DB --> CONS[Consensus view\n(materialized/aggregated)]
    API --> CONS

    Auth[Auth.js / Clerk] --> UI
    UI -->|CSV export| Download[Downloaded .csv file]
```

---

## 6. Build Roadmap (Phased)

**Phase 0 — Project setup**
- Init Next.js + TypeScript + Tailwind + Prisma repo.
- Provision Postgres (Neon), wire up Prisma schema & migrations.
- Set up Auth.js with the Credentials provider (username + password).

**Phase 1 — Players & Base Rankings**
- Seed `players` table (use a public player list, e.g. Sleeper's free
  players API, to bootstrap names/teams/positions; or bootstrap directly
  from the provided CSVs since they already cover 300-1400+ players).
- Build the two concrete importer adapters described in §3.2
  (`FantasyProsWideAdapter`, `UnderdogAdpAdapter`) and an admin upload
  flow that previews parsed rows before committing.
- Import the 3 provided files as your first `ranking_sets`
  (`2026 half_ppr redraft`, `2026 ppr redraft`) + `source_rankings`.
- Decide + implement how `base_rankings` gets populated per format (see
  Open Decisions in §8) — simplest v1: promote the FantasyPros `Rank`
  column directly as base, with Underdog kept as a comparison source.
- Read-only Base Rankings page (filter by position/format).

**Phase 2 — Auth & Groups**
- Open sign-up (username + password) / sign-in, no invite code required.
- New accounts auto-join the single default friend group.

**Phase 3 — Personal Rankings**
- "My Rankings" page: seed from Base on first visit, drag-and-drop
  reorder (dnd-kit), save (autosave + explicit Save button).
- CSV export of personal rankings.

**Phase 4 — Consensus & Individual Views**
- Aggregate query (or materialized view) for group consensus.
- Consensus page: table with rank, avg rank, delta vs Base, voter count.
- Individual view: select a friend, view their board + deltas.

**Phase 5 — Polish**
- Responsive/mobile layout, loading/empty states, tiers or position
  badges, sortable/filterable tables.
- Error monitoring (Sentry), basic analytics (Vercel Analytics/Plausible).

**Phase 6 — Nice-to-haves**
- Historical snapshots, weekly diffing, tiering, comments, Yahoo OAuth
  live sync, notifications.

---

## 7. Hosting / Deployment Steps

1. **Push code to GitHub** — create a repo, commit the Next.js app.
2. **Provision the database**
   - Create a free **Neon** Postgres project (see §4 for why Neon over
     Supabase here).
   - Copy the connection string into `DATABASE_URL`.
   - Run `npx prisma migrate deploy` against it (or `db push` during early dev).
3. **Set up Auth**
   - No OAuth app registration needed — just generate a strong random
     `AUTH_SECRET` (used to sign session cookies/JWTs) and add it as an
     environment variable.
   - Create your own account (and your friends' accounts, or an invite
     code sign-up flow) once the app is live.
4. **Deploy to Vercel**
   - Import the GitHub repo into Vercel.
   - Add all environment variables (`DATABASE_URL`, auth secrets, etc.)
     in the Vercel project settings.
   - Vercel auto-builds & deploys on every push to `main`; PRs get
     preview deployments for free.
5. **Custom domain (optional)** — buy a domain (Namecheap/Cloudflare),
   point it at Vercel via the DNS instructions Vercel provides.
6. **Seed production data** — run your player-seed script and initial
   CSV imports against the production database (via a one-off script or
   an admin-only page, gated behind your own auth).
7. **Set up monitoring** — add Sentry DSN as an env var; optionally wire
   up Vercel Cron for periodic consensus-recompute or reminder emails.
8. **Backups** — Neon's free tier includes a ~6 hour point-in-time restore
   window by default; verify this is enough or upgrade if you want longer
   retention.

### Estimated cost for a friend-group-sized app
- Vercel Hobby: free
- Neon free tier: free (0.5 GB storage, ~100 compute-hours/month — plenty
  for a few hundred users/rows)
- Domain: ~$10-15/year (optional)
- Total: effectively **$0-15/year** until you outgrow free tiers.

---

## 8. Decisions Made

- **Consensus math: average** rank across friends' `user_rankings`
  (simple, derived at query time — easy to switch to median later since
  nothing is stored pre-aggregated other than an optional cache).
- **Base Ranking source**: the FantasyPros consensus `Rank` column per
  format (already a multi-expert average), with **Underdog ADP kept as a
  separate comparison source** rather than blended in, since ADP reflects
  draft behavior/popularity more than pure expert opinion. Individual
  players can be hand-overridden in `base_rankings` later without
  changing the pipeline.
- **Sign-up: fully open, no invite code.** Anyone with the hosted URL can
  create a username/password account; new accounts auto-join the single
  default friend group. Invite-code-gated multi-group support stays
  available in the schema for later, just unused for v1.
- **Version control**: skipping git/GitHub setup for now — scaffolding
  as plain files first.

### Still open / low-stakes, decide later if it comes up
- Single friend group vs. enabling multi-group/multi-league UI (schema
  already supports multi-group at no extra cost).
- Redraft-only for v1, or also support dynasty/rookie ranking sets
  (schema supports it via `ranking_sets`, just more admin UI work).
