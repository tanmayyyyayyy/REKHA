import assert from "node:assert/strict";
import { test } from "node:test";
import * as xlsx from "xlsx";
import { detectLayout, normalize, parseDate, parsePaise, planImport, summarize } from "./normalize.js";
import { readStatement } from "./readStatement.js";

const heading = ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"];
const fictional = [
  heading,
  ["01/04/26", "UPI demo credit", "DEMO-10001", "", "", "1,200.00", "1,200.00"],
  ["02/04/26", "UPI fictional merchant", "DEMO-10002", "", "250.15", "", "949.85"],
];
const options = { dateOrder: "DMY", order: "ascending" };

for (const extension of ["csv", "xls", "xlsx"]) {
  test("fictional " + extension + " imports with the HDFC-style adapter", async () => {
    let bytes;
    if (extension === "csv") bytes = fictional.map(row => row.map(cell => '"' + cell + '"').join(",")).join("\n");
    else {
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(workbook, xlsx.utils.aoa_to_sheet(fictional), "Demo transactions");
      bytes = xlsx.write(workbook, { type: "array", bookType: extension === "xls" ? "biff8" : "xlsx" });
    }
    const result = await readStatement(new File([bytes], "fictional." + extension));
    const layout = detectLayout(result.matrix);
    assert.equal(result.format, extension.toUpperCase());
    assert.equal(layout.adapter, "HDFC-style statement");
    const preview = normalize(result.matrix.slice(1).map((cells, i) => ({ line: i + 2, cells })), layout.mapping, options);
    assert.deepEqual(preview.warnings, []);
    assert.equal(preview.entries[0].channel, "UPI");
    assert.equal(preview.entries[1].reference, "DEMO-10002");
    assert.equal(summarize(preview.entries).debit, 25015);
    assert.equal(summarize(preview.entries).credit, 120000);
  });
}

test("invalid or ambiguous rows are explicit and balance order is checked", () => {
  assert.throws(() => parseDate("01/02/26", ""));
  assert.throws(() => parseDate("31/02/26", "DMY"));
  assert.throws(() => parsePaise("1,2.50"));
  assert.equal(parsePaise("(1,00,000.05)").paise, -10000005);
  const rows = [
    { line: 2, cells: ["2026-04-01", "100", "credit", "100"] },
    { line: 3, cells: ["2026-04-02", "25", "debit", "70"] },
    { line: 4, cells: ["2026-04-03", "50", "", "20"] },
  ];
  const mapping = { date: 0, amount: 1, direction: 2, balance: 3 };
  const preview = normalize(rows, mapping);
  assert.equal(preview.warnings[0].line, 3);
  assert.match(preview.entries[2].error, /Ambiguous/);
  const corrected = normalize([{...rows[2], cells: ["2026-04-03","50","debit","20"]}], mapping);
  assert.equal(corrected.entries[0].amount_minor, 5000);

  const desc = normalize([rows[1], rows[0]], mapping, { order: "descending" });
  assert.equal(desc.warnings.length, 1);
});

test("duplicate files and referenced matches are distinct from repeated transactions", () => {
  const row = { date: "2026-04-01", amount_minor: 10000, direction: "debit",
    narration: "Fictional repeated payment", recipient: "", channel: "", reference: "", balance_minor: null };
  const vault = { rows: [], imports: [] };
  assert.equal(planImport(vault, [row, row], "new").rows.length, 2);
  assert.equal(planImport({ rows: [row], imports: ["same"] }, [row], "same").duplicates, 1);
  assert.equal(planImport({ rows: [row], imports: [] }, [row], "new").overlaps, 1);
  assert.equal(planImport({ rows: [row], imports: [] }, [row], "new", true).rows.length, 1);
  const known = { ...row, reference: "DEMO-10001" };
  assert.equal(planImport({ rows: [known], imports: [] }, [known], "new").duplicates, 1);
  assert.equal(planImport({ rows: [known], imports: [] }, [known, known], "new").overlaps, 2);
});

test("rejects mismatched file extensions, unsupported files, and size limits", async () => {
  await assert.rejects(readStatement(new File(["date,amount\n2026-04-01,10"], "renamed.xlsx")), /does not match/);
  await assert.rejects(readStatement(new File(["example"], "unknown.txt")), /under 8 MB/);
  await assert.rejects(readStatement(new File([new Uint8Array(8 * 1024 * 1024 + 1)], "oversized.csv")), /under 8 MB/);
});
