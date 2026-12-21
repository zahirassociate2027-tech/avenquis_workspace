import os, json, datetime

APPROVALS_PATH = os.path.join(os.getcwd(), "Approvals", "approvals.json")

# Actions that MUST have explicit human approval before execution
HUMAN_ONLY = {
    "sign", "seal", "dvc", "filing",
    "external_email", "external_whatsapp", "external_telegram",
    "portal_submit", "fee_payment", "tax_payment",
    "final_document_release", "overwrite", "delete", "bulk_move",
}

def now():
    return datetime.datetime.now().isoformat(timespec="seconds")

def _load():
    if os.path.exists(APPROVALS_PATH):
        with open(APPROVALS_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"approvals": []}

def _save(data):
    os.makedirs(os.path.dirname(APPROVALS_PATH), exist_ok=True)
    with open(APPROVALS_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

def request_approval(approval_id, action_type, client, file_ref, file_hash, approver, scope):
    if action_type not in HUMAN_ONLY:
        return {"ok": False, "error": f"Action '{action_type}' is not in the human-only list."}
    data = _load()
    record = {
        "approval_id": approval_id,
        "action": action_type,
        "client": client,
        "file_ref": file_ref,
        "file_hash": file_hash,
        "approver": approver,
        "scope": scope,
        "timestamp": now(),
        "status": "Pending",
    }
    data["approvals"].append(record)
    _save(data)
    return {"ok": True, "approval_id": approval_id, "status": "Pending"}

def approve(approval_id, approver):
    data = _load()
    target = next((a for a in data["approvals"] if a["approval_id"] == approval_id), None)
    if not target:
        return {"ok": False, "error": f"Approval not found: {approval_id}"}
    if target["status"] != "Pending":
        return {"ok": False, "error": f"Cannot approve (status {target['status']})"}
    target["status"] = "Approved"
    target["approver"] = approver
    target["approved_at"] = now()
    _save(data)
    return {"ok": True, "approval_id": approval_id, "status": "Approved"}

def check_approval(approval_id, action_type, file_hash=None):
    data = _load()
    target = next((a for a in data["approvals"] if a["approval_id"] == approval_id), None)
    if not target:
        return {"ok": False, "error": "Approval not found."}
    if target["action"] != action_type:
        return {"ok": False, "error": f"Action mismatch: expected {target['action']}, got {action_type}"}
    if target["status"] != "Approved":
        return {"ok": False, "error": f"Not approved (status {target['status']})"}
    if file_hash and target.get("file_hash") and target["file_hash"] != file_hash:
        return {"ok": False, "error": "File hash mismatch — document changed since approval."}
    return {"ok": True, "approval_id": approval_id, "approved_by": target.get("approver", "")}

def list_approvals(status=None):
    data = _load()
    items = data["approvals"]
    if status:
        items = [a for a in items if a["status"] == status]
    return {"ok": True, "count": len(items), "approvals": items}

def handle(payload):
    action_op = payload.get("action_op")
    if action_op == "request":
        return request_approval(
            payload.get("approval_id"),
            payload.get("action_type"),
            payload.get("client"),
            payload.get("file_ref"),
            payload.get("file_hash"),
            payload.get("approver", ""),
            payload.get("scope", ""),
        )
    if action_op == "approve":
        return approve(payload.get("approval_id"), payload.get("approver", ""))
    if action_op == "check":
        return check_approval(payload.get("approval_id"), payload.get("action_type"), payload.get("file_hash"))
    if action_op == "list":
        return list_approvals(payload.get("status"))
    return {"ok": False, "error": f"Unknown action_op: {action_op}"}

if __name__ == "__main__":
    import sys
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))