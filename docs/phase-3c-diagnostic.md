# Phase 3C diagnostic: payment assessment reliability

## Scope and baseline

This audit covers the two customer-facing assessment flows present on the Phase 3A/3B branch: the Lakshman Bank transfer review (`/api/lakshman/transfers`) and the general REKHA check-before-you-pay flow (`/api/checks`). It also traces `/api/assess/layer1`, `/api/assess/fused`, the 72-hour engine, profile APIs, and the simulated confirmation routes. No real bank or payment-provider integration is present; all Lakshman balance changes and transfers are fictional simulation state.

## Existing data flow

```text
Lakshman form
  -> POST /api/lakshman/transfers (amount in paise, beneficiary id, demo session, optional REKHA bearer token)
  -> validate simulation account and transfer limits
  -> authenticated owner profile lookup (loopback + payment-insights flag)
  -> Layer 1 payment rules + Layer 2 recent simulated bank events
  -> fused heuristic assessment stored as immutable review
  -> customer verification checkbox when WARN; HOLD cannot confirm
  -> POST /transfers/{review_id}/confirm checks review revision and applies simulated debit

Check-before-you-pay form
  -> POST /api/checks (payment, QR, user-reported call/secrecy/screen-share, message/invoice comparison)
  -> optional bearer-token ownership of earlier REKHA checks
  -> Layer 1 + optional simulated 72-hour feed and submitted events
  -> message/invoice and community evidence can require “Don't pay yet” independently
  -> evidence list and next-step guidance
  -> no real payment endpoint
```

## Logic and inputs

| Area | Current behavior | Material limits |
| --- | --- | --- |
| Layer 1 (`backend/rekha_engine/layer1.py`) | Rule score for suspicious collect requests, synthetic watchlist IDs, new recipient, risky QR, amount over 3x median, and an input frequency counter. Bands: 0–29 LOW, 30–59 MEDIUM, 60–79 HIGH, 80+ CRITICAL. | The amount ratio and point values are heuristics, not calibrated fraud probabilities. `active_unknown_call` and `screen_share_on` do not change Layer 1 score. Request fields `told_keep_secret`, `asked_screen_share`, `sequence_events`, and `lang` are deliberately excluded by API adapters. |
| Personal amount signal | The pushed Phase 3B/3C-prep change gives Lakshman the profile median and history count when local auth and flags are present. >3x median adds 15; >10x with >=30 rows adds another 15. | The 10x/30 cutoffs are engineering heuristics with no validation. The second increment reuses the same amount observation, so it is not independent evidence. Lakshman ignores profile mean, distribution, statement range, completeness, freshness, and recipient history in the score. A stale profile is still used. |
| Check-before-you-pay history | Authenticated prior checks owned by the user supply a median and known payees; failed/held checks are excluded. | Imported statement profiles are not used. History is a set of past REKHA checks, not bank transactions. Count is not passed to Layer 1. With no prior checks, a hardcoded ₹2,500 median is used. |
| Layer 2 (`backend/rekha_engine/layer2.py`) | Uses unique event types in [0,72h), static weights, a diversity bonus, a tamper floor, and an optional planned-payment discount. | Repetition and exact recency do not affect score. Event-origin/provenance is absent in the engine request. The Lakshman demo provides recent simulated bank events only; it cannot see message, QR, impersonation, or scanner results. |
| Fusion | Takes max(L1,L2), then +10 only when both are >=30. | A single Layer 1 amount rule at 15 remains LOW/ALLOW. `hold_id` is created for CRITICAL or a specific contextual sequence; the bank adapter maps any hold ID to HOLD. This can differ from score band and should be surfaced with its reason. |
| Profile (`financial_profile.py`, `profile_routes.py`) | Authenticated owner-scoped profile aggregates; recipient names are replaced with owner-scoped keyed identifiers. APIs require local loopback and feature flags. | Route ownership is sound in existing tests. Raw browser-vault transactions are not needed for review. The bank route uses only median/count; the general check route does not consult profiles. |
| UI | Payment insights show descriptive average/median/recipient data. Lakshman displays score, raw factors, recent simulated events, and generic action text. ProductFlow displays evidence labels and next steps in English/Hindi. | The descriptive above-average notice is independent from the assessment and can coexist with ALLOW. Lakshman says factors are “Payment check” without source/detail and provides no profile freshness/completeness/unavailable-input statement. It cannot explain the evidence/limits for a score. Color can be missed by assistive users. |

