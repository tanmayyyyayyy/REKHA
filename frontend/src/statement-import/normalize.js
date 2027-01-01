export const MAX_ROWS = 10000;
export const MAX_COLUMNS = 100;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_PAISE = 99_999_999_999;
const text = value => String(value ?? "").trim();
const header = value => text(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const aliases = {
  date: ["date", "transaction date", "txn date", "tran date", "posting date", "value date"],
  occurred_at: ["timestamp", "transaction timestamp", "transaction datetime", "occurred at"],
  debit: ["debit", "withdrawal", "withdrawal amt", "withdrawal amount", "debit amount", "dr amount"],
  credit: ["credit", "deposit", "deposit amt", "deposit amount", "credit amount", "cr amount"],
  amount: ["amount", "transaction amount", "txn amount", "amount inr"],
  direction: ["direction", "dr cr", "debit credit", "transaction type"],
  narration: ["narration", "particulars", "description", "transaction remarks", "remarks", "details"],
  recipient: ["recipient", "recipient id", "payee", "beneficiary", "merchant"],
  reference: ["reference", "reference no", "ref no", "cheque no", "chq ref no", "cheque reference no", "ref no cheque no", "utr", "transaction id"],
  balance: ["balance", "closing balance", "running balance", "available balance"],
  channel: ["channel", "payment channel", "mode", "payment mode"],
};

export function detectLayout(matrix) {
  const candidates = matrix.slice(0, 100).map((row, index) => {
    const columns = row.map(header);
    const mapping = {};
    for (const [key, choices] of Object.entries(aliases)) {
      const column = choices.map(name => columns.indexOf(name)).find(value => value >= 0);
      if (column !== undefined) mapping[key] = column;
    }
    const recognized = mapping.date !== undefined &&
      (mapping.amount !== undefined || mapping.debit !== undefined || mapping.credit !== undefined);
    return { mapping, headerIndex: index, score: recognized ? Object.keys(mapping).length : 0, columns };
  }).sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best?.score) return { mapping: {}, headerIndex: 0, adapter: "Generic column mapping" };
  const columns = new Set(best.columns);
  const adapter = columns.has("withdrawal amt") && columns.has("deposit amt") && columns.has("narration")
    ? "HDFC-style statement"
    : columns.has("transaction remarks") && (columns.has("withdrawal amount") || columns.has("deposit amount"))
    ? "ICICI-style statement"
    : columns.has("txn date") && columns.has("debit") && columns.has("credit")
    ? "SBI-style statement"
    : "Generic column mapping";
  return { ...best, adapter };
}

export function parsePaise(value) {
  if (value === null || value === undefined || text(value) === "" || text(value) === "-") return null;
  let str = text(value).replace(/^(INR|Rs\.?|₹)\s*/i, "").trim();
  let suffix = "";
  if (/\s*(CR|DR)$/i.test(str)) {
    suffix = str.slice(-2).toUpperCase();
    str = str.slice(0, -2).trim();
  }
  if (/^\(.*\)$/.test(str)) str = "-" + str.slice(1, -1);
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(str)) {
    throw new Error("Invalid INR amount");
  }
  const [whole, fraction = ""] = str.replace(/^[+-]/, "").replaceAll(",", "").split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(amount) || amount > MAX_PAISE) throw new Error("Amount exceeds the supported range");
  if (str.startsWith("-") && suffix === "CR" || str.startsWith("+") && suffix === "DR") {
    throw new Error("Conflicting amount sign and suffix");
  }
  return { paise: str.startsWith("-") || suffix === "DR" ? -amount : amount, suffix };
}

const monthNames = Object.fromEntries(["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"]
  .map((name, i) => [name, i + 1]));

