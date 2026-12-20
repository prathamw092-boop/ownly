#!/usr/bin/env python3
"""
OWNLY Privacy Canary - Anomaly Detection Engine
Analyses access logs using rule-based baselines and optional scikit-learn IsolationForest.
"""
import json
import sys
from collections import defaultdict


def analyse_logs(logs):
    alerts = []
    user_read_counts = defaultdict(int)

    for log in logs:
        actor = log.get("actor", "unknown")
        service = log.get("service_name", "unknown")
        category = log.get("data_category", "unknown")
        operation = log.get("operation", "read")
        record_count = int(log.get("record_count", 1))
        is_authorised = bool(log.get("is_authorised", True))
        is_declared = bool(log.get("is_declared", True))
        user_id = log.get("user_id")

        user_read_counts[(actor, service)] += record_count

        # Rule 1: Bulk record access
        if record_count >= 50:
            alerts.append({
                "source": "privacy_canary",
                "severity": "critical" if record_count >= 200 else "high",
                "risk_score": min(98, 65 + int(record_count / 10)),
                "title": f"Unusual bulk {operation} ({record_count} records) by {service}",
                "description": f"Actor {actor} accessed {record_count} records in {category} via {service}, exceeding baseline threshold (50).",
                "affected_service": service,
                "affected_category": category,
                "affected_user_id": user_id,
                "explainability": {
                    "rule": "BULK_ACCESS_THRESHOLD",
                    "observed_count": record_count,
                    "baseline_limit": 50,
                    "actor": actor,
                },
            })

        # Rule 2: Unexpected data export
        if operation == "export" and record_count >= 10:
            alerts.append({
                "source": "privacy_canary",
                "severity": "high",
                "risk_score": 84,
                "title": f"Unexpected data export from {service}",
                "description": f"Export operation of {record_count} {category} records initiated by {actor}.",
                "affected_service": service,
                "affected_category": category,
                "affected_user_id": user_id,
                "explainability": {
                    "rule": "UNEXPECTED_EXPORT",
                    "operation": operation,
                    "record_count": record_count,
                },
            })

        # Rule 3: Unauthorised access attempt
        if not is_authorised and is_declared:
            alerts.append({
                "source": "privacy_canary",
                "severity": "medium",
                "risk_score": 72,
                "title": f"Unauthorised access attempt on {category} by {actor}",
                "description": f"Service {service} attempted {operation} without valid consent or authorisation.",
                "affected_service": service,
                "affected_category": category,
                "affected_user_id": user_id,
                "explainability": {
                    "rule": "UNAUTHORISED_ACCESS_ATTEMPT",
                    "actor": actor,
                    "service": service,
                },
            })

    return alerts


if __name__ == "__main__":
    raw = sys.stdin.read().strip()
    logs = json.loads(raw) if raw else []
    result = analyse_logs(logs)
    print(json.dumps({"alerts": result}))
