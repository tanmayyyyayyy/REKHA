# REKHA One-Page Bank & UPI Integration Guide

1. **Authenticate:** Use your sandbox API key (`X-API-Key: pk_sandbox_bank_alpha`).
2. **Assess Pre-Authorisation:** Call `POST /v1/assess` with `layer1` (UPI intent, amount, payee) and `layer2` (72h sequence events) before the user enters their UPI PIN.
3. **Act on Risk Level:**
   - `LOW (<30)`: Allow payment.
   - `MEDIUM (30-59)`: Show plain-English warning + extra verification.
   - `HIGH (60-79)`: Strong warning + notify Guardian + queue bank review.
   - `CRITICAL (80+)`: Place simulated bank hold; only bank reviewer can release.
4. **Verify Webhooks:** Check `webhook_signature` (HMAC-SHA256) on hold and Guardian decisions.