export function parseDate(value, dateOrder) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  const str = text(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  const named = /^(\d{1,2})[ /-]([a-z]{3})[ /-](\d{2}|\d{4})$/i.exec(str);
  const numeric = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/.exec(str);
  let year, month, day;
  if (iso) [, year, month, day] = iso.map(Number);
  else if (named) { day = Number(named[1]); month = monthNames[named[2].toLowerCase()]; year = Number(named[3]); }
  else if (numeric && ["DMY", "MDY"].includes(dateOrder)) {
    year = Number(numeric[3]);
    [day, month] = numeric.slice(1, 3).map(Number);
    if (dateOrder === "MDY") [day, month] = [month, day];
  } else throw new Error("Missing, invalid, or ambiguous transaction date");
  if (!iso && year < 100) year += 2000;
  if (year < 1900 || year > 2100 || !month) throw new Error("Invalid transaction date");
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error("Invalid calendar date");
  return date.toISOString().slice(0, 10);
}

const directions = { dr: "debit", debit: "debit", cr: "credit", credit: "credit" };
const sign = entry => entry.direction === "credit" ? entry.amount_minor : -entry.amount_minor;

export function parseTimestamp(value) {
  if (value === null || value === undefined || text(value) === "") return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  const str = text(value);
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/.exec(str);
  if (!match) throw new Error("Timestamp must use an ISO date and time");
  parseDate(match[1]);
  if (+match[2] > 23 || +match[3] > 59 || +(match[4] || 0) > 59) throw new Error("Invalid timestamp time");
  const timestamp = new Date(`${match[1]}T${match[2]}:${match[3]}:${match[4] || "00"}${match[5] || "+05:30"}`);
  if (!Number.isFinite(timestamp.getTime())) throw new Error("Invalid timestamp offset");
  return timestamp.toISOString();
}

function readAmount(row, mapping, signedAmounts) {
  const direction = text(row[mapping.direction]).toLowerCase();
  if (direction && !Object.hasOwn(directions, direction)) throw new Error("Unknown debit or credit direction");
  const separate = mapping.debit !== undefined || mapping.credit !== undefined;
  if (separate) {
    const debit = parsePaise(row[mapping.debit]);
    const credit = parsePaise(row[mapping.credit]);
    if (debit?.paise && credit?.paise) throw new Error("Both debit and credit are present");
    if (debit?.suffix === "CR" || credit?.suffix === "DR" || (credit?.paise ?? 0) < 0) throw new Error("Debit or credit column conflicts with the amount sign");
    const inferred = debit?.paise ? "debit" : credit?.paise ? "credit" : null;
    if (!inferred) throw new Error("Missing or zero transaction amount");
    if (direction && directions[direction] !== inferred) throw new Error("Direction conflicts with the debit or credit column");
    return { direction: inferred, amount_minor: Math.abs((debit?.paise || credit?.paise) ?? 0) };
  }
  const amount = parsePaise(row[mapping.amount]);
  if (!amount?.paise) throw new Error("Missing or zero transaction amount");
  const inferred = amount.suffix ? directions[amount.suffix.toLowerCase()] : directions[direction] ??
    (signedAmounts ? (amount.paise < 0 ? "debit" : "credit") : null);
  if (!inferred || direction && directions[direction] !== inferred || amount.paise < 0 && inferred === "credit") {
    throw new Error("Ambiguous or conflicting debit or credit direction");
  }
  return { direction: inferred, amount_minor: Math.abs(amount.paise) };
}

