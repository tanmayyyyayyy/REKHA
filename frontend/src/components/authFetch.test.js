import assert from "node:assert/strict";
import test from "node:test";

async function runAuthFetch(mockFetch, token, url) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await mockFetch(url, { headers });
  if (res.status === 401) throw new Error("Sign in required (401). Please authenticate to access intelligence APIs.");
  if (res.status === 403) throw new Error("Insufficient permissions (403) for this intelligence resource.");
  if (res.status === 429) throw new Error("Rate limit exceeded (429). Please wait before retrying.");
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json();
}

test("attaches Bearer token when present", async () => {
  let seenAuth = "";
  const data = await runAuthFetch(
    async (_url, opts) => {
      seenAuth = opts.headers.Authorization;
      return { ok: true, status: 200, json: async () => ({ model_loaded: true }) };
    },
    "tok_123",
    "/api/v1/ml/model/status"
  );
  assert.equal(seenAuth, "Bearer tok_123");
  assert.equal(data.model_loaded, true);
});

test("maps 401, 403, and 429 to explicit errors", async () => {
  await assert.rejects(
    () => runAuthFetch(async () => ({ ok: false, status: 401 }), "", "/api/v1/intelligence/history"),
    /401/
  );
  await assert.rejects(
    () => runAuthFetch(async () => ({ ok: false, status: 403 }), "tok", "/api/v1/ml/monitoring"),
    /403/
  );
  await assert.rejects(
    () => runAuthFetch(async () => ({ ok: false, status: 429 }), "tok", "/api/v1/ml/predict"),
    /429/
  );
});

