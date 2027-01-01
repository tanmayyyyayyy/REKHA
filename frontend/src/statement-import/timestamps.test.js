import test from "node:test";
import assert from "node:assert/strict";
import { normalize, parseTimestamp } from "./normalize.js";

test("optional ISO timestamp is normalized to UTC and offset-free input means IST", () => {
  assert.equal(parseTimestamp("2026-01-02 15:30"), "2026-01-02T10:00:00.000Z");
  assert.equal(parseTimestamp("2026-01-02T15:30:00Z"), "2026-01-02T15:30:00.000Z");
  assert.equal(parseTimestamp(""), null);
  assert.throws(() => parseTimestamp("2026-02-30 25:00"));
  const result = normalize([{ line: 2, cells: ["2026-01-02", "100", "2026-01-02 15:30"] }],
    { date: 0, debit: 1, occurred_at: 2 });
  assert.equal(result.entries[0].occurred_at, "2026-01-02T10:00:00.000Z");
});
