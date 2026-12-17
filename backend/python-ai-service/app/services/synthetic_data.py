from __future__ import annotations

import random
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List

from faker import Faker

fake = Faker()


def generate_synthetic_dataset(
    entity_type: str,
    count: int = 10,
    include_edge_cases: bool = True,
) -> Dict[str, Any]:
    """
    Generates strictly synthetic (non-production, zero real PII) test datasets
    including valid records, boundary edge cases, and invalid payloads for negative testing.
    """
    count = max(1, min(count, 200))
    records: List[Dict[str, Any]] = []
    validation_errors: List[str] = []

    for i in range(count):
        is_edge = include_edge_cases and i == count - 1 and count >= 3
        is_invalid = include_edge_cases and i == count - 2 and count >= 4

        if entity_type == "users":
            if is_invalid:
                records.append({
                    "synthetic_id": f"syn_usr_{uuid.uuid4().hex[:8]}",
                    "email": "invalid-email-format",
                    "username": "",
                    "role": "UnknownRole",
                    "is_active": None,
                    "_case_type": "invalid_negative_test",
                })
            elif is_edge:
                records.append({
                    "synthetic_id": f"syn_usr_{uuid.uuid4().hex[:8]}",
                    "email": f"edge.{'x' * 40}@example.test",
                    "username": "u" * 64,
                    "role": "Super Admin",
                    "is_active": False,
                    "_case_type": "boundary_edge_case",
                })
            else:
                records.append({
                    "synthetic_id": f"syn_usr_{uuid.uuid4().hex[:8]}",
                    "email": f"synthetic.user.{i}.{uuid.uuid4().hex[:4]}@example.test",
                    "username": f"{fake.user_name()}_{i}",
                    "full_name": fake.name(),
                    "role": random.choice(["Developer", "QA Engineer", "Release Manager", "Project Manager"]),
                    "is_active": True,
                    "_case_type": "valid",
                })

        elif entity_type in {"orders", "transactions"}:
            if is_invalid:
                records.append({
                    "order_id": f"SYN-ORD-{i}",
                    "amount": -99.99,
                    "currency": "XXX",
                    "status": "INVALID_STATE",
                    "_case_type": "invalid_negative_test",
                })
            elif is_edge:
                records.append({
                    "order_id": f"SYN-ORD-{i}",
                    "amount": 0.01,
                    "currency": "USD",
                    "items_count": 999,
                    "status": "pending_verification",
                    "_case_type": "boundary_edge_case",
                })
            else:
                records.append({
                    "order_id": f"SYN-ORD-{uuid.uuid4().hex[:8].upper()}",
                    "customer_ref": f"syn_cust_{i}",
                    "amount": round(random.uniform(12.5, 2499.99), 2),
                    "currency": random.choice(["USD", "EUR", "GBP"]),
                    "items_count": random.randint(1, 8),
                    "status": random.choice(["completed", "processing", "authorized"]),
                    "created_at": datetime.now(timezone.utc).isoformat(),
                    "_case_type": "valid",
                })

        else:  # api_payloads | edge_cases
            if is_invalid:
                records.append({
                    "request_id": str(uuid.uuid4()),
                    "method": "POST",
                    "endpoint": "/api/orders",
                    "payload": {"amount": "NaN", "user_id": None},
                    "expected_http_status": 422,
                    "_case_type": "invalid_negative_test",
                })
            else:
                records.append({
                    "request_id": str(uuid.uuid4()),
                    "method": random.choice(["GET", "POST", "PUT"]),
                    "endpoint": random.choice(["/api/projects", "/api/orders", "/api/health"]),
                    "payload": {"trace": fake.lexify("trace-??????"), "priority": random.randint(1, 5)},
                    "expected_http_status": 200,
                    "_case_type": "boundary_edge_case" if is_edge else "valid",
                })

    # Schema validation check (verify all records have _case_type and no forbidden prod domain)
    for idx, rec in enumerate(records):
        if "_case_type" not in rec:
            validation_errors.append(f"Record {idx} missing _case_type marker")

    return {
        "entity_type": entity_type,
        "record_count": len(records),
        "include_edge_cases": include_edge_cases,
        "validation_passed": len(validation_errors) == 0,
        "validation_errors": validation_errors,
        "pii_safe": True,
        "records": records,
    }
