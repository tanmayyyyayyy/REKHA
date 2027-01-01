# REKHA 2.0 — Codex Development Plan

> **Lakshman Rekha for Your Money — Predict. Prevent. Protect. Recover.**

An explainable, AI-powered financial safety ecosystem that detects scam preparation, understands customer behaviour, identifies suspicious payment networks, prevents potential financial losses, and assists victims in fraud recovery.

---

## Status Against Current Repository (`main`)

| Phase | Scope | Repo Status |
| --- | --- | --- |
| **Phase 0** | Architecture, roadmap, contracts, feature flags (`VITE_REKHA_V2_*`) | Merged (PR #4) |
| **Phase 1** | Local encrypted bank statement ingestion (CSV / XLS / XLSX) | Merged (PR #5) |
| **Phase 2** | Personal financial analytics dashboard & PDF report export | Merged (PR #6) |
| **Phase 3+** | Hybrid AI engine, multimodal scam detector, family protection, dynamic graph, recovery centre | Planned below |

All REKHA 2.0 statement/analytics routes remain **behind feature flags** (`VITE_REKHA_V2_ENABLED`, `VITE_REKHA_V2_STATEMENT_IMPORT`) and are **not enabled** on the public Vercel/Render demo.

---

## Core Upgrades (Build First for Maximum Impact)

1. **Hybrid AI Fraud Detection Engine** — XGBoost + Isolation Forest + existing 72-hour contextual sequence rules + SHAP explanations.
2. **Multimodal Scam Detection** — Screenshots, WhatsApp/SMS, invoices, QR codes, phishing URLs (OCR + NLP intent/urgency detection).
3. **Personalized Behavioural Fraud Detection** — Learn each user's normal amounts, trusted payees, frequency, and device/session patterns.
4. **Family & Elderly Customer Protection** — Consent-based trusted contacts, configurable limits, and independent verification for suspicious transfers.
5. **Dynamic Fraud Intelligence Network** — Evidence-based recipient reputation scoring, distinct-account report validation, and NetworkX/Neo4j mule cluster detection.

---

## Phase-by-Phase Roadmap (8-Week Estimate)

1. **Week 1 — Strengthen Existing Architecture**
   - Security audit, DB hardening, auth/RBAC validation, rate limiting, automated tests.
   - Never collect UPI PINs, OTPs, or banking passwords.
   - Disable demo credentials and simulated endpoints in production.
2. **Week 2–3 — Hybrid AI Engine**
   - Datasets: PaySim, IEEE-CIS, Credit Card Fraud, SMS Spam Collection, PhishTank, AMLSim, plus a separate India-specific synthetic UPI evaluation set.
   - Baseline comparison: **Transaction-only** vs **72-hour contextual engine** vs **Hybrid AI (XGBoost + Isolation Forest + rules)**.
   - Metrics: Fraud Recall, Precision, PR-AUC, False Positive Rate, Early Detection Rate, Detection Lead Time, Financial Loss Prevented, P95 Latency.
3. **Week 4 — Multimodal Scam Intelligence**
   - Upgrade screenshot/invoice OCR (Tesseract → PaddleOCR where supported), URL phishing checks, refund-vs-outgoing QR mismatch, and invoice payee verification.
   - Consented call transcript analysis (Whisper) for digital arrest / fake police / fake bank officer / OTP requests.
4. **Week 5 — Personal & Family Protection**
   - Per-user behavioural baseline profiles, trusted recipients, adaptive cooling-off periods, small-payment trap detection, and consent-based Guardian mode with appeal/independent verification.
5. **Week 6 — Dynamic Fraud Intelligence Network**
   - Link reported UPI IDs, phone numbers, domains, and transaction edges with distinct-account verification to prevent malicious false reporting.
6. **Week 7 — Customer Protection Experience**
   - Regional-language AI safety assistant (8 Indian languages already supported on `/check` UI + sidebar), voice alerts, accessible dashboard, and Emergency Recovery Centre (`1930`, `cybercrime.gov.in`, `Chakshu`, evidence PDF/CSV export).
7. **Week 8 — Evaluation & Deployment**
   - Benchmarks, security testing, latency profiling, model monitoring (MLflow), Docker/CI, and safe rollout.

---

## Security & Safety Requirements (Non-Negotiable)

- Never collect UPI PINs, OTPs, or banking passwords.
- Use secure authentication, encryption, and rate limiting.
- Prevent malicious community reports from damaging innocent recipients' reputations.
- Obtain explicit consent for personal data, statement ingestion, and family monitoring.
- Provide appeal and independent verification mechanisms.
- Disable demo credentials and simulated endpoints in production.
- Do **not** allow an LLM to independently approve or block payments.
- Clearly distinguish customer warnings from actual bank-enforced holds.

---

## Recommended Tech Stack Extensions

- **Frontend:** React, Vite, Tailwind CSS, PWA (existing)
- **Backend:** FastAPI, Python, PostgreSQL (existing)
- **ML / Explainability:** Scikit-learn, XGBoost, LightGBM, Isolation Forest, SHAP
- **NLP / OCR / Speech:** Hugging Face (DistilBERT / IndicBERT), PaddleOCR / Tesseract, Whisper
- **Graph / Infra:** NetworkX (existing) → Neo4j (optional), Redis, Celery, MLflow, Pytest, Playwright

---

## Codex Master Prompt

```text
You are working inside the existing REKHA repository (React + Vite + FastAPI + Python).
Do NOT rebuild or break existing features, tests, or the 72-hour contextual sequence engine.
Keep REKHA 2.0 personal statement/analytics features behind existing feature flags
(VITE_REKHA_V2_ENABLED, VITE_REKHA_V2_STATEMENT_IMPORT).

Priorities:
1. Hybrid AI engine (XGBoost + Isolation Forest + existing 72h rules + SHAP explanations).
2. Multimodal scam detection (screenshots, messages, QR, invoices, URLs).
3. Personalized behavioural baselines per user.
4. Consent-based family protection & adaptive cooling-off.
5. Dynamic fraud intelligence network with distinct-account report validation.

Always run:
- cd backend && python3 -m pytest -q
- cd frontend && npm test && npm run build
before completing each phase. Clearly label synthetic vs real-world metrics.
```

