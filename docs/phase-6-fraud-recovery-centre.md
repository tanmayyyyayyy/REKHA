# Phase 6 — Emergency recovery and incident management

## What this adds

`/recovery` provides emergency reporting guidance before sign-in or report creation. It offers a tap-to-call `tel:1930` link, copy action, and a direct link to the National Cyber Crime Reporting Portal. It asks the customer to contact their bank using a separately verified official channel, preserve available transaction and communication records, and follow official account-protection instructions. REKHA does not contact the bank, call the helpline, submit a complaint, freeze an account, reverse a payment, or promise recovery.

The guidance is based on the [National Cyber Crime Reporting Portal home page](https://cybercrime.gov.in/), which identifies 1930 for financial cyber fraud, and the [Ministry of Home Affairs / Indian Cyber Crime Coordination Centre digital-arrest advisory](https://cybercrime.gov.in/Webform/theme/resources/advisories/ADVISORYTAU-ADV-003DigitalArrest06.03.2025.pdf), which directs customers to report promptly through 1930 or the portal. The official portal remains the source for current reporting procedures.

## Architecture and data flow

```mermaid
flowchart LR
  A[Customer browser] --> B[Recovery Centre page]
  B --> C[1930 click-to-call and official portal]
  B --> D[REKHA sign-in identity check]
  D --> E[Existing AES-GCM browser vault]
  E --> F[Owner-filtered incident and timeline records]
  B --> G[Authenticated scanner evidence metadata API]
  G --> B
  B --> H[Editable report preview / local PDF / print]
  I[Lakshman Bank demo session] --> B
  J[Customer statement vault] --> B
```

Incident details are stored only inside the existing browser vault, encrypted with its existing AES-GCM and PBKDF2 flow. Customers can use their statement vault or create a separate recovery vault. A record includes a local REKHA reference, owner ID, source, customer-entered summary, optional transaction fields in integer paise, timeline events, checklist, customer-recorded complaint fields, and scanner evidence metadata references. `owner_uid` filtering prevents records belonging to another signed-in account from being rendered or overwritten inside a shared local vault.

No incident schema migration or server incident endpoint was added. This avoids placing private free-text incident material in the current database, which does not have database-at-rest encryption. The small `/api/auth/verify` endpoint returns only the current authenticated UID and role to scope the browser vault. Scanner evidence association reads the existing owner-scoped evidence API. Saved scanner records remain metadata-only; original message text and uploaded files are not copied into the incident record.

## Incident management

- Create a draft manually, from the active Lakshman Bank demo statement, or by reading a selected transaction from the customer's encrypted statement vault. The customer must choose the transaction; importing the statement is not repeated.
- Lakshman Bank entries are clearly labeled **simulated**. A customer-entered amount is labeled as reported information and is not treated as confirmed financial loss.
- The customer can record a discovery time, communication context, channel, UTR/reference, recipient and bank where available. Unknown times remain unknown.
- Customer-recorded timeline events retain a source and optional reference. No dates are generated for customer events that lack a time.
- The checklist is a set of customer-recorded steps. It has no fixed order and makes no recovery guarantee.
- Bank and cybercrime complaint references, dates, status and follow-up notes are manually entered. REKHA does not query official complaint systems.
- Existing scanner evidence references can be attached, corrected within the incident record, detached, or deleted using the scanner's authenticated owner-scoped delete endpoint.
- Deleting an incident removes its record from the local vault. Deleting the entire vault also removes all statement data in that vault; the user receives this existing vault behavior from the statement page.

## Reports

The editable preview contains the REKHA reference, preparation time, customer narrative, transaction source and details, timeline, evidence summary, and complaint/follow-up fields. It explicitly says that customer or extracted information is not independently verified and that the REKHA reference is not an official acknowledgement. Reference-like identifiers are masked by default; the customer can reveal them for the report they are preparing. PDF and print actions run locally in the browser; there is no automatic transmission. PDF output uses `INR` text for consistent built-in font rendering.

## Emergency information and links

- Financial cyber-fraud reporting helpline: **1930** (`tel:1930` on supported mobile devices).
- National Cyber Crime Reporting Portal: <https://cybercrime.gov.in/>.
- Contact the bank through a phone number or app independently verified by the customer. REKHA does not publish or infer a bank's official number.

The emergency guidance is available with the recovery feature flag off. The incident manager is gated by both `REKHA_V2_ENABLED=true` and `REKHA_V2_RECOVERY_CENTRE=true` in the frontend environment. The backend `V2Flags.recovery_centre` switch is already part of the shared feature-flag model; no incident text API is exposed. The local `start-rekha.ps1` sets the recovery flag on for local demonstration and also enables the existing scanner.

## Privacy and security

- Incident content is encrypted at rest by the existing local browser vault. The user must unlock it with the vault passphrase; REKHA login alone cannot decrypt it.
- The backend stores no incident narrative, transaction data, report, attachments, checklist, timeline or complaint reference.
- Statement rows stay in the browser. Selected values are copied only into the encrypted local incident vault.
- Scanner evidence uses the existing consent, authentication and owner-scoped metadata API. Evidence source content remains outside this record.
- Authentication verify returns only UID and role. Local list filtering uses UID; no cross-user incident request is sent to the backend.
- User text is rendered by React as text, not HTML. Report generation is local and uses bounded fields, 500 incidents per vault, 200 timeline events per incident, and 50 evidence references per incident.
- No raw evidence is sent to an external AI service. Existing scanner analysis and the rejected Phase 4B transaction models are not changed.
- The general deployment blocker remains: backend database-at-rest encryption is absent for other application data. Phase 6 avoids adding sensitive incident content there, but the project is not cleared for real customer deployment.

## API and storage changes

| Surface | Change | Data boundary |
| --- | --- | --- |
| `GET /api/auth/verify` | Returns `{ uid, role }` for the current signed-in user | No incident data |
| `GET /api/scam-evidence` | Reused to list the current owner's saved scanner metadata | Existing owner-scoped metadata only |
| `DELETE /api/scam-evidence/{scan_id}` | Reused for explicit evidence deletion | Existing owner check |
| Browser IndexedDB statement vault | Stores `recoveryIncidents` as another encrypted value in vault JSON | Incident content stays client-side |
| Database migrations | None | No incident table added |

## Feature flags and local test

For a Vite environment, set:

```dotenv
VITE_REKHA_V2_ENABLED=true
VITE_REKHA_V2_RECOVERY_CENTRE=true
```

For backend `.env`, set `REKHA_V2_ENABLED=true` and `REKHA_V2_RECOVERY_CENTRE=true` for consistency. The checked-in local start script sets both flags. Visit `/recovery`; emergency help is visible immediately. Sign in with a local payer account, unlock/create the encrypted vault, and create a manual or demo incident. Open `/lakshman`, use the demo statement, then return to `/recovery` and load the active simulated history. To add a statement item, open the encrypted statement vault from the recovery page and choose an entry. Attach scanner evidence only after consent-saving it in `/scanner`. Enter a clearly fictional complaint reference to verify editing; it is never validated or submitted. Preview the report with identifiers masked, then exercise copy, PDF and print.

## Tests and performance

- Backend suite: **104 passed**, including the new `/api/auth/verify` owner-identity contract tests. One existing Starlette/httpx TestClient deprecation warning remains.
- Frontend suite: **26 passed**, including integer-paise validation, simulated-vs-customer source labels, invalid values, owner filtering, timeline unknown-time behavior, preserved source references after timeline edits, report masking and limitation text.
- ML workspace: **7 passed**; no model inference is used.
- Production frontend build: passed. Recovery route is lazy-loaded (8.60 KB JS, 3.48 KB gzip in this build).
- Local Node benchmark, fictional inputs: create incident P50 **0.005 ms**, P95 **0.010 ms** over 200 calls; owner filtering of 500 incident records **0.088 ms**; report lines plus PDF generation **24.549 ms** (7,798 bytes). Existing-vault crypto test with 100 fictional incidents: vault create/KDF **91.3 ms**, encrypted save **1.2 ms**, decrypt/unlock **132 ms**, owner filtering **0.053 ms**. These are development-process measurements, not browser/IndexedDB or HP 15s guarantees; rendering, print dialog and device/browser variation were not measured.
- There was no incident database migration. Existing Phase 5 migration head is unchanged.

## Remaining limitations

- Incident records exist only in one browser's local encrypted vault. They do not sync across devices and cannot be recovered if the browser data/vault and passphrase are lost.
- The prototype does not attach raw screenshots, PDFs or audio. It links only to metadata for scanner observations.
- Complaint references and statuses are user-entered and not verified by the bank, police or portal.
- Audio transcription, official bank integrations, real transaction history, account freezes, payment reversal, complaint submission and recovery outcome prediction are not implemented.
- Hindi is available for the emergency guidance and checklist; most incident form/report controls are currently English. This localization gap remains for a later accessibility pass.
