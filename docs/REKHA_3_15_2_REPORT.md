# REKHA 3.15.2 — Deepfake Detection Adapter Report

*No automatic commit, push, merge, or deploy performed.*

## 1. Updated File
- [call_and_deepfake.py](file:///Users/tanmayjain/REKHA/backend/ml_pipeline/call_and_deepfake.py) — Updated `detect_deepfake_audio()` to return the standardized REKHA 3.15.1 AASIST-compatible inference contract (`model_id`, `model_version`, `status`, `deepfake_probability`, `genuine_probability`, `prediction`, `confidence`, `processing_time_ms`, `evidence`, `limitations`).

## 2. Safety & Status
- Consent strictly enforced (`PermissionError` when absent).
- Never fabricates probabilities or treats unavailable detection as genuine audio.
- Deepfake score alone cannot escalate to `CRITICAL` or trigger financial intervention.
- Live AASIST inference requires pretrained weights (`REKHA_DEEPFAKE_MODEL_PATH`) and PyTorch runtime.

