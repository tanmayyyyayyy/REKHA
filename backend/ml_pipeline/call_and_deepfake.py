"""REKHA 2.10 — Consented Call & Deepfake Audio Intelligence Infrastructure.

Audio validation, optional Whisper transcription, and optional deepfake spoof
detection adapters. Never fabricates transcripts or deepfake scores when model
weights are unavailable.
"""
from __future__ import annotations

import os
import wave
from pathlib import Path
from typing import Any

from intelligence_engine import aggregate_intelligence
from risk_v2 import assess_hybrid_risk

ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".flac", ".webm"}
MAX_AUDIO_BYTES = 25 * 1024 * 1024  # 25 MB


def validate_audio_file(audio_path: str) -> dict[str, Any]:
    """Validate audio path, extension, size, and extract WAV metadata when available."""
    p = Path(audio_path)
    if not p.exists() or not p.is_file():
        return {"valid": False, "error": "Audio file not found."}
    ext = p.suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        return {"valid": False, "error": f"Unsupported audio format: {ext or 'none'}."}
    size = p.stat().st_size
    if size <= 0:
        return {"valid": False, "error": "Audio file is empty."}
    if size > MAX_AUDIO_BYTES:
        return {"valid": False, "error": "Audio file exceeds 25 MB limit."}

    # Basic binary-signature validation to reject renamed non-audio files.
    with open(p, "rb") as fh:
        header = fh.read(16)
    sig_ok = (
        (ext == ".wav" and header[:4] == b"RIFF" and header[8:12] == b"WAVE")
        or (ext == ".mp3" and (header[:3] == b"ID3" or (len(header) >= 2 and header[0] == 0xFF and (header[1] & 0xE0) == 0xE0)))
        or (ext == ".m4a" and b"ftyp" in header[:12])
        or (ext == ".ogg" and header[:4] == b"OggS")
        or (ext == ".flac" and header[:4] == b"fLaC")
        or (ext == ".webm" and header[:4] == b"\x1a\x45\xdf\xa3")
    )
    if not sig_ok:
        return {"valid": False, "error": f"File content does not match {ext} audio signature."}

    meta: dict[str, Any] = {"valid": True, "extension": ext, "size_bytes": size}
    if ext == ".wav":
        try:
            with wave.open(str(p), "rb") as wf:
                frames = wf.getnframes()
                rate = wf.getframerate()
                meta["channels"] = wf.getnchannels()
                meta["sample_rate_hz"] = rate
                meta["duration_seconds"] = round(frames / float(rate), 2) if rate else 0.0
        except Exception:
            meta["wav_metadata_error"] = "Unable to parse WAV header."
    return meta


def transcribe_audio(audio_path: str, consent_granted: bool = False) -> dict[str, Any]:
    """Transcribe audio with Whisper when installed & configured; else return unavailable."""
    if not consent_granted:
        raise PermissionError("Explicit user consent is required before transcribing audio.")
    model_name = os.getenv("REKHA_WHISPER_MODEL", "").strip()
    if not model_name:
        return {"status": "unavailable", "reason": "REKHA_WHISPER_MODEL not configured.", "transcript": None}
    try:
        import whisper  # type: ignore

        model = whisper.load_model(model_name)
        result = model.transcribe(audio_path)
        return {"status": "ok", "model": model_name, "transcript": result.get("text", "")}
    except ImportError:
        return {"status": "unavailable", "reason": "whisper package not installed.", "transcript": None}
    except Exception as exc:
        return {"status": "error", "reason": str(exc), "transcript": None}


def detect_deepfake_audio(audio_path: str, consent_granted: bool = False) -> dict[str, Any]:
    """Run deepfake audio detector when weights are configured; else return unavailable."""
    if not consent_granted:
        raise PermissionError("Explicit user consent is required before deepfake analysis.")
    model_path = os.getenv("REKHA_DEEPFAKE_MODEL_PATH", "").strip()
    if not model_path or not Path(model_path).exists():
        return {
            "status": "unavailable",
            "reason": "REKHA_DEEPFAKE_MODEL_PATH not configured or missing.",
            "deepfake_probability": None,
        }
    return {
        "status": "unavailable",
        "reason": "Deepfake inference runtime not attached; weights path verified only.",
        "deepfake_probability": None,
    }


def analyze_call_transcript(transcript: str, consent_granted: bool = False) -> dict[str, Any]:
    """Analyze a user-submitted call transcript ONLY with explicit consent."""
    if not consent_granted:
        raise PermissionError("Explicit user consent is required before analyzing call transcripts.")
    res = assess_hybrid_risk({
        "amount": 0,
        "user_median_amount": 1000,
        "message": transcript,
        "transaction_type": "PAY",
    })
    return {
        "consent_verified": True,
        "matched_intents": res["matched_intents"],
        "risk_level": res["risk_level"],
        "recommended_action": res["recommended_action"],
        "guidance": res["guidance"],
        "whisper_status": "adapter_ready_requires_model_weights",
        "deepfake_status": "adapter_ready_requires_audio_model_weights",
    }


def analyze_call_audio(
    audio_path: str,
    consent_granted: bool = False,
    transaction_id: str = "TXN_CALL",
) -> dict[str, Any]:
    """Validate audio, run available adapters, and feed into Unified Intelligence Engine."""
    if not consent_granted:
        raise PermissionError("Explicit user consent is required before analyzing call audio.")
    meta = validate_audio_file(audio_path)
    if not meta.get("valid"):
        return {"status": "invalid_audio", "metadata": meta, "unified_assessment": None}

    tx_res = transcribe_audio(audio_path, consent_granted=True)
    df_res = detect_deepfake_audio(audio_path, consent_granted=True)

    intents: list[str] = []
    if tx_res.get("transcript"):
        intents = analyze_call_transcript(tx_res["transcript"], consent_granted=True)["matched_intents"]

    unified = aggregate_intelligence({
        "transaction_id": transaction_id,
        "call_deepfake_probability": df_res.get("deepfake_probability"),
        "call_scam_intents": intents,
    })
    return {
        "status": "ok",
        "consent_verified": True,
        "metadata": meta,
        "transcription": tx_res,
        "deepfake": df_res,
        "unified_assessment": unified,
    }
