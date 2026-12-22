import assert from "node:assert/strict";
import test from "node:test";
import { getCalendar, parseCalendar } from "../src/lib/github-calendar.ts";

const cells = Array.from({ length: 367 }, (_, i) => {
  const date = new Date(Date.UTC(2025, 11, 21 + i)).toISOString().slice(0, 10);
  const label = i === 35 ? "1 contribution" : i === 366 ? "12 contributions" : "No contributions";
  const level = i === 35 ? 1 : i === 366 ? 4 : 0;
  return `<td data-date="${date}" data-level="${level}"></td>\n<tool-tip class="sr-only">${label} on a day.</tool-tip>`;
});

test("GitHub calendar restores date order and includes the current partial week", () => {
  const calendar = parseCalendar(cells.toReversed().join(""));
  assert.equal(calendar.total, 13);
  assert.equal(calendar.days.length, 367);
  assert.equal(calendar.days[35].count, 1);
  assert.deepEqual(calendar.days.at(-1), { date: Date.UTC(2026, 11, 22), count: 12, level: 4 });
});

test("unrecognized, missing or invalid cells fall back to the profile link", () => {
  assert.equal(parseCalendar("<html>Unavailable</html>"), null);
  assert.equal(parseCalendar(cells.toSpliced(35, 1).join("")), null);
  assert.equal(parseCalendar(cells.join("").replace('data-level="4"', 'data-level="7"')), null);
});

test("GitHub errors leave the homepage available", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  assert.equal(await getCalendar(), null);
  request.mock.mockImplementation(async () => { throw new Error("timeout"); });
  assert.equal(await getCalendar(), null);
});
