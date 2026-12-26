import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { hasTowerAccess, towerLifetime, unlockTower } from "../src/lib/tower-access.ts";

test("Tower Defense fails closed and checks signatures, rotation and expiration", (t) => {
  const previous = process.env.TOWER_DEFENSE_PASSWORD;
  t.after(() => {
    if (previous === undefined) delete process.env.TOWER_DEFENSE_PASSWORD;
    else process.env.TOWER_DEFENSE_PASSWORD = previous;
  });
  const password = randomUUID();
  delete process.env.TOWER_DEFENSE_PASSWORD;
  assert.equal(unlockTower(""), undefined);
  assert.equal(hasTowerAccess("invalid"), false);

  process.env.TOWER_DEFENSE_PASSWORD = password;
  assert.equal(unlockTower(null), undefined);
  assert.equal(unlockTower(randomUUID()), undefined);
  const token = unlockTower(password);
  assert.ok(hasTowerAccess(token));
  assert.equal(hasTowerAccess(token + ".extra"), false);
  assert.equal(hasTowerAccess("9" + token), false);
  assert.equal(hasTowerAccess(token.slice(0, -1)), false);

  process.env.TOWER_DEFENSE_PASSWORD = randomUUID();
  assert.equal(hasTowerAccess(token), false);
  process.env.TOWER_DEFENSE_PASSWORD = password;
  const expired = Date.now() + towerLifetime * 1000;
  t.mock.method(Date, "now", () => expired);
  assert.equal(hasTowerAccess(token), false);
});
