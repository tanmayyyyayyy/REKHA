# REKHA — Lakshman Rekha for your money

> **Sandbox Notice:** REKHA is a prototype using synthetic data and a simulated bank. It does not connect to live UPI/NPCI rails and cannot block real payments.

## What REKHA Does
- **Layer 1 (Real-Time Payment Intelligence):** Parses `PAY`, `COLLECT_REQUEST`, and `QR` (`upi://pay`) intents, checks synthetic beneficiary/QR watchlists, unusual amount (`> 3x` median), and frequency (`3+` new-payee tx in 1h).
- **Layer 2 (Multi-Day Sequence Engine):** Scores preparation events inside a `< 72h` window (`FD_LIQUIDATION`, `NEW_BENEFICIARY`, `LIMIT_INCREASE`, `SAFETY_RULE_DISABLED`, `SMALL_TRANSFERS`, `LARGE_FIRST_TRANSFER`), enforces the `TAMPER_FLOOR` (min `60` when both `LIMIT_INCREASE` and `SAFETY_RULE_DISABLED` occur), and applies the `0.4x` planned-payment discount only when declared `24h+` in advance and no tamper floor applies.
- **Duty-of-Care Ledger:** Append-only SHA-256 hash-chained audit log (`GET /api/ledger/verify`).
- **Partner API (`/v1/assess`):** Versioned API with per-partner API keys, idempotency keys, rate limiting, and HMAC-SHA256 signed webhooks.

## Routes
- `/` — Mobile-first PWA (`390px` layout, camera QR scan, 3 coercion questions, WhatsApp family share, English/Hindi).
- `/demo` — Full-screen judge walkthrough (Demo 1: Fake Collect `65 HIGH`, Demo 2: Digital Arrest `90 CRITICAL` with Silent Guardian).
- `http://localhost:8000/docs` — Interactive OpenAPI documentation.

## Quick Start
```bash
# Backend
cd backend && python3 -m uvicorn main:app --port 8000

# Frontend
cd frontend && npm run dev -- --port 5173
```

## Documentation
- [Threat Model & Bypass Analysis](docs/THREATS.md)
- [One-Page Bank Integration Guide](docs/BANK_INTEGRATION.md)

