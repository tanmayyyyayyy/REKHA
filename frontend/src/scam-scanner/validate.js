const MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function validateScannerFile(file, mode) {
  if (!file) return { ok: false, error: "Choose a file." };
  if (!Number.isFinite(file.size) || file.size <= 0) return { ok: false, error: "File is empty or its size is unavailable." };
  if (file.size > MAX_BYTES) return { ok: false, error: "File is larger than 8 MB." };
  if (mode === "qr") return IMAGE_TYPES.has(file.type)
    ? { ok: true, kind: "image" }
    : { ok: false, error: "Choose a PNG, JPEG or WebP QR image." };
  if (file.type === "application/pdf" || file.name?.toLowerCase().endsWith(".pdf")) return { ok: true, kind: "pdf" };
  return IMAGE_TYPES.has(file.type)
    ? { ok: true, kind: "image" }
    : { ok: false, error: "Choose a PNG, JPEG, WebP or PDF file." };
}

export function compareInvoiceDetails(amountMentions, upiIds, proposedAmount, proposedPayee) {
  const amounts = (amountMentions || []).map(value => Number(String(value).replace(/[^\d.]/g, ""))).filter(Number.isFinite);
  const proposed = String(proposedAmount ?? "").trim() ? Number(proposedAmount) : null;
  const hasAmount = proposed !== null && Number.isFinite(proposed) && amounts.length > 0;
  const ids = (upiIds || []).map(value => String(value).trim().toLowerCase()).filter(Boolean);
  const payee = String(proposedPayee ?? "").trim().toLowerCase();
  const hasPayee = Boolean(payee && ids.length);
  const mismatch = (hasAmount && !amounts.some(value => value === proposed)) || (hasPayee && !ids.includes(payee));
  return { mismatch, comparedAmount: hasAmount, comparedPayee: hasPayee, comparable: hasAmount || hasPayee };
}
