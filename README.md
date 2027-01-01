# REKHA — Real-Time Payment Fraud Defence & Human Accountability

> **REKHA spots the preparation behind a scam, not just the last payment, and tells the user why in their language.**

**Live Demo:**
- **Frontend (Vercel):** https://rekha-app-omega.vercel.app
- **Backend API (Render):** https://rekha-sb06.onrender.com

REKHA is a real-time UPI & digital payment fraud defence prototype built for **consumers, banks, wallets, and merchants**. It combines a pre-payment risk check, a 72-hour bank-side contextual sequence engine, a merchant checkout API (`/v1/assess`), a role-based investigation queue, and a tamper-evident SHA-256 audit ledger.

---

## Why REKHA?

Most payment fraud tools only inspect the final transaction. Social-engineering scams like **Digital Arrest** unfold over days—coercing victims to break a fixed deposit, add a new beneficiary, raise their payment limit, and disable safety rules before making a transfer.

REKHA separates **Risk Scoring**, **Contextual Sequence Rules**, and **Human-Controlled Intervention**:
1. **Landing Page (`/`)**: Animated 72-hour coercion timeline with Pause/Play, English/हिन्दी toggle, 1-2-3 quick-start guide, 5-module showcase, and **Emergency (1930)** button.
2. **Consumer Pre-Payment Check (`/check`)**: Checks `PAY`, `QR` (`upi://pay?...`), and `COLLECT_REQUEST` (including empty-note collect requests from new payees) in **English and हिन्दी** (with voice readout), plus a phrase-based **Scam Message Checker** (`/api/message-check`) and **"I already paid"** help guide.
3. **Emergency Help (`1930`) & Report Scam**: Available on every page—1-click `tel:1930`, `cybercrime.gov.in`, **Chakshu** (`sancharsaathi.gov.in`), and a **Report Scam Number / UPI ID** modal (`POST /api/reports`) logged to the SHA-256 audit ledger.
4. **72-Hour Contextual Sequence Engine**: Detects `FD_LIQUIDATION + NEW_BENEFICIARY + LIMIT_INCREASE` within 72 hours and escalates to **Independent Verification / Bank Hold**, even if a coached victim answers "No" to all self-reported questions.
5. **Merchant Checkout (`/checkout`)**: Partner integration calling `POST /v1/assess` with `X-API-Key` and `Idempotency-Key`, returning **ALLOW**, **WARN**, or **HOLD** with plain-language reasons.
6. **Demo Centre (`/demo`)**: Interactive step-by-step simulations for **Fake Collect** and **Digital Arrest (Silent Guardian)**, plus an admin-gated 72-hour simulated bank feed.
7. **Investigation Queue & SHA-256 Audit Ledger (`/cases`)**: Role-based workflow (`admin`, `guardian`, `bank_reviewer`) where decisions are recorded in a persistent, hash-chained audit ledger (`GET /api/audit/verify`). Only `admin` and `guardian` can `HOLD`, `APPROVE`, or `REJECT` cases; `bank_reviewer` can inspect, add notes, and `ESCALATE`.
8. **Intelligence Lab (`/intelligence`)**: Risk evolution timeline, counterfactual explanations, synthetic ablation study, and a NetworkX scam relationship graph.

---

## Architecture

```mermaid
flowchart TD
    subgraph Channels["Client & Partner Channels"]
        C["Consumer PWA (/, /check, /demo)<br/>PAY · QR · COLLECT_REQUEST · Message Check"]
        M["Merchant Checkout (/checkout)<br/>POST /v1/assess (X-API-Key, Idempotency-Key)"]
        R["Report Scam & Emergency (1930)<br/>POST /api/reports · Chakshu · cybercrime.gov.in"]
    end

    subgraph Engine["FastAPI Risk Engine (backend/main.py)"]
        L1["Layer 1: Single Payment Intelligence<br/>Collect abuse · Watchlist · Per-user median & payee history · QR"]
        L2["Layer 2: 72h Contextual Sequence Engine<br/>FD_LIQUIDATION + NEW_BENEFICIARY + LIMIT_INCREASE + SAFETY_RULE_DISABLED"]
        OV["Policy Overrides<br/>Self-reported coercion (No points added) · Community-Flagged (2+ reports)"]
    end

    subgraph Governance["Human Accountability & Storage"]
        UI["Plain-Language Alert (EN / हिन्दी + Voice)<br/>No warning signs · Verify first · Don't pay yet"]
        Q["Investigation Queue (/cases)<br/>RBAC: admin · guardian · bank_reviewer"]
        DB[("SQLite / PostgreSQL 16<br/>Cases · Checks · Users · Revoked Tokens")]
        LED[("SHA-256 Audit Ledger<br/>GET /api/audit/verify")]
    end

    C --> L1
    M --> L1
    R --> OV
    L1 --> L2
    L2 --> OV
    OV --> UI
    OV --> Q
    Q --> DB
    Q --> LED
    OV --> LED
```

- **Backend**: Python 3.13, FastAPI, SQLAlchemy (SQLite local / PostgreSQL 16 in Docker), NetworkX, custom HMAC-signed tokens & PBKDF2 password hashing.
- **Frontend**: React 18.3, Vite, Tailwind CSS, Lucide Icons, `html5-qrcode`.

---

## Quick Start

### Option 1: Docker Compose (Local Demo Only)

> **Security Warning:** `docker-compose.yml` sets `DEMO_MODE=true` with default demo passwords. **Do not host this configuration publicly.**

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

### Use the demo on a phone

Keep the backend running on the laptop. On a trusted Wi-Fi network, start the frontend with:

~~~bash
cd frontend
npm run dev -- --host 0.0.0.0 --port 5173
~~~

