import { MAX_COLUMNS, MAX_FILE_BYTES, MAX_ROWS } from "./normalize.js";

export class StatementPasswordRequired extends Error {}

const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const starts = (bytes, signature) => signature.every((byte, i) => bytes[i] === byte);

function checkZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let footer = bytes.length - 22;
  for (; footer >= Math.max(0, bytes.length - 65557); footer--) {
    if (view.getUint32(footer, true) === 0x06054b50 &&
        footer + 22 + view.getUint16(footer + 20, true) === bytes.length) break;
  }
  if (footer < Math.max(0, bytes.length - 65557)) throw new Error("Invalid XLSX archive");
  let cursor = view.getUint32(footer + 16, true);
  const entries = view.getUint16(footer + 10, true);
  const end = cursor + view.getUint32(footer + 12, true);
  let expansion = 0;
  if (entries > 500 || end > footer || view.getUint16(footer + 4, true) || view.getUint16(footer + 6, true)) {
    throw new Error("Workbook archive exceeds supported limits");
  }
  for (let i = 0; i < entries; i++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error("Invalid workbook archive");
    expansion += view.getUint32(cursor + 24, true);
    if (expansion > 32 * 1024 * 1024) throw new Error("Workbook expands beyond 32 MB");
    cursor += 46 + view.getUint16(cursor + 28, true) + view.getUint16(cursor + 30, true) + view.getUint16(cursor + 32, true);
  }
  if (cursor !== end) throw new Error("Invalid workbook archive directory");
}

async function workbook(bytes, format, password) {
  if (format === "XLSX") checkZip(bytes);
  const xlsx = await import("xlsx");
  let book;
  try {
    book = xlsx.read(bytes, { type: "array", sheets: 0, cellDates: true, sheetRows: MAX_ROWS + 102,
      dense: true, WTF: false, ...(password ? { password } : {}) });
  } catch (error) {
    if (/password|encrypt/i.test(error.message)) {
      if (!password) throw new StatementPasswordRequired("This workbook may require its statement password.");
      throw new Error("Workbook could not be unlocked. Try the correct password or export an unprotected CSV or XLSX locally.");
    }
    throw new Error("Could not read the workbook");
  }
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet?.["!ref"]) throw new Error("The first worksheet is empty");
  const range = xlsx.utils.decode_range(sheet["!ref"]);
  if (range.e.c - range.s.c >= MAX_COLUMNS) throw new Error("Statement exceeds 100 columns");
  if (range.e.r - range.s.r > MAX_ROWS + 100) throw new Error("Statement exceeds the row limit");
  return xlsx.utils.sheet_to_json(sheet, { header: 1, defval: "", blankrows: true });
}

async function pdf(bytes, password, progress) {
  const lib = await import("pdfjs-dist");
  const { default: worker } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  lib.GlobalWorkerOptions.workerSrc = worker;
  const task = lib.getDocument({ data: bytes, password: password || undefined,
    isEvalSupported: false, useSystemFonts: false, disableFontFace: true });
  const rows = [];
  try {
    const doc = await task.promise;
    if (doc.numPages > 60) throw new Error("Use a PDF with 60 pages or fewer");
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      const lines = new Map();
      for (const item of content.items) {
        if (!item.str?.trim() || !item.transform) continue;
        const y = Math.round(item.transform[5] / 2) * 2;
        if (!lines.has(y)) lines.set(y, []);
        lines.get(y).push(item);
      }
      if (!lines.size) throw new Error("A scanned PDF page has no readable text. Run OCR locally and use a verified CSV export.");
      for (const [, cells] of [...lines].sort((a,b) => b[0] - a[0])) {
        const row = [];
        let end = -Infinity;
        for (const cell of cells.sort((a,b) => a.transform[4] - b.transform[4])) {
          if (row.length && cell.transform[4] - end < 8) row[row.length - 1] += " " + cell.str.trim();
          else row.push(cell.str.trim());
          end = cell.transform[4] + cell.width;
        }
        rows.push(row);
        if (rows.length > MAX_ROWS + 100) throw new Error("PDF exceeds the row limit");
      }
      page.cleanup();
      progress(35 + Math.round(55 * number / doc.numPages));
    }
    return rows;
  } catch (error) {
    if (error.name === "PasswordException") throw new StatementPasswordRequired(
      password ? "Incorrect PDF password. Try again." : "Enter the statement password to decrypt the PDF in this tab.");
    if (error.name === "InvalidPDFException") throw new Error("Invalid PDF");
    throw error;
  } finally {
    await task.destroy();
  }
}

export async function readStatement(file, { password = "", progress = () => {} } = {}) {
  const extension = file.name.toLowerCase().split(".").at(-1);
  if (!["csv", "xlsx", "xls", "pdf"].includes(extension) || !file.size || file.size > MAX_FILE_BYTES) {
    throw new Error("Choose a CSV, XLSX, XLS or PDF file under 8 MB");
  }
  progress(10);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
  progress(30);
  let matrix;
  let format = extension.toUpperCase();
  if (extension === "csv") {
    let decoded;
    try { decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch { throw new Error("CSV must be UTF-8 encoded"); }
    if (decoded.includes("\0") || /^\s*</.test(decoded)) throw new Error("Unsupported CSV content");
    const { default: Papa } = await import("papaparse");
    const parsed = Papa.parse(decoded, { skipEmptyLines: false, preview: MAX_ROWS + 101 });
    const errors = parsed.errors.filter(error => error.code !== "UndetectableDelimiter");
    if (errors.length || ![",", ";", "\t"].includes(parsed.meta.delimiter)) throw new Error("Could not parse the delimited statement");
    matrix = parsed.data;
  } else if (extension === "pdf") {
    if (!starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) throw new Error("File extension does not match PDF content");
    matrix = await pdf(bytes, password, progress);
  } else {
    const compound = starts(bytes, ole);
    if (!(extension === "xls" ? compound : compound || starts(bytes, [0x50, 0x4b, 0x03, 0x04]))) {
      throw new Error("File extension does not match an Excel workbook");
    }
    if (extension === "xlsx" && compound) format = "XLSX";
    matrix = await workbook(bytes, compound ? "OLE" : format, password);
  }
  if (matrix.length < 2 || matrix.length > MAX_ROWS + 100 || matrix.some(row => row.length > MAX_COLUMNS)) {
    throw new Error("Expected a header and transaction rows within the file limits");
  }
  progress(100);
  return { matrix, digest, format };
}
