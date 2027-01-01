// The report uses the backend response as its sole source of monetary results.
export async function createReport(data, filters = {}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  const money = n => n == null ? "Unavailable" : "INR " + (n / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let y = 22;
  function line(value, size = 10) {
    doc.setFontSize(size);
    for (const part of doc.splitTextToSize(value, 170)) {
      if (y > 275) { doc.addPage(); y = 20; doc.setFontSize(size); }
      doc.text(part, 20, y); y += size * .46 + 2;
    }
  }
  doc.setTextColor(22, 47, 62);
  line("REKHA | Personal financial analysis", 17);
  line(`Period: ${filters.from || "all dates"} to ${filters.to || "all dates"} | ${filters.category || "all categories"}`);
  line("Generated from customer confirmed transactions by the local REKHA backend.");
  y += 4; line("Account summary", 13);
  line(`Transactions: ${data.count} | Credits: ${money(data.credit)} | Debits: ${money(data.debit)}`);
  line(`Net cash flow: ${money(data.net)}`);
  y += 4; line("Payment amount statistics", 13);
  for (const [key, value] of Object.entries(data.amount_stats)) line(`${key}: ${money(value)}`);
  for (const [key, value] of Object.entries(data.amount_percentiles)) line(`All payments ${key.toUpperCase()}: ${money(value)}`);
  for (const [key, value] of Object.entries(data.outgoing_percentiles)) line(`Outgoing ${key.toUpperCase()}: ${money(value)}`);
  y += 4; line("Monthly cash flow", 13);
  for (const item of data.monthly) line(`${item.period} | Credits ${money(item.credit)} | Debits ${money(item.debit)} | Net ${money(item.net)} | ${item.count} transactions`);
  y += 4; line("Yearly cash flow", 13);
  for (const item of data.yearly) line(`${item.period} | Credits ${money(item.credit)} | Debits ${money(item.debit)} | Net ${money(item.net)} | ${item.count} transactions`);
  y += 4; line("Spending categories (description estimates with customer corrections)", 13);
  for (const item of data.categories) line(`${item.name}: ${money(item.amount)}`);
  y += 4; line("Observed balances", 13);
  if (!data.balances.length) line("No statement balances were available.");
  for (const item of data.balances) line(`${item.date}: ${money(item.balance)}`);
  y += 4; line("Payment channels", 13);
  for (const item of data.channels) line(`${item.name}: ${item.count}`);
  y += 4; line("Amount distribution (transaction counts)", 13);
  for (const [index, count] of data.histogram.entries()) line(`${["Under INR 500", "INR 500–1k", "INR 1k–5k", "INR 5k–10k", "INR 10k+"][index]}: ${count}`);
  y += 4; line("Recipient patterns", 13);
  line(`${data.recipients.length} named debit recipients. ${data.recipients.filter(x => x.possible_recurring).length} possible recurring patterns.`);
  line("Recipient names are omitted from this report.");
  y += 4; line("Largest transactions", 13);
  line("Largest incoming: " + money(data.largest_incoming?.[0]?.amount_minor));
  line("Largest outgoing: " + money(data.largest_outgoing?.[0]?.amount_minor));
  y += 4; line("Data completeness", 13);
  for (const [key, value] of Object.entries(data.quality)) line(`${key.replaceAll("_", " ")}: ${value}`);
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page); doc.setFontSize(8); doc.setTextColor(95, 110, 120);
    doc.text(`Private financial report | ${page} / ${pages}`, 20, 288);
  }
  return doc;
}