## Root causes of inaccurate or inconsistent warnings

1. **Different history sources:** the netbanking simulation uses a statement-profile median; the main check flow uses earlier REKHA checks and defaults to ₹2,500. Customers can see materially different context for the same customer/payment.
2. **Missing profile context:** the backend passes only median/count into Lakshman. Staleness, reliability, coverage, profile owner match, recipient match, and unknown fields are not returned as explicit assessment context.
3. **Heuristic score meaning is easy to overread:** the UI labels it “Base score” without saying it is an uncalibrated rule score. One amount deviation yields 15/100 and ALLOW; only larger deviations meeting arbitrary cutoffs produce MEDIUM. This does not mean a payment is safe.
4. **Dependent signals appear separate:** “Unusual amount” and “Very large relative to personal history” both arise from the same amount comparison. Their score contributions should not be described as independent evidence.
5. **Context silo:** message/invoice mismatch, user-reported coercion, QR and community signals exist in `/api/checks`; Lakshman assessment receives none of those observations. This is an integration boundary, not evidence that those signals were negative.
6. **Lossy amount parsing in the web form:** ProductFlow strips all non-digits before sending the amount, so a decimal entry such as `12.50` becomes 1250. Its check history stores integer rupees. Lakshman uses integer paise and Decimal conversion.
7. **Incomplete invalid-input reporting:** the public check API’s `amount` is a float and the Layer 1 function does not reject zero/negative/non-finite values itself. The Lakshman Pydantic amount is positive integer paise, but profile comparison is a separate frontend display.
8. **Limited event semantics:** Layer 2 uses static event-type weights and diversity. Events within the window are equally weighted regardless of recency or repetition; it is a contextual heuristic, not a temporal model.
9. **No persistent user/assessment link in Lakshman simulation:** the expiring demo session owns the simulated account; the optional profile token is independently checked for profile access. This is appropriate for a demo but must be explicit, and cannot represent production bank account binding.
10. **Tests focus on a few happy paths:** the suite covers the 55-point coercion demo, an escalation example, profile owner isolation, and profile summaries. It does not yet comprehensively cover cross-user assessment context, stale/limited profiles, mismatch evidence, input mutation, UI failures, feature-flag combinations, or a broad scenario table.

## Data currently considered and ignored

**Considered in at least one flow:** payment type, parsed UPI ID, amount, note, QR URL, synthetic watchlist membership, “new recipient” boolean, caller-supplied frequency count, user median; 72-hour unique event types; recent demo account events; per-transfer limit/balance; prior submitted check payees; reported unknown call/secrecy/screen-share; submitted message/invoice payee mismatch; recent community destination reports. Profile `median` and outgoing `count` are used only in local authenticated Lakshman review when both profile/payment-insight feature flags are active.

**Not used in the Lakshman score:** profile mean/quantiles/distribution, monthly debit amount, recipient summary, recurring patterns, profile freshness/reliability/completeness, message-check result, QR verification result, customer coercion inputs, scanner evidence, actual device/authentication risk, and live bank signals. Most are unavailable to the route; others are available only in another flow. No device or real bank data is inferred.

## Proposed Phase 3C changes

1. Keep rules explicitly heuristic; do not turn the score into a probability or invent new weights. Make any existing threshold/score semantics visible and document the arbitrary cutoff limitations.
2. Reuse authenticated, owner-scoped profile aggregates in `/api/checks` as well as Lakshman where the local feature flags allow; never send browser-vault rows. If profile is absent, stale, limited, disabled, or invalid, identify that state instead of silently substituting a customer-specific fact. Preserve conservative warnings driven by direct scam/coercion evidence.
3. Return a common assessment-context envelope: assessment/payment binding, observed evidence with source and explanation, profile state and coverage (aggregate-only), unavailable signals, limitations, and next action. Distinguish profile observations from live/simulated bank events and submitted text.
4. Keep amount deviation descriptive and avoid adding duplicate score points for a more extreme version of the same amount observation unless supported by validation. Preserve serious contextual safety evidence even when amount is ordinary or recipient has prior history.
5. Correct decimal amount parsing and reject invalid/non-finite amounts at the API boundary. Keep money precision in minor units for the simulated payment flow.
6. Add table-driven fictional scenarios for legitimate large/recurring, new recipients, coercion/impersonation, refunds, QR/invoice mismatch, missing/stale profile, cross-user attempts, feature flags, changed payment details, cancellation/confirmation, and assessment failure. Assert both backend decision/evidence and user-facing context contract.
7. Update the Lakshman review UI to state what was observed, why, source, missing information, limitations, and a concrete action in English/Hindi-ready message keys. Use text and accessible structure in addition to color.
8. Add technical documentation for the two routes, data provenance, limitations, privacy boundary, and feature flags.

