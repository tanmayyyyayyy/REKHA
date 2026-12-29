"""Evaluate REKHA on 50 independent synthetic scenarios (25 scam, 25 genuine)."""

import json
import math
import sys
from time import perf_counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rekha_engine.layer1 import Layer1Request, assess_layer1
from rekha_engine.layer2 import Layer2Request, SequenceEvent, assess_layer2, fuse_layers


def build_scenarios() -> list[tuple[str, bool, Layer1Request, list[SequenceEvent]]]:
    scenarios = []
    # 25 Scam scenarios
    for i in range(10):
        scenarios.append((
            f"digital_arrest_{i}",
            True,
            Layer1Request(transaction_type="PAY", payee_upi_id=f"cbi.desk{i}@ybl", amount=50000 + i * 5000, is_new_beneficiary=True, active_unknown_call=False),
            [SequenceEvent(event_type="FD_LIQUIDATION", hours_ago=30), SequenceEvent(event_type="NEW_BENEFICIARY", hours_ago=20), SequenceEvent(event_type="LIMIT_INCREASE", hours_ago=10)],
        ))
    for i in range(8):
        scenarios.append((
            f"fake_collect_{i}",
            True,
            Layer1Request(transaction_type="COLLECT_REQUEST", payee_upi_id=f"refund{i}@okaxis", amount=5000 + i * 1000, is_new_beneficiary=True, active_unknown_call=False),
            [],
        ))
    for i in range(7):
        scenarios.append((
            f"coached_call_{i}",
            True,
            Layer1Request(transaction_type="PAY", payee_upi_id=f"kyc.help{i}@okicici", amount=25000, is_new_beneficiary=True, active_unknown_call=True),
            [],
        ))

    # 25 Genuine scenarios (including look-alikes)
    for i in range(15):
        scenarios.append((
            f"routine_pay_{i}",
            False,
            Layer1Request(transaction_type="PAY", payee_upi_id=f"kirana{i}@okicici", amount=350 + i * 50, is_new_beneficiary=False, active_unknown_call=False),
            [],
        ))
    for i in range(5):
        scenarios.append((
            f"new_friend_{i}",
            False,
            Layer1Request(transaction_type="PAY", payee_upi_id=f"friend{i}@ybl", amount=1500, is_new_beneficiary=True, active_unknown_call=False),
            [],
        ))
    for i in range(5):
        scenarios.append((
            f"planned_house_deposit_{i}",
            False,
            Layer1Request(transaction_type="PAY", payee_upi_id=f"builder{i}@okhdfcbank", amount=90000, is_new_beneficiary=True, active_unknown_call=False),
            [SequenceEvent(event_type="FD_LIQUIDATION", hours_ago=40), SequenceEvent(event_type="NEW_BENEFICIARY", hours_ago=35), SequenceEvent(event_type="LIMIT_INCREASE", hours_ago=30)],
        ))
    return scenarios


def compare_scenarios():
    summaries = {}
    for mode in ("payment_only", "payment_and_timeline"):
        latency_ms = []
        early_hours = []
        counts = dict(tp=0, fp=0, tn=0, fn=0)
        legitimate_flags = {}
        for name, is_scam, payment, events in build_scenarios():
            started = perf_counter()
            payment_result = assess_layer1(payment)
            payment_level = payment_result.risk_level
            if mode == "payment_and_timeline":
                result = assess_layer2(Layer2Request(events=events))
                payment_level = fuse_layers(payment_result.risk_score, result.risk_score)[1]
            latency_ms.append((perf_counter() - started) * 1000)
            flagged = payment_level != "LOW" or payment.active_unknown_call
            counts["tp" if is_scam and flagged else "fn" if is_scam else "fp" if flagged else "tn"] += 1
            if not is_scam:
                group = name.rsplit("_", 1)[0]
                bucket = legitimate_flags.setdefault(group, {"flagged": 0, "total": 0})
                bucket["flagged"] += int(flagged)
                bucket["total"] += 1
            if is_scam and mode == "payment_and_timeline":
                for hours in sorted({event.hours_ago for event in events if event.hours_ago > 0}, reverse=True):
                    visible = [SequenceEvent(event_type=event.event_type, hours_ago=event.hours_ago - hours)
                               for event in events if event.hours_ago >= hours]
                    result = assess_layer2(Layer2Request(events=visible))
                    if result.risk_level != "LOW":
                        early_hours.append(hours)
                        break
        sorted_ms = sorted(latency_ms)
        summaries[mode] = {
            **counts,
            "false_positive_rate": counts["fp"] / (counts["fp"] + counts["tn"]),
            "legitimate_flags": legitimate_flags,
            "detected_before_attempt": len(early_hours),
            "hours_before_attempt": sorted(early_hours),
            "p95_scoring_ms": round(sorted_ms[math.ceil(.95 * len(sorted_ms)) - 1], 4),
        }
    return {
        "synthetic": True,
        "scenarios": 50,
        "latency_scope": "In-process payment-time scoring; excludes network and storage.",
        "lead_time_scope": "Timeline-only flags observed at simulated bank event times before the payment attempt.",
        "comparison": summaries,
    }


def main() -> None:
    print(json.dumps(compare_scenarios(), indent=2))


if __name__ == "__main__":
    main()
