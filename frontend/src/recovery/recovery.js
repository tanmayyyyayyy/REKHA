export const RECOVERY_ACTIONS = [
  "contact_bank", "call_1930", "preserve_references", "preserve_communications",
  "prepare_report", "record_bank_ack", "record_cyber_ack", "secure_accounts",
];

const clamp = (value, max) => String(value ?? "").trim().slice(0, max);
const isoTime = value => {
  const text = clamp(value, 40);
  if (!text) return null;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new Error("Enter a valid event date and time.");
  return parsed.toISOString();
};

export function parseRupeesToPaise(value) {
  const text = String(value ?? "").trim().replace(/,/g, "");
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(text)) throw new Error("Enter a valid positive amount with up to two decimal places.");
  const [rupees, paise = ""] = text.split(".");
  const result = Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
  if (!Number.isSafeInteger(result) || result <= 0) throw new Error("Enter a valid positive amount.");
  return result;
}

export function formatRupees(paise) {
  if (!Number.isSafeInteger(paise) || paise < 0) return "Not provided";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
}

export function makeIncident({ ownerUid, input, now = new Date(), id = crypto.randomUUID() }) {
  if (!ownerUid) throw new Error("Sign in to save a recovery incident.");
  const source = ["manual", "lakshman_simulated", "statement_import"].includes(input.source) ? input.source : "manual";
  const amountMinor = input.amountMinor === null || input.amountMinor === undefined || input.amountMinor === ""
    ? null : Number(input.amountMinor);
  if (amountMinor !== null && (!Number.isSafeInteger(amountMinor) || amountMinor <= 0)) throw new Error("Transaction amount must be positive paise.");
  const createdAt = now.toISOString();
  const suffix = id.replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase();
  return {
    incident_id: `RK-${createdAt.slice(0, 10).replaceAll("-", "")}-${suffix}`,
    owner_uid: ownerUid,
    created_at: createdAt,
    source,
    status: "Draft",
    summary: clamp(input.summary, 2000),
    noticed_at: isoTime(input.noticedAt),
    transaction: {
      date: clamp(input.transactionDate, 40) || null,
      amount_minor: amountMinor,
      channel: clamp(input.channel, 80),
      reference: clamp(input.reference, 160),
      recipient: clamp(input.recipient, 160),
      bank_name: clamp(input.bankName, 120),
      source: source === "lakshman_simulated" ? "Lakshman Bank simulated statement" : source === "statement_import" ? "Customer local statement vault" : "Customer entered",
      simulated: source === "lakshman_simulated",
    },
    communication_context: clamp(input.communicationContext, 2000),
    evidence: [],
    timeline: [{ id: crypto.randomUUID(), type: "incident_created", happened_at: createdAt,
      description: "Incident record created in REKHA.", source: "REKHA local record", reference: null }],
    checklist: Object.fromEntries(RECOVERY_ACTIONS.map(action => [action, false])),
    complaints: { bank_reference: "", bank_acknowledged_at: "", cyber_reference: "", cyber_reported_at: "", follow_up_at: "", notes: "" },
  };
}

export function ownerIncidents(incidents, ownerUid) {
  return (Array.isArray(incidents) ? incidents : []).filter(item => item?.owner_uid === ownerUid);
}

export function addTimelineEvent(incident, event) {
  if ((incident.timeline || []).length >= 200) throw new Error("This incident timeline has reached 200 entries.");
  const description = clamp(event.description, 1000);
  if (!description) throw new Error("Add a short event description.");
  return { ...incident, timeline: [...(incident.timeline || []), {
    id: crypto.randomUUID(), type: clamp(event.type, 60) || "customer_update",
    happened_at: isoTime(event.happenedAt), description,
    source: clamp(event.source, 120) || "Customer recorded", reference: clamp(event.reference, 160) || null,
  }] };
}

export function editTimelineEvent(incident, eventId, changes) {
  if (!(incident.timeline || []).some(item => item.id === eventId)) throw new Error("Timeline entry is no longer available.");
  const description = clamp(changes.description, 1000);
  if (!description) throw new Error("Timeline description cannot be empty.");
  return { ...incident, timeline: incident.timeline.map(item => item.id !== eventId ? item : {
    ...item,
    ...(changes.happenedAt !== undefined ? {
      original_happened_at: item.original_happened_at ?? item.happened_at,
      happened_at: isoTime(changes.happenedAt),
    } : {}),
    original_description: item.original_description ?? item.description,
    description,
    customer_corrected: true,
  }) };
}

export function maskIdentifier(value) {
  const text = String(value || "");
  if (text.length <= 4) return text ? "••••" : "Not provided";
  return "••••" + text.slice(-4);
}

export function reportLines(incident, { revealIdentifiers = false } = {}) {
  const txn = incident.transaction || {};
  const idText = value => revealIdentifiers ? (value || "Not provided") : maskIdentifier(value);
  const lines = [
    "REKHA customer-prepared incident report", `REKHA reference: ${incident.incident_id}`,
    `Prepared: ${incident.created_at}`, "This is not an official bank or police acknowledgement.", "",
    "Customer-described incident", incident.summary || "Not provided", "",
    `Customer-recorded incident status: ${incident.status || "Not provided"}`,
    "Transaction details", `Source: ${txn.source || "Not stated"}`,
    `Transaction date: ${txn.date || "Not provided"}`,
    `Customer-reported transaction amount: ${formatRupees(txn.amount_minor).replace("₹", "INR ")}`,
    `Channel: ${txn.channel || "Not provided"}`, `Reference / UTR: ${idText(txn.reference)}`,
    `Recipient: ${idText(txn.recipient)}`, `Bank: ${txn.bank_name || "Not provided"}`,
    `Simulated transaction: ${txn.simulated ? "Yes — Lakshman Bank demo" : "No / not marked simulated"}`,
    `Time noticed by customer: ${incident.noticed_at || "Not provided"}`, "",
    "Communication context", incident.communication_context || "Not provided", "",
    "Timeline", ...(incident.timeline || []).map(item => `${item.happened_at || "Time not recorded"} — ${item.description}${item.customer_corrected ? ` [customer corrected; original: ${item.original_description || "not recorded"}]` : ""} (source: ${item.source || "Not recorded"}${item.reference ? `; reference: ${idText(item.reference)}` : ""})`), "",
    "Evidence references", ...(incident.evidence || []).map(item => `${item.input_type || "Evidence"}; ${item.indicator_codes?.join(", ") || "no scanner indicator"}; source: ${item.source || "user submitted"}; original content is not stored here.`),
    ...((incident.evidence || []).length ? [] : ["No evidence references attached."]), "",
    "Customer-recorded complaint and follow-up information",
    `Bank complaint reference: ${idText(incident.complaints?.bank_reference)}`,
    `Bank acknowledgement date: ${incident.complaints?.bank_acknowledged_at || "Not provided"}`,
    `Cybercrime complaint reference: ${idText(incident.complaints?.cyber_reference)}`,
    `Cybercrime report date: ${incident.complaints?.cyber_reported_at || "Not provided"}`,
    `Follow-up date: ${incident.complaints?.follow_up_at || "Not provided"}`,
    `Customer notes: ${incident.complaints?.notes || "Not provided"}`, "",
    "Limitations: Information in this report is customer-provided or extracted from customer-provided material. REKHA has not independently verified it and does not submit complaints or recover funds.",
  ];
  return lines;
}
