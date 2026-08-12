# CombatReader

AI-powered WarcraftLogs combat analysis. Paste a report, and CombatReader compares
your parse to the top-1% of WarcraftLogs runs, simulates gear upgrades via RaidBots
(SimulationCraft), and has an AI coach produce prioritized, actionable feedback.

## Architecture

| Layer | Stack |
|-------|-------|
| Hosting | Firebase Hosting (React SPA) |
| Frontend | React 18 + TypeScript + Vite + MUI v6 + Recharts |
| Backend | Firebase Cloud Functions (Gen 2, Node 20) — `analyzeCombat` callable |
| Data | Firestore (analysis runs, private to owner) |
| Auth | Firebase Auth (email + anonymous guest) |
| Secrets | Secret Manager / `firebase functions:config` |

Flow: report URL → Cloud Function fetches fights/rankings from WarcraftLogs API v2
(client-credentials) → submits the player's SimC to RaidBots (poll → retrieve upgrades)
→ aggregates actual percentiles + top-1% benchmarks + sim upgrades into a prompt →
pluggable LLM (OpenAI default, Anthropic switchable) returns prioritized feedback →
stored + rendered in the MUI dashboard.

## Local development

```bash
# install
npm --prefix functions install
npm --prefix web install

# typecheck + test
npm --prefix functions run test      # tsc + vitest (13 tests)
npm --prefix web run test            # vitest smoke test
npm --prefix web run build           # tsc + vite build -> web/dist

# emulators
firebase emulators:start
```

Web env: copy `web/.env.example` to `web/.env` and fill `VITE_FIREBASE_*`.

## Configure secrets (backend)

```bash
firebase functions:config:set \
  warcraftlogs.client_id="..." warcraftlogs.client_secret="..." \
  raidbots.api_key="..." \
  ai.provider="openai" openai.api_key="..." ai.model="gpt-4o"
```

Alternatively export as env vars (`WL_CLIENT_ID`, `WL_CLIENT_SECRET`, `RAIDBOTS_API_KEY`,
`AI_PROVIDER`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `AI_MODEL`) — both are read by
`functions/src/config/secrets.ts`. For production, prefer Secret Manager.

WarcraftLogs API v2: create an app at warcraftlogs.com → get client_id/secret (public
reports only; private reports need an OAuth consent screen — out of scope for v1).

## Deploy

```bash
firebase deploy
```

This deploys Hosting (`web/dist`), Functions (`analyzeCombat`, `healthCheck`), Firestore
rules/indexes. After first deploy, set the callable region to match `functionsRegion`
(`us-central1` by default) in `web/src/firebase/config.ts`.

## Notes

- `analyzeCombat` requires an authenticated user (anonymous counts) and persists a
  `pending` record, then `complete`/`error`.
- RaidBots sims can take minutes; the function has a 540s timeout.
- Production hardening still recommended: rate limiting on the callable, caching of
  WarcraftLogs rankings, and code-splitting the web bundle (currently ~1 MB).
