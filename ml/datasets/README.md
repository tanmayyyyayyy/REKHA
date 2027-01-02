# Dataset custody and selection

Only public dataset code/metadata is used in this research workspace. Raw
datasets stay in Kaggle's attached input mount or an ignored local directory.
Never place statements, browser-vault exports, REKHA databases, customer
profiles, messages, or credentials here.

| Candidate | Kaggle metadata observed | Assessment | Use |
| --- | --- | --- | --- |
| `skullagos5246/upi-transactions-2024-dataset` | 1 CSV, about 29.8 MB; author describes generated/synthetic UPI data, Jan–Dec 2024, fraud flag, amount, type, categories and temporal fields; CC0-1.0 | Potentially closest transaction domain, but the label-generation rule and row-level provenance need EDA. Demographic, device, network, status and generated time fields are not REKHA pre-payment inputs. | First isolated synthetic experiment using only amount and transaction type if the actual columns match; no application use. |
| `omsshete/upi-fraud-detection-dataset` | 1 CSV, about 12.9 MB; CC0-1.0; description calls it real-world but does not identify source, collection process, or label adjudication | Provenance and label validity are not substantiated. | Excluded pending verifiable provenance; no training. |
| `belbino/indian-banking-transactions-20192024` | 550,000 rows / 20 columns as described by author; CC0-1.0; description says fraud rate is rule-elevated for nighttime amount > ₹5 lakh | Author describes target generation logic; not independent fraud labels, and most fields (credit score, loans, state, balance) are unavailable in REKHA. | Excluded from UPI deployment research; consider only separate synthetic rule benchmark after dataset audit. |
| `ealaxi/paysim1` | 1 CSV, about 493.5 MB; synthetic mobile-money simulation; CC-BY-SA-4.0; dataset note warns balance-after fields are unsuitable for pre-payment fraud detection | Different payment domain; target is simulator-injected fraud. Existing PaySim model also needs unavailable balance fields. | Auxiliary benchmark only; no UPI inference. Large file stays attached on Kaggle. |
| `mlg-ulb/creditcardfraud` | 284,807 rows and 492 fraud examples in description; European card transactions, two days, PCA features; DbCL-1.0 | Separate credit-card domain; transformed features cannot be reconstructed from REKHA inputs. License terms and redistribution restrictions need care. | Auxiliary benchmark only if terms allow; do not export as REKHA model. |
| IEEE-CIS Fraud Detection competition | Competition files are visible via CLI; train transaction/identity and test files; 2019 competition | A competition entry/terms acceptance is distinct from public dataset access. It is e-commerce card-not-present data, not UPI. | Not selected; no competition entry or data download. |

The Kaggle CLI metadata did not expose row schema for the two UPI files. The
UPI notebook checks the attached file itself and writes the measured schema,
class balance, missingness, duplicates and label semantics to its output. No
row counts or model results are asserted here before that run.
