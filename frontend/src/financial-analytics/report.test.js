import test from "node:test";
import assert from "node:assert/strict";
import { createReport } from "./report.js";

test("PDF report is generated from backend analytics data", async () => {
  const doc = await createReport({ count: 1, credit: 10000, debit: 0, net: 10000, amount_stats: { mean: 10000, median: 10000, min: 10000, max: 10000 },
    amount_percentiles: {p90:10000,p95:10000,p99:10000},
    outgoing_percentiles: { p90: null, p95: null, p99: null }, monthly: [], yearly: [], categories: [], balances: [], channels: [], recipients: [],
    histogram:[0,0,1,0,0],largest_incoming:[],largest_outgoing:[],quality: {} });
  const bytes = doc.output("arraybuffer");
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  assert.ok(bytes.byteLength > 1000);
});
