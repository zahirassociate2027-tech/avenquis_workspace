import sys, json

def close(a, b, tol):
    return abs(a - b) <= tol

def accounting_equation(assets, liabilities, equity, tolerance=0.01):
    diff = assets - (liabilities + equity)
    return {
        "ok": True,
        "check": "accounting_equation",
        "balanced": abs(diff) <= tolerance,
        "difference": diff,
        "assets": assets,
        "liabilities_plus_equity": liabilities + equity,
        "tolerance": tolerance,
    }

def opening_balance(prev_closing, curr_opening, tolerance=0.01):
    diff = curr_opening - prev_closing
    return {
        "ok": True,
        "check": "opening_balance",
        "matched": abs(diff) <= tolerance,
        "difference": diff,
        "previous_closing": prev_closing,
        "current_opening": curr_opening,
        "tolerance": tolerance,
    }

def calculation_check(total, components, tolerance=0.01):
    s = sum(components)
    diff = total - s
    return {
        "ok": True,
        "check": "calculation",
        "matched": abs(diff) <= tolerance,
        "difference": diff,
        "stated_total": total,
        "sum_of_components": s,
        "component_count": len(components),
        "tolerance": tolerance,
    }

def reconcile(left_total, right_total, label="reconciliation", tolerance=0.01):
    diff = left_total - right_total
    return {
        "ok": True,
        "check": label,
        "reconciled": abs(diff) <= tolerance,
        "difference": diff,
        "left": left_total,
        "right": right_total,
        "tolerance": tolerance,
    }

def handle(payload):
    action = payload.get("action")
    tol = float(payload.get("tolerance", 0.01))
    if action == "accounting_equation":
        return accounting_equation(
            float(payload["assets"]),
            float(payload["liabilities"]),
            float(payload["equity"]),
            tol,
        )
    if action == "opening_balance":
        return opening_balance(
            float(payload["prev_closing"]),
            float(payload["curr_opening"]),
            tol,
        )
    if action == "calculation":
        return calculation_check(
            float(payload["total"]),
            [float(x) for x in payload["components"]],
            tol,
        )
    if action == "reconcile":
        return reconcile(
            float(payload["left"]),
            float(payload["right"]),
            payload.get("label", "reconciliation"),
            tol,
        )
    return {"ok": False, "error": f"Unknown action: {action}"}

if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "--json":
        payload = json.loads(sys.argv[2])
    else:
        payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))