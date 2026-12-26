# The Landing Spot · Kuroshio Links

Kuroshio Links is an original, fictional golf course inspired by the Izu Peninsula in Japan. The front nine runs 3,468 yards and the back nine 3,503. Both play to par 36, for a total of **6,971 yards and par 72**.

## Play locally

Run `pnpm golf:local` from the repository root. The local server uses PostgreSQL in the ignored `work/augusta-pg` folder.

- [Choose a course](http://127.0.0.1:3100/golf/) or [browse the Kuroshio hole guide](http://127.0.0.1:3100/golf/kuroshio.html).
- [Start on the first tee](http://127.0.0.1:3100/golf/?course=kuroshio&hole=1&flyover=1), [fly over Mirror Isle](http://127.0.0.1:3100/golf/?course=kuroshio&hole=7&flyover=1) or [enter The Furnace](http://127.0.0.1:3100/golf/?course=kuroshio&hole=12&flyover=1).
- Use **Flyover** or **F** from the course or the bag. Tap the course or press **Esc** to return. A flyover preserves the club, tee height and target. With reduced motion enabled, the game waits for a manual flyover.
- Open the bag with **B** and tap its map to aim. Pull down and swipe up to swing, or hold and release **Space**. Toggle golden hour and daylight with **L**.
- Sound starts after interaction. The sound toggle covers the course ambience and the golf effects. Performance mode simplifies the water. Balanced, High and Ultra add planar reflections.

## 18 holes

Yardage follows each hole’s route. The distance to the flag in the game is measured in a straight line.

| Hole | Name | Par | Yards | How to play it |
| --- | --- | --- | --- | --- |
| 1 | First Light | 4 | 396 | Find the left half of the fairway before the coast cuts in. |
| 2 | Black Pine | 4 | 427 | Play to the right elbow to see the second shot through the trees. |
| 3 | Sea Gate | 3 | 174 | Aim right of the torii. A short miss on the left goes into the bay. |
| 4 | Smuggler’s Bay | 5 | 536 | Follow the left shore or carry the harbor to shorten the second shot. |
| 5 | Dragon’s Teeth | 4 | 364 | Lay up before the diagonal line of bunkers or fly the ridge. |
| 6 | Seven Falls | 4 | 442 | Cross the first stream from the tee and carry the second on the approach. |
| 7 | Mirror Isle | 3 | 158 | Take the front bunker out of play on a green completely surrounded by the lake. |
| 8 | The Causeway | 5 | 562 | Use the left landing area, then cross the narrows to the right shelf. |
| 9 | Clifftop | 4 | 409 | Stay right to leave an angle into the cliffside green. |
| 10 | Dune Sea | 4 | 388 | Use the saddle on the left to clear the dunes. |
| 11 | The Rift | 5 | 548 | Land the second shot between the two inlets. |
| 12 | The Furnace | 3 | 193 | Allow for a 24-yard drop and the rollout on a volcanic island surrounded by lava. |
| 13 | Ash Garden | 4 | 314 | Cut the corner or lay up right of the hot spring. |
| 14 | Twin Tides | 4 | 460 | Choose the wider left route or the narrow right fairway for a better angle. |
| 15 | Rice Terraces | 4 | 418 | Leave a full uphill approach from the landing area above the first paddy. |
| 16 | Needle’s Eye | 4 | 451 | Thread the pines and carry the stream on the approach. |
| 17 | The Last Stack | 3 | 204 | Compensate for the crosswind before aiming at the isolated sea stack. |
| 18 | Beacon Point | 5 | 527 | Play around the bay in three or go for the lighthouse green in two. |

## Authoring

- Course order, winds, pars and scorecard distances live in `public/golf/v1/kuroshio/holes.mjs`. The tips used by the guide and the flyovers share `tips.mjs`.
- Edit the yard-based routing, tee heights, island outlines, sand and landing points in `scripts/kuroshio/routes.mjs`. The exporter rescales forward distances to fit the advertised route, then builds the terrain, lie masks and tree placements from fixed seeds.
- Run `pnpm golf:kuroshio:build` to replace the four terrain files for each hole. Commit the layout, float heights, raw lie mask and gzip copy together. Bump the Kuroshio cache version in `public/golf/v1/assets.mjs` whenever the exports change.
- The Mirror Isle flyover starts low over the water lilies and koi before rising above the bank. The water shader uses the fish paths to center surface ripples. The koi are visual details and leave ball physics unchanged.
- The WebGL renderer and the server use the same terrain and tree collision shapes. The lake and caldera share the water penalty code. A miss costs one additional stroke and replays from the previous lie. The crater has its own surface, embers, sound and message.
- The course menu uses an original generated cover illustration. The 19 images in `views/` are captures of the actual 3D course. Refresh those views if the holes change. The three original ambient loops in `audio/` were generated for the course and edited into seamless stereo loops. Existing golf recording credits and library licenses stay with the game.

## Saves and release

Guest play uses `landing-spot-kuroshio-scorecard-v1`, separate per-hole bests and a previous-round archive. Signed play uses the same golf API as the other courses. A player can have one open round on each course. All 18 Kuroshio holes must be complete to rank.

The [public guide](https://www.paulrosario.com/golf/kuroshio.html) supports guest play without a database. When using ranked play, apply `db/golf.sql` to the intended golf database **before** enabling the updated API. It extends the two-course check constraint on existing databases. See [the ranked play notes](GOLF_RANKED.md) for the hosted database setup. The Next.js route must ship the new collision terrain listed in `next.config.ts`.

## Verification

- `pnpm golf:kuroshio:validate` checks the exported grids, yardages, shorelines, flood-filled islands, sand, putting surfaces, cup clearance and accessible routes.
- `pnpm test:golf` includes flyover clearances, guest keys, ranked saves and migration, penalty replays, and centered Rapier shots to every green including both paths on 14.
- `pnpm lint`, `pnpm typecheck`, `pnpm exec next build --webpack`, `pnpm build` and `pnpm test` check the site and its two build paths.
- Full guest and signed-in browser rounds were checked with repeatable centered swings and rendering suppressed for the shot sequence. Separate rendered Chromium sessions exercised aiming, hazards, the bag, flyovers, lighting, audio and device layouts. Mobile checks used emulation. Hardware performance and the production database were outside this preview.
