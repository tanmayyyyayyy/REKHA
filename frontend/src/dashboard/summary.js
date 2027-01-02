/** Aggregate statement rows locally; the caller must first unlock the browser vault. */
export function summarizeDashboard(rows) {
  if (!Array.isArray(rows)) return { credits: 0, debits: 0, net: 0, count: 0, monthly: [] };
  let credits = 0;
  let debits = 0;
  const periods = new Map();
  for (const row of rows) {
    const amount = Number.isSafeInteger(row.amount_minor) && row.amount_minor >= 0 ? row.amount_minor : 0;
    const direction = String(row.direction || "").toLowerCase();
    if (direction === "credit") credits += amount;
    if (direction === "debit") debits += amount;
    const date = String(row.date || "");
    const month = /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : "";
    if (month) {
      const item = periods.get(month) || { period: month, credits: 0, debits: 0 };
      if (direction === "credit") item.credits += amount;
      if (direction === "debit") item.debits += amount;
      periods.set(month, item);
    }
  }
  return { credits, debits, net: credits - debits, count: rows.length,
    monthly: [...periods.values()].sort((a, b) => a.period.localeCompare(b.period)).slice(-8) };
}
