"""Regenerate the shared contract from the repository root."""

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from pydantic.json_schema import models_json_schema
from rekha_engine.v2_schemas import BehaviourProfile, Evidence, RiskAssessment, Transaction


def schema_bundle() -> dict:
    _, document = models_json_schema(
        [(model, "validation") for model in (Transaction, Evidence, BehaviourProfile, RiskAssessment)],
        title="REKHA 2.0 shared payload contracts",
    )
    return {"$schema": "https://json-schema.org/draft/2020-12/schema", **document}


if __name__ == "__main__":
    destination = ROOT / "schemas" / "rekha-v2.schema.json"
    destination.parent.mkdir(exist_ok=True)
    destination.write_text(json.dumps(schema_bundle(), indent=2) + "\n", encoding="utf-8")
