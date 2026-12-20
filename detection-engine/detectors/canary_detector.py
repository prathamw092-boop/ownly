#!/usr/bin/env python3
"""
OWNLY Privacy Canary - Deterministic Rule-Based Detection Engine
Produces explainable risk scores (not breach probabilities).
"""
import json
import sys
from datetime import datetime, timezone


def evaluate_event(event):
    record_count = int(event.get("record_count", 1))
    access_type = event.get("access_type", "read")
    is_restricted = bool(event.get("is_restricted", False))
    op_result = event.get("operation_result", "success")
    actor = event.get("actor", "unknown")

    triggered_rules = []
    explanations = []
    score = 0

    if record_count >= 50:
        triggered_rules.append("BULK_DATA_ACCESS")
        explanations.append(f"Actor {actor} accessed {record_count} records (threshold: 50).")
        score += 45

    if access_type == "export" and record_count >= 10:
        triggered_rules.append("LARGE_DATA_EXPORT")
        explanations.append(f"Exported {record_count} records via {access_type}.")
        score += 35

    if access_type == "unauthorised_attempt" or op_result == "denied":
        triggered_rules.append("UNAUTHORISED_ACCESS_ATTEMPT")
        explanations.append(f"Unauthorised access attempt recorded for {actor}.")
        score += 30

    if is_restricted:
        triggered_rules.append("RESTRICTED_FIELD_ACCESS")
        explanations.append("Access involved restricted personal data fields.")
        score += 25

    score = min(100, score)
    if score >= 80:
        category = "critical"
    elif score >= 60:
        category = "high"
    elif score >= 30:
        category = "medium"
    else:
        category = "low"

    return {
        "flagged": len(triggered_rules) > 0,
        "risk_score": score,
        "risk_category": category,
        "triggered_rules": triggered_rules,
        "explanations": explanations,
        "detection_timestamp": datetime.now(timezone.utc).isoformat(),
    }


if __name__ == "__main__":
    raw = sys.stdin.read().strip()
    payload = json.loads(raw) if raw else {}
    print(json.dumps(evaluate_event(payload)))
