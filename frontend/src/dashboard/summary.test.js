import test from "node:test";
import assert from "node:assert/strict";
import { summarizeDashboard } from "./summary.js";

test("dashboard totals use integer paise and preserve credit/debit distinction", () => {
  const result = summarizeDashboard([
    { direction: "credit", amount_minor: 10001, date: "2025-01-02" },
    { direction: "debit", amount_minor: 3500, date: "2025-01-03" },
    { direction: "transfer", amount_minor: 900, date: "2025-01-04" },
    { direction: "credit", amount_minor: 2000, date: "2025-02-01" },
  ]);
  assert.equal(result.credits, 12001);
  assert.equal(result.debits, 3500);
  assert.equal(result.net, 8501);
  assert.equal(result.count, 4);
  assert.deepEqual(result.monthly, [
    { period: "2025-01", credits: 10001, debits: 3500 },
    { period: "2025-02", credits: 2000, debits: 0 },
  ]);
});

test("unknown direction and missing date remain unknown and are excluded from chart totals", () => {
  const result = summarizeDashboard([
    { direction: "unknown", amount_minor: 999, date: "" },
    { direction: "debit", amount_minor: null, date: "invalid" },
    { direction: "credit", amount_minor: 45 },
  ]);
  assert.equal(result.credits, 45);
  assert.equal(result.debits, 0);
  assert.equal(result.count, 3);
  assert.deepEqual(result.monthly, []);
});

test("empty and invalid input produce an empty safe summary", () => {
  assert.deepEqual(summarizeDashboard(null), { credits: 0, debits: 0, net: 0, count: 0, monthly: [] });
  assert.equal(summarizeDashboard([]).net, 0);
});
