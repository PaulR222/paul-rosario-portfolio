# Map path limits

The game reads `maxEbl` from each level definition. Recalculate those values offline after changing the floor, vault, spawn locations, or movement rules. The solver needs a C++17 compiler with 128-bit integer support. From the repository root, run

```sh
mkdir -p work
clang++ -O3 -std=c++17 scripts/tower-defense/longest.cpp -o work/verify-paths
node scripts/tower-defense/boards.mjs | work/verify-paths
node --test tests/fold-wars.test.mjs
```

Pass a map ID such as `memphis` to `boards.mjs` to check one level. Each output line gives a map ID and its maximum round trip in cell steps. The solver never runs in the game.

## What the limit means

The result compares the run's peak EBL with the best route from any one spawn to the vault and back. It assumes unlimited towers, independent of wave timing, credit supply, and other ships. Live EBL still uses the nearest active ship.

For any tower layout, a shortest four-directional route has no edges between nonconsecutive cells because those edges would provide shortcuts. Allowing diagonal movement can only shorten it. Conversely, any such route can be made the only path by blocking the remaining floor. It cannot contain an open 2×2 square, so the game cannot cut a diagonal corner. Maximizing this induced path and doubling the number of steps gives the exact single-spawn limit.

The solver visits cells in a fixed order and keeps the best partial length for each combination of remaining constraints and path connections along the boundary. On some large boards it also computes an upper bound by relaxing connectivity in two strips. It discards partial layouts only when even this bound cannot reach a known feasible length.

- `orders.json` contains permutations of walkable cell indices (row × width + column) chosen to keep that boundary small. A column sweep is the default. An order must fit within 24 boundary slots.
- `routes.json` stores example optimal paths from the vault to a spawn using U, D, L, R. Their lengths give the search a lower bound. The tests block all other cells and measure each route with the actual game pathfinder.

When changing a map, remove stale route and order entries before solving it again. Large maps can require substantial memory with the default order. Update the map's `maxEbl` and example route together.
