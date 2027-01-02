# REKHA 3.15.1 — Deepfake Audio Intelligence Assessment

*Assessment & architecture preparation phase only. No unvalidated classifier implemented and no weights/datasets downloaded.*

## 1. Candidate Model Comparison
| Model | Architecture | Input Format | Framework | CPU/GPU Notes | Suitability |
|---|---|---|---|---|---|
| **RawNet2** | End-to-end raw waveform CNN + GRU | 16 kHz mono WAV (~4s) | PyTorch | Moderate on CPU, fast on GPU | Good lightweight ASVspoof baseline |
| **AASIST** | Spectro-temporal graph attention | 16 kHz mono WAV (~4s) | PyTorch | Moderate on CPU, fast on GPU | Strong ASVspoof LA benchmark performer |
| **wav2vec2-based spoof detector** | Self-supervised transformer + linear head | 16 kHz mono WAV | PyTorch / `transformers` | Heavy on CPU; GPU recommended | Strong cross-domain generalisation |

## 2. Evaluation Dataset Assessment
- **ASVspoof 2019 / 2021 (LA & DF):** Standard academic benchmark for synthetic speech & codec/telephony artifacts. Limitation: mostly studio/clean English; does not represent Indian telephony noise or Hindi/code-switched calls.
- **WaveFake:** Useful for vocoder diversity across neural TTS generators; limited conversational realism.
- **In-the-Wild:** Better reflects real-world compressed audio and background noise; smaller set requiring careful licensing verification.

## 3. Standardized Inference Contract
```json
{
  "model_id": "deepfake_detector_unconfigured",
  "model_version": "0.0.0",
  "status": "unavailable",
  "deepfake_probability": null,
  "genuine_probability": null,
  "prediction": null,
  "confidence": null,
  "processing_time_ms": 0.0,
  "evidence": [],
  "limitations": ["Pretrained spoof-detection weights are not configured."]
}
```

## 4. Safety Guarantees
- Explicit user consent required (`consent_granted: true`, `403` otherwise).
- Deepfake probability alone **never** classifies a call as fraudulent or triggers payment/account intervention.
- Guardian human approval remains mandatory.
- Unavailable detection is **never** treated as genuine audio.
- Temporary uploaded audio files are deleted in `finally:` blocks.

## 5. Honest Status Breakdown
| Item | Status |
|---|---|
| Architecture & model assessment | ✅ Completed (`docs/REKHA_3_15_1_ASSESSMENT.md`) |
| Model selected | ⏳ Pending licensed weights selection (recommended: **AASIST** or **wav2vec2**) |
| Model weights available | ⏳ No |
| Mock/unavailable adapter tests | ✅ Passed (existing `test_intelligence_engine.py`) |
| Actual deepfake inference executed | ⏳ No |
| Benchmark validation completed | ⏳ No |