export function normalize(rows, mapping, { dateOrder = "", signedAmounts = false, order = "ascending" } = {}) {
  if (mapping.date === undefined || !["amount", "debit", "credit"].some(key => mapping[key] !== undefined)) {
    throw new Error("Map a transaction date and debit/credit or amount first");
  }
  if (new Set(Object.values(mapping)).size !== Object.keys(mapping).length) throw new Error("Map each field to a different column");
  const entries = rows.map(({ line, cells }) => {
    try {
      const date = parseDate(cells[mapping.date], dateOrder);
      const payment = readAmount(cells, mapping, signedAmounts);
      const narration = text(cells[mapping.narration]).slice(0, 500);
      const channel = text(cells[mapping.channel]) || /\b(UPI|NEFT|IMPS|RTGS|NACH|ATM|POS)\b/i.exec(narration)?.[0] || "";
      return { line, date, occurred_at: parseTimestamp(cells[mapping.occurred_at]), ...payment, narration, recipient: text(cells[mapping.recipient]).slice(0, 160),
        reference: text(cells[mapping.reference]).slice(0, 160),
        balance_minor: parsePaise(cells[mapping.balance])?.paise ?? null, channel: channel.slice(0, 60) };
    } catch (error) { return { line, error: error.message }; }
  });
  const ordered = order === "descending" ? [...entries].reverse() : entries;
  const warnings = [];
  let prev = null;
  let reconciledPairs = 0;
  let checkedPairs = 0;
  for (const row of ordered) {
    if (row.error) { prev = null; continue; }
    if (prev) {
      if (prev.date > row.date) warnings.push({ line: row.line, message: "Date order conflicts with the selected statement order" });
      if (prev.balance_minor !== null && row.balance_minor !== null) {
        checkedPairs++;
        if (prev.balance_minor + sign(row) === row.balance_minor) reconciledPairs++;
        else warnings.push({ line: row.line, message: "Running balance does not reconcile with this transaction" });
      }
    }
    prev = row;
  }
  return { entries, warnings, reconciledPairs, checkedPairs };
}

const identity = row => JSON.stringify([row.date, row.direction, row.amount_minor, row.reference.toLowerCase()]);
export const fingerprint = row => JSON.stringify([row.date, row.direction, row.amount_minor, row.narration, row.recipient,
  row.reference.toLowerCase(), row.balance_minor, row.channel]);
const withReference = row => row.reference && !/^(0+|[-–]+|n\/?a|nil|null)$/i.test(row.reference) &&
  row.reference.length >= 5;

export function planImport(vault, rows, digest, keepOverlaps = false) {
  if (vault.imports.includes(digest)) return { rows: [], duplicates: rows.length, overlaps: 0, identical: true };
  const historical = new Set(vault.rows.map(fingerprint));
  const countRefs = entries => {
    const counts = new Map();
    for (const entry of entries.filter(withReference)) {
      const key = identity(entry);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  };
  const historicalRefs = countRefs(vault.rows);
  const incomingRefs = countRefs(rows);
  const historicalRefValues = new Set(vault.rows.filter(withReference).map(row => row.reference.toLowerCase()));
  const confirmed = [];
  let duplicates = 0, overlaps = 0;
  for (const row of rows) {
    // Entries within this statement are never collapsed by amount, date or reference.
    if (withReference(row) && historicalRefs.get(identity(row)) === 1 && incomingRefs.get(identity(row)) === 1 && historical.has(fingerprint(row))) { duplicates++; continue; }
    const ambiguous = historical.has(fingerprint(row)) || withReference(row) && historicalRefValues.has(row.reference.toLowerCase());
    if (ambiguous) overlaps++;
    if (!ambiguous || keepOverlaps) confirmed.push(row);
  }
  return { rows: confirmed, duplicates, overlaps, identical: false };
}

export function summarize(rows) {
  const dates = rows.map(row => row.date).sort();
  const totals = { debit: 0, credit: 0 };
  const month = new Map();
  for (const row of rows) {
    const key = row.date.slice(0, 7);
    if (!month.has(key)) month.set(key, { month: key, debit: 0, credit: 0, count: 0 });
    month.get(key)[row.direction] += row.amount_minor;
    month.get(key).count++;
    totals[row.direction] += row.amount_minor;
  }
  const values = rows.filter(row => row.direction === "debit").map(row => row.amount_minor).sort((a, b) => a - b);
  const index = (values.length - 1) / 2;
  const median = values.length ? Math.round((values[Math.floor(index)] + values[Math.ceil(index)]) / 2) : null;
  return { ...totals, count: rows.length, start: dates[0], end: dates.at(-1), median, months: [...month.values()].sort((a,b)=>a.month.localeCompare(b.month)) };
}