## Relevant source files

- `backend/rekha_engine/layer1.py`, `layer2.py`, `lakshman.py`, `financial_profile.py`, `profile_routes.py`, `v2_flags.py`
- `backend/main.py` (assessment adapters, `/api/checks`, fused scoring, simulated confirmation)
- `backend/tests/test_lakshman.py`, `test_rekha.py`, `test_financial_profile.py`, `test_payment_context.py`
- `frontend/src/pages/LakshmanBank.jsx`, `PaymentFinancialInsights.jsx`, `ProductFlow.jsx`
- `frontend/src/payment-insights/summary.js`

## Audit conclusion

The core issue is inconsistent integration and explanation, not evidence that a larger score alone would make warnings reliable. The present heuristic can identify configured patterns in the simulation, but is not calibrated against real fraud outcomes. Phase 3C will unify supported local profile context and response explanations, fix input precision/validation, preserve the existing 72-hour and direct scam-evidence paths, and make unavailable data explicit. It will not claim comprehensive fraud detection.

## Phase 3C implementation and before/after verification

The completed implementation is documented in `docs/phase-3c-assessment.md`. It adds owner-scoped aggregate profile context to the two customer review paths, reports profile freshness and missing context, keeps P95 descriptive, prevents the same amount comparison from contributing twice, connects local message phrase signals to `/api/checks`, fixes decimal input/persistence, and binds authenticated Lakshman review and confirmation to one owner and profile version.

| Fictional scenario | Previous behavior found in audit | Revised observed behavior | Test status |
| --- | --- | --- | --- |
| Regular rent / familiar recurring bill | The amount rule could use a different history source in each flow. | No anomaly when at or below 3x an eligible median; no fraud label. | Pass |
| First ordinary payment to a new recipient | Generic unknown-recipient factor could appear without explanation. | Low-weight new-recipient factor only; this alone is not scam evidence. | Pass |
| Large amount with no profile | `/api/checks` could use a ₹2,500 default; Lakshman could lack a clear unavailable-state explanation. | No customer baseline is fabricated; profile absence is explicit. | Pass |
| Large amount against fresh descriptive profile | Lakshman consumed only median/count; profile range and freshness were hidden. | Existing >3x median heuristic remains; P95 is separately explained without changing score. | Pass |
| Stale or limited profile | Existing Lakshman path could still use median/count. | Stale/limited profiles do not supply the baseline and are identified. | Pass |
| Watchlisted destination with ordinary amount | Numeric LOW band could appear inconsistent with ALLOW. | Direct pause warning remains visible independent of the numeric band. | Pass |
| Fake refund / coercion / investment / support message | Message evidence was isolated from the other path or could be treated as missing context. | Local phrase signal is source-labelled; raw message is not returned in evidence. | Pass |
| QR and payee mismatch | Evidence existed in the check flow but not Lakshman. | Existing check-flow mismatch continues to require pause. Lakshman reports QR context unavailable. | Pass |
| Different authenticated user / direct API call | Lakshman session had no payer binding in the audit baseline. | Cross-user read/review/confirm is denied; missing auth cannot confirm. | Pass |
| Profile changed after review | Confirmation did not require a fresh profile-aware review. | Version/state change returns 409 and prevents the saved review from proceeding. | Pass |
| Decimal or invalid amount | Decimal entry could be corrupted in ProductFlow; invalid values were not consistently rejected. | ₹12.50 persists as 1,250 paise; zero and QR NaN reject with 422. | Pass |
| Payment amount changed between reviews | Risk context could be stale if the form changed. | Each review stores exact amount; confirmation debits only the reviewed amount. | Pass |

Verification executed: backend `74 passed`; frontend `16 passed`; production build passed; migration head is `0003_payment_check_amount_minor`; `git diff --check` passed. Local synthetic request latency is 22.780 ms median / 31.801 ms p95 for `/api/checks`, and 16.773 ms median / 22.244 ms p95 for Lakshman review (80 requests each). No external service was called and no real payment was made.
