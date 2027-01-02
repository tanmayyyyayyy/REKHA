import { expect, test } from "@playwright/test";

test("IntelligenceLab renders ML status, monitoring health, and fraud network graph", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("rekha_token", "e2e_tok"));

  await page.route("**/api/v1/ml/model/status", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ model_loaded: true, benchmark_note: "Synthetic PaySim benchmark" }) })
  );
  await page.route("**/api/v1/ml/model/metrics", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        available: true,
        metrics: { precision: 1, recall: 0.9995, pr_auc: 1, roc_auc: 1 },
        shap_mean_abs_importance: { orig_balance_delta: 3.67 },
      }),
    })
  );
  await page.route("**/api/v1/ml/monitoring", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        model_version: "paysim_xgb_v1",
        graph_backend: "in_memory_fallback",
        prediction_count: 4,
        investigation_count: 2,
        avg_latency_ms: 1.5,
        risk_distribution: { LOW: 2, MEDIUM: 1, HIGH: 1, CRITICAL: 0 },
      }),
    })
  );
  await page.route("**/api/v1/ml/monitoring/health", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        database: { dialect: "postgresql", status: "ok" },
        graph: { backend: "in_memory_fallback", status: "fallback_only" },
      }),
    })
  );
  await page.route("**/api/v1/ml/monitoring/history*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        interval: "daily",
        items: [{ bucket: "2027-01-02", predictions: 4, investigations: 2, avg_latency_ms: 1.5 }],
      }),
    })
  );
  await page.route("**/api/v1/graph/rings*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        backend: "in_memory_fallback",
        shared_payees: [{ entity: "mule@upi", account_count: 2, kind: "shared_payee" }],
        shared_devices: [{ entity: "dev_x", account_count: 2, kind: "shared_device" }],
      }),
    })
  );
  await page.route("**/api/v1/intelligence/history*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            investigation_id: "INV_E2E_1",
            payee_upi_id: "mule@upi",
            human_approval_required: true,
            graph_findings: { backend: "in_memory_fallback" },
            unified_assessment: { transaction_id: "TXN_E2E_1", final_risk: "HIGH", risk_score: 80, recommended_action: "HOLD_FOR_REVIEW", human_approval_required: true },
          },
        ],
      }),
    })
  );

  await page.goto("/intelligence");
  await expect(page.getByText("Model Loaded (fraud_xgb.json)")).toBeVisible();
  await expect(page.getByText("Historical Monitoring & Health")).toBeVisible();
  await expect(page.getByText("Interactive Fraud Network")).toBeVisible();
  await expect(page.getByText("fallback_only")).toBeVisible();
  await page.getByRole("button", { name: /mule@upi/i }).click();
  await expect(page.getByText("Shared Beneficiary")).toBeVisible();
});

test("IntelligenceLab surfaces 401 when unauthenticated", async ({ page }) => {
  await page.route("**/api/v1/ml/model/status", (route) => route.fulfill({ status: 401 }));
  await page.route("**/api/v1/ml/model/metrics", (route) => route.fulfill({ status: 401 }));
  await page.goto("/intelligence");
  await expect(page.getByText(/Sign in required \(401\)/i)).toBeVisible();
});

test("IntelligenceLab surfaces 403 and 429 API errors", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("rekha_token", "e2e_tok"));
  await page.route("**/api/v1/ml/model/status", (route) => route.fulfill({ status: 403 }));
  await page.route("**/api/v1/ml/model/metrics", (route) => route.fulfill({ status: 403 }));
  await page.route("**/api/v1/ml/monitoring", (route) => route.fulfill({ status: 429 }));
  await page.route("**/api/v1/ml/monitoring/health", (route) => route.fulfill({ status: 403 }));
  await page.route("**/api/v1/ml/monitoring/history*", (route) => route.fulfill({ status: 429 }));
  await page.route("**/api/v1/graph/rings*", (route) => route.fulfill({ status: 403 }));
  await page.route("**/api/v1/intelligence/history*", (route) => route.fulfill({ status: 403 }));
  await page.goto("/intelligence");
  await expect(page.getByText(/Insufficient permissions \(403\)/i).first()).toBeVisible();
  await expect(page.getByText(/Rate limit exceeded \(429\)/i).first()).toBeVisible();
});

