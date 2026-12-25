"""Evaluate REKHA on 50 independent synthetic scenarios (25 scam, 25 genuine)."""

import sys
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


def main() -> None:
    tp = fp = tn = fn = 0
    for name, is_scam, l1_req, l2_events in build_scenarios():
        r1 = assess_layer1(l1_req)
        r2 = assess_layer2(Layer2Request(events=l2_events))
        _, level, _ = fuse_layers(r1.risk_score, r2.risk_score)
        flagged = level != "LOW" or l1_req.active_unknown_call
        if is_scam and flagged:
            tp += 1
        elif is_scam and not flagged:
            fn += 1
        elif not is_scam and flagged:
            fp += 1
        else:
            tn += 1

    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    fpr = fp / (fp + tn) if (fp + tn) else 0.0
    print(f"50-Scenario Evaluation: TP={tp}, FP={fp}, TN={tn}, FN={fn}")
    print(f"Precision={precision:.1%}, Recall={recall:.1%}, False Positive Rate={fpr:.1%}")


if __name__ == "__main__":
    main()
