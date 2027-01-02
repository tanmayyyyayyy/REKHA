import test from "node:test";
import assert from "node:assert/strict";
import { compareInvoiceDetails, validateScannerFile } from "./validate.js";

test("scanner upload validation applies allowed formats and byte limit", () => {
  assert.deepEqual(validateScannerFile({ name: "proof.png", type: "image/png", size: 100 }, "screenshot"), { ok: true, kind: "image" });
  assert.deepEqual(validateScannerFile({ name: "bill.pdf", type: "application/pdf", size: 100 }, "invoice"), { ok: true, kind: "pdf" });
  assert.equal(validateScannerFile({ name: "archive.zip", type: "application/zip", size: 100 }, "invoice").ok, false);
  assert.equal(validateScannerFile({ name: "large.pdf", type: "application/pdf", size: 8 * 1024 * 1024 + 1 }, "invoice").ok, false);
  assert.equal(validateScannerFile({ name: "image.png", type: "image/png", size: 100 }, "qr").ok, true);
  assert.equal(validateScannerFile({ name: "bill.pdf", type: "application/pdf", size: 100 }, "qr").ok, false);
});

test("invoice comparisons separate matching, mismatch and unavailable document fields", () => {
  assert.deepEqual(compareInvoiceDetails(["₹2,500"], ["shop@okaxis"], "2500.00", "SHOP@OKAXIS"), {
    mismatch: false, comparedAmount: true, comparedPayee: true, comparable: true,
  });
  assert.equal(compareInvoiceDetails(["₹2,500"], ["shop@okaxis"], "2000", "other@okaxis").mismatch, true);
  assert.equal(compareInvoiceDetails([], [], "2000", "other@okaxis").comparable, false);
});