test("IntelligenceLab handles empty graph and empty monitoring history", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("rekha_token", "e2e_tok"));
  await page.route("**/api/v1/ml/model/status", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ model_loaded: false }) })
  );
  await page.route("**/api/v1/ml/model/metrics", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ available: false }) })
  );
  await page.route("**/api/v1/ml/monitoring", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ model_version: "paysim_xgb_v1", graph_backend: "in_memory_fallback", prediction_count: 0, avg_latency_ms: 0, risk_distribution: {} }) })
  );
  await page.route("**/api/v1/ml/monitoring/health", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ database: { dialect: "sqlite", status: "ok" }, graph: { backend: "in_memory_fallback", status: "fallback_only" } }) })
  );
  await page.route("**/api/v1/ml/monitoring/history*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ interval: "daily", items: [] }) })
  );
  await page.route("**/api/v1/graph/rings*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ backend: "in_memory_fallback", shared_payees: [], shared_devices: [] }) })
  );
  await page.route("**/api/v1/intelligence/history*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) })
  );
  await page.goto("/intelligence");
  await expect(page.getByText("Model Unavailable")).toBeVisible();
  await expect(page.getByText("No historical monitoring events recorded yet.")).toBeVisible();
  await expect(page.getByText("No shared beneficiary or device nodes available for the current graph data.")).toBeVisible();
});

test("FraudNetworkGraph filters by Payees and Devices", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("rekha_token", "e2e_tok"));
  await page.route("**/api/v1/ml/model/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ model_loaded: true }) }));
  await page.route("**/api/v1/ml/model/metrics", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ available: false }) }));
  await page.route("**/api/v1/ml/monitoring", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ model_version: "paysim_xgb_v1", graph_backend: "neo4j", prediction_count: 1, avg_latency_ms: 1, risk_distribution: {} }) }));
  await page.route("**/api/v1/ml/monitoring/health", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ database: { dialect: "postgresql", status: "ok" }, graph: { backend: "neo4j", status: "live" } }) }));
  await page.route("**/api/v1/ml/monitoring/history*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ interval: "daily", items: [] }) }));
  await page.route("**/api/v1/graph/rings*", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        backend: "neo4j",
        shared_payees: [{ entity: "mule@upi", account_count: 2, kind: "shared_payee" }],
        shared_devices: [{ entity: "dev_x", account_count: 2, kind: "shared_device" }],
      }),
    })
  );
  await page.route("**/api/v1/intelligence/history*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) }));

  await page.goto("/intelligence");
  await page.getByRole("button", { name: "Payees", exact: true }).click();
  await expect(page.getByRole("button", { name: /mule@upi/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /dev_x/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Devices", exact: true }).click();
  await expect(page.getByRole("button", { name: /dev_x/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /mule@upi/i })).toHaveCount(0);
});

test("SMS and Phishing URL analyzers display API findings and unavailable feed status", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("rekha_token", "e2e_tok"));
  await page.route("**/api/v1/ml/**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [], model_loaded: true }) }));
  await page.route("**/api/v1/graph/rings*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ backend: "in_memory_fallback", shared_payees: [], shared_devices: [] }) }));
  await page.route("**/api/v1/intelligence/history*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await page.route("**/api/v1/scam/sms/analyze", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ threat_type: "HIGH_RISK_SMS_SCAM", risk_score: 85, detection_source: "rekha_sms_engine_v1", external_feed_status: "unavailable", requires_human_review: true }) })
  );
  await page.route("**/api/v1/scam/url/analyze", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ threat_type: "PHISHING_URL_SUSPECTED", risk_score: 30, external_feed_status: "unavailable" }) })
  );

  await page.goto("/intelligence");
  await page.getByPlaceholder("Paste SMS text to analyze…").fill("Share OTP now");
  await page.getByRole("button", { name: "Analyze SMS" }).click();
  await expect(page.getByText("HIGH_RISK_SMS_SCAM")).toBeVisible();

  await page.getByPlaceholder("https://example.com/verify").fill("http://192.0.2.9/kyc");
  await page.getByRole("button", { name: "Analyze URL" }).click();
  await expect(page.getByText("PHISHING_URL_SUSPECTED")).toBeVisible();
});