Open the Vite **Network** URL on a phone connected to the same Wi-Fi. The browser uses the frontend host for API requests. If the phone cannot connect, check the laptop's inbound firewall and whether the network allows devices to reach each other.

For an ordinary HTTP network URL, use **Upload QR photo** or paste the UPI link. Live camera scanning requires trusted HTTPS on phones. For a hosted demo, route both the web app and its API paths through the same HTTPS origin. Use only synthetic data in demo mode.

## Demo Login & 2-Minute Demo Script

Demo accounts are only active when `DEMO_MODE=true`:
- **Admin**: `admin` / `admin123` (can load/clear the 72h bank feed and manage/hold/approve/reject cases)
- **Guardian**: `guardian1` / `guard123` (can hold/approve/reject cases)
- **Bank Reviewer**: `reviewer1` / `rev123` (can view, add notes, and escalate cases)

**Suggested Demo Flow:**
1. **Clean Payment (`/`)**: Enter `friend@okicici`, `₹500`, answer **No** to all 3 questions → `"No warning signs found."`
2. **Load 72h Bank Feed (`/cases` → `/demo`)**: Sign in as `admin` / `admin123` on `/cases`, go to `/demo`, and click **72h Bank Feed: Load Events**.
3. **Coerced Victim (`/`)**: Submit the exact same `₹500` payment with all 3 answers **No** → REKHA still shows **"Don't pay yet"** with all 4 bank-feed reasons (in English & हिन्दी).
4. **Merchant Checkout (`/checkout`)**: Click **55-pt Slow-Prep Coercion (Hold)** → **Pay Now** → **HOLD** (`Payment held for bank review`) with plain-language reasons.
5. **Audit Trail (`/cases`)**: Hold a case and verify `"Chain Verified"` in the SHA-256 Audit Ledger.

---

## Live checkout walkthrough

Open **Merchant Checkout → Live risk update** in local demo mode.

1. Select **Start coercion scenario** or **Start legitimate look-alike**. Both begin with an ALLOW assessment for the same simulated ₹50,000 payment.
2. Select **Simulate bank limit increase**. The open checkout fetches the updated assessment automatically. The coercion case moves to HOLD. The look-alike moves to WARN and can be confirmed after the user acknowledges independent verification.
3. An updated assessment invalidates an earlier confirmation request. A simulated HOLD requires reviewer intervention and cannot be confirmed from checkout.

The demo polls the backend about every 750 ms while the checkout is open. Demo checkout sessions expire after ten minutes and are stored in the running server process.

## Testing & Verification

```bash
# Backend (40 tests: RBAC, 72h sequence, coached-victim, collect requests, payee history, community-flagged UPI, audit tampering, partner API)
cd backend && python3 -m pytest -v

# Frontend production build
cd frontend && npm run build
```

---

### Compare payment-only scoring with timeline scoring

From the repository root, run the following with the backend environment active.

~~~bash
python backend/scripts/eval_50_scenarios.py
~~~

The comparison reports missed scams, false alerts by legitimate scenario group, p95 in-process scoring time, and early detections before the simulated payment. It uses 50 synthetic scenarios. The timing excludes network and database work.

## Documentation & Media

- [Threat Model & Limitations](docs/THREATS.md)
- [Bank & Partner Integration Guide](docs/BANK_INTEGRATION.md)
- **Demo Video**: [REKHA_demo_final.mp4](docs/REKHA_demo_final.mp4) (narrated 8-step 1080p walkthrough with smooth 4K-oversampled zoom & 1.40x slow-motion)
- **Screenshots**: *(Add English/Hindi warning and Merchant HOLD screenshots)*

---

## Prototype Scope & Honest Limitations

REKHA is a **hackathon / sandbox prototype**, not production banking infrastructure:
- **Synthetic data**: Ablation metrics and demo scenarios use synthetic timelines, not real-world bank accuracy.
- **Simulated bank feed**: A standalone PWA cannot observe FD liquidations or limit changes; in production, the bank's core system feeds `/v1/assess`.
- **Advisory vs. blocking**: The consumer PWA advises the user (`Don't pay yet`); actual payment blocking requires bank/PSP integration.
- **Static scam graph**: The NetworkX mule graph in Intelligence Lab is seeded with synthetic links for illustration.
- **Message checker**: Uses phrase-based matching with Hinglish negation awareness, which can miss reworded scams.

## Lakshman Bank demo

Open http://localhost:5173/lakshman with the backend in demo mode. Add Example Merchant (merchant@demo), then review a 500 rupee transfer without confirming. Liquidate the demo fixed deposit and raise the per-transfer limit to 300000 rupees. Review the same transfer again to see REKHA move from ALLOW (15) to HOLD (55). Check the statement for the FD credit. A held transfer does not debit the account.

Accounts are isolated in memory and expire after one hour. Restarting the backend clears them. Use example data only.

## Scam detection demo

- Payment Check: paste a demo payment URI with pa=replacement@demo and an amount, then open Compare a message or invoice. Use "Scan this QR to receive your refund" and original@demo as the original invoice UPI ID. Check the outgoing direction and both destinations in the result. Compare with "Your refund has been credited" and a matching invoice payee.
- Lakshman Bank: add a new beneficiary and confirm a simulated 100 rupee transfer. Then review a 50000 rupee transfer to the same beneficiary within one hour. REKHA requires independent verification and shows the earlier debit.
- Investigation Queue: sign in as an admin or bank reviewer and load Reported UPI destinations. Two distinct signed-in demo accounts reporting the same destination produce a community warning. Anonymous submissions do not count toward that warning. Repeated submissions from the same account within 30 days are counted once. Reviewer status records an evidence check and does not certify the destination.
