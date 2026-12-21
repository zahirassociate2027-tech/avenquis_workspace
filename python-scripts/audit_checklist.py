import sys, json, os, datetime

BASE = os.path.join(os.getcwd(), "Clients")

# Authoritative checklist (6 stages, 43 tasks including HTML Review items)
CHECKLIST = {
    "CR-01": {
        "title": "Client Intake & Audit Roadmap",
        "note": "Reuse verified existing folders and registers; avoid unnecessary duplicates.",
        "items": [
            ("1.1", "Company Profile & Contact Information"),
            ("1.2", "Financial Year & Audit Type (New / Existing)"),
            ("1.3", "Initial Document Collection & Review"),
            ("1.4", "Client-specific Audit Roadmap & Checklist"),
            ("1.5", "Google Drive Folder Setup & Progress Tracking"),
        ],
    },
    "CR-02": {
        "title": "Engagement Procedures",
        "note": "Professional clearance: record portal submission and clearance evidence; N/A only when the previous auditor is our firm. Letters: complete after required signatures.",
        "items": [
            ("CR-02.01", "Expression of Interest"),
            ("CR-02.02", "Appointment Letter"),
            ("CR-02.03", "Professional Clearance"),
            ("CR-02.04", "Consent Letter"),
            ("CR-02.05", "Acceptance Letter"),
            ("CR-02.06", "Audit Engagement Letter"),
            ("CR-02.07", "Audit Team Intimation"),
        ],
    },
    "CR-03": {
        "title": "Preparation of Draft Financial Statements",
        "note": "Apply shared review checks where relevant: calculations, comparative/opening balances, financial statements and notes, cash flow, differences and corrections.",
        "items": [
            ("CR-03.01", "Collection of Bank Statements"),
            ("CR-03.02", "Collection of Previous Year Financial Statements"),
            ("CR-03.03", "Accounts Mapping"),
            ("CR-03.04", "Formatting & Review"),
            ("Review", "Calculation Review"),
            ("Review", "Previous Year & Opening Balance Reconciliation"),
            ("Review", "Financial Statements & Notes Reconciliation"),
            ("Review", "Cash Flow Reconciliation"),
            ("Review", "Identification of Differences & Corrections"),
        ],
    },
    "CR-04": {
        "title": "Accounts Review & Preparation of Audit Requisition",
        "note": "Keep accounts corrections separate from audit issues. Requisition submission requires separate approval.",
        "items": [
            ("CR-04.01", "Accounts Review"),
            ("CR-04.02", "Review Findings"),
            ("CR-04.03", "Head-wise Audit Requisition Preparation"),
            ("CR-04.04", "Requisition Submission"),
            ("Review", "Calculation Review"),
            ("Review", "Previous Year & Opening Balance Reconciliation"),
            ("Review", "Financial Statements & Notes Reconciliation"),
            ("Review", "Cash Flow Reconciliation"),
            ("Review", "Identification of Differences & Corrections"),
        ],
    },
    "CR-05": {
        "title": "Head-wise Working & Documentation",
        "note": "Prepare workings applicable to the company account heads. Complete bank workings before sending bank confirmation letters.",
        "items": [
            ("CR-05.01", "Supporting Documents Collection"),
            ("CR-05.02", "Account Head-wise Workings"),
            ("CR-05.03", "Balance Confirmation Letters"),
            ("CR-05.04", "Documentation Review"),
            ("CR-05.05", "Reconciliation"),
        ],
    },
    "CR-06": {
        "title": "Audit Completion & Reporting",
        "note": "Review and separate approval are required for final signing, DVC issuance and report delivery.",
        "items": [
            ("CR-06.01", "Finalization of Financial Statements"),
            ("CR-06.02", "Audit Completion Letters"),
            ("CR-06.03", "Audit Report"),
            ("CR-06.04", "DVC Readiness Check"),
            ("CR-06.05", "DVC"),
            ("CR-06.06", "Report Delivery"),
            ("CR-06.07", "Billing & Collection"),
            ("CR-06.08", "File Closing"),
        ],
    },
}

VALID_STATUS = {"Pending", "Done", "N/A", "Found", "Not Found", "Partial"}

def now_iso():
    return datetime.datetime.now().isoformat(timespec="seconds")

def client_dir(client, fy):
    safe_client = "".join(ch if ch.isalnum() or ch in "-_ " else "-" for ch in client).strip().replace(" ", "-")
    safe_fy = "".join(ch if ch.isalnum() or ch in "-_" else "-" for ch in fy).strip()
    if not safe_client or not safe_fy:
        raise ValueError("Client name and FY are required.")
    return os.path.join(BASE, f"{safe_client}_{safe_fy}")

