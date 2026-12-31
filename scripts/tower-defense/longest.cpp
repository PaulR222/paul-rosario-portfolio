// Find the longest induced path from the vault to any spawn on the four-neighbor grid.
// A shortest four-way route can't have a chord. Conversely, walling off every other
// cell realizes any induced route. Diagonals require a completely open 2x2, which
// can't occur on such a route. Thus the same optimum holds for the game's BFS.
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <string>
#include <unordered_map>
#include <vector>
using namespace std;
using Key = __uint128_t;
const int N = 24;
int get(Key k, int i) { return (k >> (5 * i)) & 31; }
void put(Key &k, int i, int v) { k ^= Key(get(k, i) ^ v) << (5 * i); }

// Flat hash table with dense iteration. For identical boundaries only the
// longest partial layout can improve the result.
struct Table {
    vector<Key> keys;
    vector<int> values;
    vector<int> slots;
    unsigned index(Key k) {
        uint64_t z = uint64_t(k) ^ (uint64_t(k >> 64) * 0x9e3779b97f4a7c15ULL);
        z = (z ^ (z >> 29)) * 0xbf58476d1ce4e5b9ULL;
        return (z ^ (z >> 31)) & (slots.size() - 1);
    }
    void clear() {
        keys.clear();
        values.clear();
        fill(slots.begin(), slots.end(), -1);
    }
    void add(Key k, int score) {
        if (keys.size() * 2 >= slots.size()) {
            slots.assign(max(size_t(128), slots.size() * 2), -1);
            for (int i = 0; i < keys.size(); i++) {
                unsigned p = index(keys[i]);
                while (slots[p] >= 0)
                    p = (p + 1) & (slots.size() - 1);
                slots[p] = i;
            }
        }
        unsigned p = index(k);
        while (slots[p] >= 0) {
            int i = slots[p];
            if (keys[i] == k) {
                values[i] = max(values[i], score);
                return;
            }
            p = (p + 1) & (slots.size() - 1);
        }
        slots[p] = keys.size();
        keys.push_back(k);
        values.push_back(score);
    }
};

// Relax the problem to two strips. Ignore connectivity and permit an arbitrary
// neighbor across their shared edge. Bound future length for each partial layout.
struct Step {
    int slot, nbr[4], count = 0, outside = 0;
    bool vault = false, spawn = false;
    uint64_t mask = 0;
    unordered_map<uint64_t, int> cache;
};
struct Strip {
    vector<Step> steps;
    int at = 0;
    int bound(int t, uint64_t k) {
        if (t == steps.size())
            return 0;
        auto &s = steps[t];
        k &= (s.mask * 3 | (1ULL << 60));
        auto it = s.cache.find(k);
        if (it != s.cache.end())
            return it->second;
        int cur = (k >> (2 * s.slot)) & 3;
        uint64_t left = k ^ (uint64_t(cur) << (2 * s.slot));
        int best = -1000;
        if (cur < 2 && !s.vault)
            best = bound(t + 1, left);
        if (cur != 1) {
            int d = cur == 3 ? 1 : cur;
            uint64_t empty[4];
            int n = 0;
            for (int i = 0; i < s.count; i++) {
                int q = s.nbr[i] * 2;
                int z = (left >> q) & 3;
                if (z == 0) {
                    empty[n++] = 1ULL << q;
                    left |= 1ULL << q;
                }
                if (z == 2)
                    d = 3;
                if (z == 3) {
                    d++;
                    left ^= 1ULL << q;
                }
            }
            int limit = s.vault ? 1 : 2;
            int lo = limit - s.outside;
            auto visit = [&](int deg, uint64_t bits) {
                if (deg >= lo)
                    best = max(best, 1 + bound(t + 1, bits));
                if (s.spawn && deg <= 1 && deg >= 1 - s.outside && !(k >> 60))
                    best = max(best, 1 + bound(t + 1, bits | (1ULL << 60)));
            };
            if (d <= limit)
                visit(d, left);
            if (d < limit)
                for (int i = 0; i < n; i++) {
                    visit(d + 1, left | (empty[i] << 1));
                    if (d == 0 && limit == 2)
                        for (int j = 0; j < i; j++)
                            visit(2, left | (empty[i] << 1) | (empty[j] << 1));
                }
        }
        s.cache.emplace(k, best);
        return best;
    }
    int query(Key state, uint64_t mask) {
        uint64_t k = uint64_t((state >> 120) & 1) << 60;
        if (at == steps.size())
            return 0;
        for (uint64_t m = mask; m; m &= m - 1) {
            int i = __builtin_ctzll(m);
            k |= uint64_t(min(get(state, i / 2), 3)) << i;
        }
        return bound(at, k);
    }
};

