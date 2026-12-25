# REKHA Threat Model & Bypass Analysis

> **Disclaimer:** REKHA is a sandbox prototype using synthetic data and a simulated bank. No real payments are protected.

## 1. Coaching the Victim
- **Threat:** A scammer on a video call instructs the victim to ignore warnings, declare a "planned payment" 24h+ in advance, or tap "Verify Recipient".
- **Control & Limit:** Silent Guardian hides risk details when screen-sharing is active. However, if the victim verbally reads out or disables screen-share, the decoy is bypassed.

## 2. Waiting > 24h or > 72h
- **Threat:** A patient scammer spaces out `FD_LIQUIDATION`, `NEW_BENEFICIARY`, `LIMIT_INCREASE`, and `LARGE_FIRST_TRANSFER` by more than 72 hours so the Layer 2 `< 72h` window resets.
- **Control & Limit:** Layer 1 still scores the individual payment, but multi-day sequence bonuses (`+10`/`+20`) will not fire.

## 3. Tamper-Evident Ledger Compromise
- **Threat:** An attacker with database write access rewrites both `payload` and `hash` across all rows.
- **Control & Limit:** Periodically anchoring the latest SHA-256 hash outside the database makes a full rewrite detectable.

## 4. False Positives on Undeclared Legitimate Transfers
- **Threat:** A legitimate user breaks an FD and pays a new payee (e.g., an undeclared house deposit) and gets flagged for `INDEPENDENT_VERIFICATION`.
- **Control & Limit:** The user can complete verification or have a bank reviewer release the hold; the cost is extra friction, not a permanent block.

## 5. Fake or Missing Bank Events & Leaked Partner Keys
- **Threat:** Missing FD/limit events from a bank feed reduce Layer 2 recall; a leaked `X-API-Key` allows unauthorized `/v1/assess` calls.
- **Control & Limit:** Rotate partner keys via environment variables and verify HMAC-SHA256 webhook signatures.

## 6. Voice Alert Overheard on Speakerphone
- **Threat:** When a victim is on speakerphone with a scammer, a spoken risk alert can be heard by the caller, who may coach them to ignore it.
- **Control & Limit:** Voice playback is user-triggered (`Listen` / `सुनें`) rather than auto-played.

## 7. Phrase-Based Message Checker Bypass
- **Threat:** A scammer rewords a coercion message without using known English, Hindi, or Hinglish phrases.
- **Control & Limit:** `POST /api/message-check` is a phrase-based check and can miss reworded scams; it never labels a message "safe".

