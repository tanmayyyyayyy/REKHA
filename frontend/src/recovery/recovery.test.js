import test from "node:test";
import assert from "node:assert/strict";
import { addTimelineEvent, editTimelineEvent, formatRupees, makeIncident, maskIdentifier, ownerIncidents, parseRupeesToPaise, reportLines, RECOVERY_ACTIONS } from "./recovery.js";

const id = "customer-a";
const now = new Date("2027-01-02T10:00:00.000Z");

test("converts money to integer paise without float rounding", () => {
  assert.equal(parseRupeesToPaise("1,234.56"), 123456);
  assert.equal(parseRupeesToPaise("500"), 50000);
  assert.throws(() => parseRupeesToPaise("0"), /positive/);
  assert.throws(() => parseRupeesToPaise("1.999"), /valid positive/);
  assert.throws(() => parseRupeesToPaise("-5"), /valid positive/);
});

test("creates explicit draft, source labels, and does not state loss is confirmed", () => {
  const item = makeIncident({ ownerUid: id, now, id: "test-12345678", input: { source: "lakshman_simulated", amountMinor: 50000, summary: "Customer reports an unexpected transfer" } });
  assert.equal(item.incident_id, "RK-20270102-12345678");
  assert.equal(item.transaction.simulated, true);
  assert.equal(item.transaction.amount_minor, 50000);
  assert.equal(item.status, "Draft");
  assert.equal(item.complaints.bank_reference, "");
  assert.equal(item.checklist[RECOVERY_ACTIONS[0]], false);
});

test("validates incident owner and amount", () => {
  assert.throws(() => makeIncident({ ownerUid: "", now, input: {} }), /Sign in/);
  assert.throws(() => makeIncident({ ownerUid: id, now, input: { amountMinor: 0 } }), /positive paise/);
});

test("owner filtering never mixes incident records", () => {
  const rows = [makeIncident({ ownerUid: "a", now, input: { summary: "a" } }), makeIncident({ ownerUid: "b", now, input: { summary: "b" } })];
  assert.deepEqual(ownerIncidents(rows, "a").map(row => row.summary), ["a"]);
});

test("timeline preserves unknown time and source references", () => {
  const item = makeIncident({ ownerUid: id, now, input: {} });
  const next = addTimelineEvent(item, { description: "Called bank", happenedAt: "", source: "Customer record", reference: "ref-1" });
  assert.equal(next.timeline[1].happened_at, null);
  assert.equal(next.timeline[1].source, "Customer record");
  assert.equal(next.timeline[1].reference, "ref-1");
  assert.throws(() => addTimelineEvent(item, { description: "" }), /description/);
});

test("timeline corrections retain the original source and reference", () => {
  const item = makeIncident({ ownerUid: id, now, input: {} });
  const first = addTimelineEvent(item, { description: "Called bank", happenedAt: "2027-01-02T11:00", source: "Customer note", reference: "bank-call" });
  const event = first.timeline[1];
  const corrected = editTimelineEvent(first, event.id, { description: "Called the bank support line", happenedAt: "2027-01-02T11:15" }).timeline[1];
  assert.equal(corrected.source, "Customer note");
  assert.equal(corrected.reference, "bank-call");
  assert.equal(corrected.original_description, "Called bank");
  assert.equal(corrected.original_happened_at, new Date("2027-01-02T11:00").toISOString());
  assert.equal(corrected.customer_corrected, true);
  assert.throws(() => editTimelineEvent(first, event.id, { description: "" }), /cannot be empty/);
});

test("report masks identifiers and labels simulated and unverified information", () => {
  const item = makeIncident({ ownerUid: id, now, id: "x-12345678", input: { source: "lakshman_simulated", amountMinor: 2000000, reference: "UTR123456789", recipient: "person@upi", summary: "Customer-described" } });
  const masked = reportLines(item).join("\n");
  assert.match(masked, /INR 20,000\.00/);
  assert.match(masked, /Simulated transaction: Yes/);
  assert.doesNotMatch(masked, /UTR123456789/);
  assert.match(masked, /not independently verified/);
  assert.match(reportLines(item, { revealIdentifiers: true }).join("\n"), /UTR123456789/);
});

test("currency and identifier fallbacks are explicit", () => {
  assert.equal(formatRupees(null), "Not provided");
  assert.equal(maskIdentifier(""), "Not provided");
  assert.equal(maskIdentifier("abcde"), "••••bcde");
});
