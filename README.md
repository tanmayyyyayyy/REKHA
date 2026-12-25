# REKHA — Real-Time Payment Fraud Defence & Human Accountability

> **REKHA spots the preparation behind a scam, not just the last payment, and tells the user why in their language.**

REKHA is a real-time UPI & digital payment fraud defence prototype built for **consumers, banks, wallets, and merchants**. It combines a pre-payment risk check, a 72-hour bank-side contextual sequence engine, a merchant checkout API (`/v1/assess`), a role-based investigation queue, and a tamper-evident SHA-256 audit ledger.

---

## Why REKHA?

Most payment fraud tools only inspect the final transaction. Social-engineering scams like **Digital Arrest** unfold over days—coercing victims to break a fixed deposit, add a new beneficiary, raise their payment limit, and disable safety rules before making a transfer.

REKHA separates **Risk Scoring**, **Contextual Sequence Rules**, and **Human-Controlled Intervention**:
1. **Consumer Pre-Payment Check (`/`)**: Flags risky UPI IDs, fake collect requests, QR links, and active call/screen-share coercion in **English and हिन्दी** (with voice readout).
2. **72-Hour Contextual Sequence Engine**: Detects `FD_LIQUIDATION + NEW_BENEFICIARY + LIMIT_INCREASE` within 72 hours and escalates to **Independent Verification / Bank Hold**, even if a coached victim answers "No" to all self-reported questions.
3. **Merchant Checkout (`/checkout`)**: Partner integration calling `POST /v1/assess` with `X-API-Key` and `Idempotency-Key`, returning **ALLOW**, **WARN**, or **HOLD** with plain-language reasons.
4. **Demo Centre (`/demo`)**: Interactive step-by-step simulations for **Fake Collect** and **Digital Arrest (Silent Guardian)**, plus an admin-gated 72-hour simulated bank feed.
5. **Investigation Queue & SHA-256 Audit Ledger (`/cases`)**: Role-based workflow (`admin`, `guardian`, `investigator`) where decisions (`HOLD`, `APPROVE`, `REJECT`, `ESCALATE`) are recorded in a persistent, hash-chained audit ledger (`GET /api/audit/verify`).
6. **Intelligence Lab (`/intelligence`)**: Risk evolution timeline, counterfactual explanations, synthetic ablation study, and a NetworkX scam relationship graph.

---

## Architecture

```text
Consumer PWA / Merchant Checkout (/v1/assess)
        │
        ▼
FastAPI Risk Engine (Layer 1: Payment + Layer 2: 72h Sequence)
        │
        ├──► Pre-Payment Warning (EN / HI + Voice)
        ├──► Investigation Queue (RBAC: Admin / Guardian / Investigator)
        └──► Persistent SQLite / PostgreSQL + SHA-256 Audit Ledger
```

- **Backend**: Python 3.13, FastAPI, SQLAlchemy (SQLite local / PostgreSQL 16 in Docker), NetworkX, PyJWT/PBKDF2.
- **Frontend**: React 19, Vite, Tailwind CSS, Lucide Icons, `html5-qrcode`.

---

## Quick Start

### Option 1: Docker Compose (Recommended for Full Stack)

```bash
docker compose up --build -d
```

- **Frontend**: `http://localhost:5173`
- **Backend API Docs**: `http://localhost:8000/docs`
- **Health Check**: `http://localhost:8000/api/health`

### Option 2: Local Development

**Backend:**
```bash
cd backend
pip install -r requirements.txt
DEMO_MODE=true python3 -m uvicorn main:app --host 0.0.0.0 --port 8000
```

**Frontend:**
```bash
cd frontend
npm install
npm run dev -- --port 5173
```

---

## Testing & Verification

```bash
# Backend (35 tests: RBAC, 72h sequence, coached-victim, audit tampering, partner API)
cd backend && python3 -m pytest -v

# Frontend production build
cd frontend && npm run build
```

---

## Prototype Scope & Honest Limitations

REKHA is a **hackathon / sandbox prototype**, not production banking infrastructure:
- **Synthetic data**: Ablation metrics and demo scenarios use synthetic timelines, not real-world bank accuracy.
- **Simulated bank feed**: A standalone PWA cannot observe FD liquidations or limit changes; in production, the bank's core system feeds `/v1/assess`.
- **Advisory vs. blocking**: The consumer PWA advises the user (`Don't pay yet`); actual payment blocking requires bank/PSP integration.
- **Static scam graph**: The NetworkX mule graph in Intelligence Lab is seeded with synthetic links for illustration.
- **Message checker**: Uses phrase-based matching with Hinglish negation awareness, which can miss reworded scams.