def init_checklist(client, fy, fields=None):
    cdir = client_dir(client, fy)
    os.makedirs(cdir, exist_ok=True)
    checklist_path = os.path.join(cdir, "checklist.json")
    if os.path.exists(checklist_path):
        with open(checklist_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return {"ok": True, "path": checklist_path, "created": False, "summary": summarize(data)}
    items = []
    for code, topic in CHECKLIST.items():
        for sub_code, title in topic["items"]:
            items.append({
                "topic": code,
                "code": sub_code,
                "title": title,
                "status": "Pending",
                "updatedAt": now_iso(),
            })
    data = {
        "meta": {
            "client": client,
            "fy": fy,
            "createdAt": now_iso(),
            "version": 1,
        },
        "fields": fields or {},
        "items": items,
    }
    with open(checklist_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    return {"ok": True, "path": checklist_path, "created": True, "summary": summarize(data)}

def load_checklist(cdir):
    checklist_path = os.path.join(cdir, "checklist.json")
    if not os.path.exists(checklist_path):
        raise FileNotFoundError("checklist.json not found for this client/FY.")
    with open(checklist_path, "r", encoding="utf-8") as f:
        return json.load(f), checklist_path

def save_checklist(data, path):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

def summarize(data):
    totals = {}
    for it in data["items"]:
        totals[it["status"]] = totals.get(it["status"], 0) + 1
    return {"total": len(data["items"]), "statusCounts": totals}

def get_checklist(client, fy):
    cdir = client_dir(client, fy)
    data, path = load_checklist(cdir)
    return {"ok": True, "path": path, "meta": data["meta"], "items": data["items"], "summary": summarize(data)}

def set_status(client, fy, code, status, title=None):
    if status not in VALID_STATUS:
        return {"ok": False, "error": f"Invalid status. Must be one of {sorted(VALID_STATUS)}"}
    cdir = client_dir(client, fy)
    data, path = load_checklist(cdir)
    matches = [it for it in data["items"] if it["code"] == code and (title is None or it["title"] == title)]
    if not matches:
        return {"ok": False, "error": f"Item not found: code={code} title={title}"}
    for it in matches:
        if it["code"] == "CR-02.03" and status == "Done" and not (it.get("evidence") or "").strip():
            return {"ok": False, "error": "ICAB portal evidence is required before marking Professional Clearance Done."}
        it["status"] = status
        it["updatedAt"] = now_iso()
    save_checklist(data, path)
    return {"ok": True, "updated": len(matches), "summary": summarize(data)}

def log_append(client, fy, entry):
    cdir = client_dir(client, fy)
    os.makedirs(cdir, exist_ok=True)
    log_path = os.path.join(cdir, "task-log.md")
    checkpoint_path = os.path.join(cdir, "checkpoint.json")
    data, _ = load_checklist(cdir)
    ts = now_iso()
    with open(log_path, "a", encoding="utf-8") as f:
        f.write(f"- [{ts}] {entry}\n")
    checkpoint = {
        "client": client,
        "fy": fy,
        "lastUpdated": ts,
        "summary": summarize(data),
        "items": data["items"],
        "lastLog": entry,
    }
    with open(checkpoint_path, "w", encoding="utf-8") as f:
        json.dump(checkpoint, f, indent=2, ensure_ascii=False)
    return {"ok": True, "logPath": log_path, "checkpointPath": checkpoint_path}


def set_evidence(client, fy, code, evidence, title=None):
    cdir = client_dir(client, fy)
    data, path = load_checklist(cdir)
    matches = [it for it in data["items"] if it["code"] == code and (title is None or it["title"] == title)]
    if not matches:
        return {"ok": False, "error": f"Item not found: code={code}"}
    for it in matches:
        it["evidence"] = evidence or ""
        it["updatedAt"] = now_iso()
    save_checklist(data, path)
    return {"ok": True, "updated": len(matches), "evidence": evidence}
def handle(payload):
    action = payload.get("action")
    client = payload.get("client")
    fy = payload.get("fy")
    if action == "init":
        return init_checklist(client, fy, payload.get("fields"))
    if action == "get":
        return get_checklist(client, fy)
    if action == "set_evidence":
        return set_evidence(client, fy, payload.get("code"), payload.get("evidence", ""), payload.get("title"))
    if action == "set_status":
        return set_status(client, fy, payload.get("code"), payload.get("status"), payload.get("title"))
    if action == "log_append":
        return log_append(client, fy, payload.get("entry", ""))
    if action == "summary":
        cdir = client_dir(client, fy)
        data, _ = load_checklist(cdir)
        return {"ok": True, "summary": summarize(data)}
    return {"ok": False, "error": f"Unknown action: {action}"}

if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "--json":
        payload = json.loads(sys.argv[2])
    else:
        payload = json.loads(sys.stdin.read())
    result = handle(payload)
    print(json.dumps(result, ensure_ascii=False))