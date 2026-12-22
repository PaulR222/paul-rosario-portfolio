# Augusta ranked rounds

## Local preview

Run `pnpm golf:local` from the repository root and open `http://127.0.0.1:3100/golf/`. This server serves only the game, its navigation assets and its API. It runs the migration against a persistent PGlite database in the ignored `work/augusta-pg` directory. Use one server per directory. Test accounts stay in this workspace. A personal Cloud preview requires access to the private preview as well as a game account. Use a unique test password.

Guest practice uses the existing device scorecard. Ranked play requires an online connection. The browser stores a per-player snapshot for resuming the last local hole. The server supplies the authoritative card across browsers. Sign out on shared devices. Session cookies are HTTP-only and expire after 30 days. Public usernames are unique ignoring case. Password recovery and identity providers have yet to be added.

## Scoring

Each player has at most one open round. Holes can be played in any order. A ranked shot sends the round revision, hole, club, aim, power, curve and tee setting. A transaction locks that player's active round and checks the revision. Rapier simulates the shot on the server using the shared course mesh, cup, tree hazards and lie rules. The server records each result, including strokes for water or out of bounds, before sending the playback track. A stale tab must reload. If a response is interrupted, reload to see whether the stroke committed. Practice saves cannot be imported into ranked play.

The last cup changes the round to finished. The all-time board ranks each player's lowest complete 18-hole total. Hole boards use the best score for that hole from the player's finished rounds. An equal score keeps the earliest qualifying scorecard. Players tied on strokes share a rank. Only the public username, rank and scores leave the server on these boards. The server cannot establish whether a human or automation generated the input.

## Hosted setup

The Next.js Node route at `/api/golf` needs a dedicated PostgreSQL database. Run `db/golf.sql` with a migration role and grant a separate runtime role only schema usage and the necessary table privileges. Use a pooled, certificate-verified TLS connection in the server-only `GOLF_DATABASE_URL`. On Supabase keep the `golf` schema outside exposed Data API schemas. No Supabase service key or database URL belongs in the browser. Use separate staging and production databases. Without configuration the lobby request reports that ranked play is unavailable. Only guest practice is shown. Ranked actions return 503.

Before public release, verify session cookies over HTTPS, rate limits with the actual trusted proxy headers, recovery and deletion policy, backups, username moderation, and load on the deployment plan. The server caches two collision worlds per process. Measure cold and warm response times under concurrent play. Keep the terrain files in Next output tracing. Changes to club distances, course geometry or gameplay rules may warrant a new leaderboard season.

## Checks

Run `pnpm test:golf`, `pnpm lint`, `pnpm typecheck` and `pnpm exec next build --webpack`. The integration tests use in-memory PostgreSQL, controlled outcomes for round transitions and real Rapier for the drive and cup. Check signup, guest practice, switching holes, signing in from a second browser, and opening a scorecard from each leaderboard in staging.
