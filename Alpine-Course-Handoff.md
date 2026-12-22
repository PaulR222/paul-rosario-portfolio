# The Landing Spot · Alpine Golf

This extends the authoring guide from Alpine-Course-Kit.zip. The active game is in
`public/golf/`. The original Tea Olive terrain is shared with Augusta and remains
unchanged. Run `npm run golf:local` and open
[the selector](http://127.0.0.1:3100/golf/) or
[Alpine](http://127.0.0.1:3100/golf/?course=alpine&hole=1).
Use the hole selector to jump to any hole or change the number in the URL.

## Nine holes · Par 36 · 3,532 yards

| Hole | Name | Par | Yards | Line of play |
| --- | --- | --- | --- | --- |
| 1 | Tea Olive | 4 | 445 | Original pine corridor with a guarded approach |
| 2 | Larkspur Shelf | 3 | 165 | Carry the front-left sand to a raised shelf or miss short right |
| 3 | Marmot Hills | 4 | 412 | Play to the left landing valley before climbing back over the rollers |
| 4 | Braided Creek | 5 | 536 | Cross three streams in stages with a right, then left layup |
| 5 | The Quarry | 4 | 368 | Thread the corridor between 15 bunkers or lay back |
| 6 | Mirror Lake | 4 | 426 | Stay left of the lake or cut the corner over the water |
| 7 | Glacial Cirque | 3 | 192 | Downhill carry over a tarn with a bailout on the right |
| 8 | Switchback Pass | 5 | 561 | Follow the double dogleg right then left to avoid the pines |
| 9 | Alpenglow | 4 | 427 | Choose a side of the central grove, then cross the last stream |

## Authoring and validation

- Stable IDs, course order, par, length, wind vectors and terrain paths live in
  `public/golf/v1/alpine/holes.mjs`. The next unbuilt hole is 10.
- Edit `scripts/alpine/routes.mjs` in yards. Each seed controls irregular outlines
  and pine placement. The exporter rescales stations so the route's polyline
  matches the scorecard length. A straight-line pin reading can be shorter.
- Run `npm run golf:alpine:build` to regenerate the eight layout JSON files,
  Float32 elevation grids and byte lie grids in `public/golf/v1/alpine/terrain/`.
  The first tee is excluded. One scene unit is 14 yards. Rows run toward positive Z.
  Bump the Alpine terrain version in `public/golf/v1/assets.mjs` when replacing exports.
- Run `npm run golf:alpine:validate` and `npm run test:golf`. Checks cover the
  deployed grids, cup mesh, connected greens, tree and hazard positions, landing
  zones, tee clearance, water masks and penalties, scoring and save isolation.
  Water uses lie 7. A ball entering water after landing replays from its last lie
  with a one-stroke penalty. Both lighting modes use the same collision data.
- Guest saves use `landing-spot-alpine-scorecard-v1` and per-hole best keys.
  A guest replay saves the previous card locally. Signed rounds use the existing
  golf API. Only complete nine-hole finishes qualify for Alpine rankings.
  Plan a score migration or season before changing the published roster again.

## Local verification

An automated guest round played all nine through the browser, including a reload,
a bunker recovery and putting. WebGL draw calls were suppressed for that test.
Separate Chromium software-rendered views checked the new terrain and minimap.
A disposable database and seeded scorecards verified signed finishes and replay
flows separately. No production database or real-device performance testing was used.