// Frontier slots are unprocessed cells touching the processed region.
// 0 undecided, 1 excluded, 2 saturated, 3 linked to a terminal,
// 4+i linked to the other end of a partial path at slot i.
int solve(const vector<string> &grid, const vector<int> &order, int target, int middle) {
    int h = grid.size(), w = grid[0].size(), n = w * h;
    vector<int> slot(n, -1);
    vector<vector<int>> adj(n);
    for (int i = 0; i < n; i++)
        if (grid[i / w][i % w] != '#') {

            for (int j : {i - w, i + w, i - 1, i + 1})
                if (j >= 0 && j < n && abs(j % w - i % w) <= 1 && grid[j / w][j % w] != '#')
                    adj[i].push_back(j);
        }
    Table a, b;
    a.add(0, 0);
    int best = 0;
    vector<bool> done(n);
    vector<int> used(N);
    Strip strips[2];
    auto side = [&](int i) { return i / w >= middle; };
    // On especially wide boards a cheaper relaxation rules out states
    // that could not even match an existing valid path (target).
    if (middle) {
        for (int i : order) {
            Step step{};
            step.vault = grid[i / w][i % w] == 'V';
            step.spawn = grid[i / w][i % w] == 'S';
            for (int j : order)
                if (!done[j] && slot[j] >= 0 && side(j) == side(i))
                    step.mask |= 1ULL << (2 * slot[j]);
            step.slot = slot[i] < 0 ? 27 : slot[i];
            int s = slot[i];
            if (s >= 0)
                used[s] = 0;
            done[i] = true;
            for (int j : adj[i]) {
                if (side(i) != side(j))
                    step.outside++;
            }
            for (int j : adj[i])
                if (!done[j]) {
                    if (slot[j] < 0) {
                        slot[j] = find(used.begin(), used.end(), 0) - used.begin();
                        assert(slot[j] < N);
                        used[slot[j]] = 1;
                    }
                    if (side(i) == side(j))
                        step.nbr[step.count++] = slot[j];
                }
            strips[side(i)].steps.push_back(step);
        }
        fill(done.begin(), done.end(), false);
        fill(slot.begin(), slot.end(), -1);
    }
    int pos = 0;
    for (int i : order) {
        uint64_t masks[2] = {};
        for (int j : order)
            if (!done[j] && slot[j] >= 0)
                masks[side(j)] |= 1ULL << (2 * slot[j]);
        int s = slot[i];
        if (s >= 0)
            used[s] = 0;
        done[i] = true;
        int nbr[4], m = 0;
        for (int j : adj[i])
            if (!done[j]) {
                if (slot[j] < 0) {
                    slot[j] = find(used.begin(), used.end(), 0) - used.begin();
                    assert(slot[j] < N);
                    used[slot[j]] = 1;
                }
                nbr[m++] = slot[j];
            }
        // Frontier neighbors of cells that can change during this step.
        int checks[N], count = 0;
        int next[N][4], degreeLeft[N] = {};
        for (int j : adj[i])
            if (!done[j]) {
                checks[count++] = slot[j];
                for (int u : adj[j])
                    if (!done[u] && slot[u] >= 0)
                        checks[count++] = slot[u];
            }
        for (int j : order)
            if (!done[j] && slot[j] >= 0) {
                for (int u : adj[j])
                    if (!done[u] && slot[u] >= 0)
                        next[slot[j]][degreeLeft[slot[j]]++] = slot[u];
            }
        auto add = [&](Key key, int score) {
            for (int c = 0; c < count; c++) {
                int v = checks[c], z = get(key, v);
                if (z < 2)
                    continue;
                int remaining = z == 2 ? 0 : 1;
                for (int j = 0; j < degreeLeft[v]; j++) {
                    int u = next[v][j];
                    if (get(key, u) >= 2 && (--remaining < 0 || z == 4 + u))
                        return;
                }
                if (!remaining)
                    for (int j = 0; j < degreeLeft[v]; j++) {
                        int u = next[v][j];
                        if (!get(key, u))
                            put(key, u, 1);
                    }
            }
            b.add(key, score);
        };
        char cell = grid[i / w][i % w];
        b.clear();
        for (int t = 0; t < a.keys.size(); t++) {
            Key k = a.keys[t];
            int length = a.values[t];
            if (middle && a.keys.size() > 10000 && pos % 4 == 0 &&
                length + strips[0].query(k, masks[0]) + strips[1].query(k, masks[1]) < target)
                continue;
            int cur = s < 0 ? 0 : get(k, s);
            if (s >= 0)
                put(k, s, 0);
            if (cur <= 1 && cell != 'V')
                b.add(k, length);
            if (cur == 1)
                continue;
            // Including this cell forces edges to ALL included neighbors.
            // Choose the remaining incident edges and exclude all other neighbors.
            int free[4], nf = 0;
            int ends[2], degree = 0;
            if (cur == 2)
                degree = 2;
            if (cur >= 3)
                ends[degree++] = cur;
            for (int j = 0; j < m; j++) {
                int u = nbr[j], z = get(k, u);
                if (z == 0) {
                    free[nf++] = u;
                    put(k, u, 1);
                } else if (z >= 2) {
                    if (z == 2 || degree == 2 || cur == 4 + u) {
                        degree = 3;
                        break;
                    }
                    ends[degree++] = z;
                    put(k, u, 2);
                }
            }
            if (degree > 2)
                continue;
            // Join two ends. 32+i denotes a fresh edge into an undecided cell.
            auto join = [&](int x, int y) {
                // A finished path is valid only if no disconnected ends remain.
                if (x == 3 && y == 3) {
                    if ((k >> 120) == 3) {
                        for (int j = 0; j < N; j++)
                            if (get(k, j) >= 3)
                                return;
                        add(k, length + 1);
                    }
                    return;
                }
                Key out = k;
                if (x >= 32)
                    x -= 28;
                if (y >= 32)
                    y -= 28;
                if (x >= 4)
                    put(out, x - 4, y);
                if (y >= 4)
                    put(out, y - 4, x);
                add(out, length + 1);
            };
            if (cell != 'V') {
                if (degree == 2) {
                    if (cur == 2)
                        add(k, length + 1);
                    // Do not close a component back onto itself.
                    else if (ends[0] == 3 || get(k, ends[0] - 4) != 2)
                        join(ends[0], ends[1]);
                } else if (degree == 1) {
                    for (int j = 0; j < nf; j++)
                        join(ends[0], 32 + free[j]);
                } else
                    for (int j = 0; j < nf; j++)
                        for (int l = 0; l < j; l++)
                            join(32 + free[l], 32 + free[j]);
            }
            // Bits 120 and 121 mark the chosen spawn and vault respectively.
            // An unchosen spawn can also be an ordinary interior cell.
            if (cell != '.' && degree < 2 && (cell == 'V' || !(k >> 120 & 1))) {
                k += Key(cell == 'V' ? 2 : 1) << 120;
                if (degree == 1)
                    join(ends[0], 3);
                else
                    for (int j = 0; j < nf; j++)
                        join(32 + free[j], 3);
            }
        }
        swap(a, b);
        if (middle)
            strips[side(i)].steps[strips[side(i)].at++].cache.clear();
        pos++;
    }
    for (int t = 0; t < a.keys.size(); t++)
        if (a.keys[t] == (Key(3) << 120))
            best = a.values[t];
    return best;
}
int main() {
    string id;
    int h, w, count, target, split;
    while (cin >> id >> h >> w >> count >> target >> split) {
        vector<string> grid(h);
        vector<int> order(count);
        for (auto &row : grid)
            cin >> row;
        for (int &cell : order)
            cin >> cell;
        if (!cin)
            return 1;
        int longest = solve(grid, order, target, split);
        if (longest < target || longest < 2) {
            cerr << "Invalid route hint for " << id << endl;
            return 1;
        }
        cout << id << " " << 2 * (longest - 1) << endl;
    }
}
