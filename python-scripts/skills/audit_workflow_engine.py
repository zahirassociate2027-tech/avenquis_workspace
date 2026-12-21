#!/usr/bin/env python3
"""
FAMES & R External Audit Workflow Engine (CR-01 to CR-06) — Python-first (Zero API Cost).
Generates:
  1. [Client]_Audit_Task_Log_FY_[fy].docx (Resumable Task Log + CR-01..CR-06 + Doc Tracker)
  2. [Client]_Audit_Checklist_Backup.json (Compatible with External Audit HTML Checklist)
"""

import json
import sys
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path

try:
    from docx import Document
    from docx.shared import Pt, Inches, RGBColor
    from docx.enum.text import WD_ALIGN_PARAGRAPH
except ImportError as exc:
    print(json.dumps({
        "ok": False,
        "error": f"Missing python-docx ({exc}). Run: pip install python-docx"
    }))
    sys.exit(1)

BD_TZ = timezone(timedelta(hours=6))

CR_SEED = [
    ("CR-01", "Client Intake & Audit Roadmap", [
        ("1.1", "Company Profile & Contact Information"),
        ("1.2", "Financial Year & Audit Type (New / Existing)"),
        ("1.3", "Initial Document Collection & Review"),
        ("1.4", "Client-specific Audit Roadmap & Checklist"),
        ("1.5", "Google Drive Folder Setup & Progress Tracking"),
    ]),
    ("CR-02", "Engagement Procedures", [
        ("CR-02.01", "Expression of Interest"),
        ("CR-02.02", "Appointment Letter"),
        ("CR-02.03", "Professional Clearance"),
        ("CR-02.04", "Consent Letter"),
        ("CR-02.05", "Acceptance Letter"),
        ("CR-02.06", "Audit Engagement Letter"),
        ("CR-02.07", "Audit Team Intimation"),
        ("CR-02.08", "Independence Declaration"),
    ]),
    ("CR-03", "Preparation of Draft Financial Statements", [
        ("CR-03.01", "Collection of Bank Statements"),
        ("CR-03.02", "Collection of Previous Year's Financial Statements"),
        ("CR-03.03", "Accounts Mapping"),
        ("CR-03.04", "Formatting & Review"),
    ]),
    ("CR-04", "Accounts Review & Preparation of Audit Requisition", [
        ("CR-04.01", "Accounts Review (Calculation, Opening Balance, Equation)"),
        ("CR-04.02", "Risk Analysis, Going Concern & Review Findings"),
        ("CR-04.03", "Head-wise Audit Requisition Preparation"),
        ("CR-04.04", "Requisition Submission"),
        ("CR-04.05", "Formatting"),
    ]),
    ("CR-05", "Head-wise Working & Documentation", [
        ("CR-05.01", "Supporting Documents Collection (Found / Partial / Not Found)"),
        ("CR-05.02", "Account Head-wise Workings"),
        ("CR-05.03", "Balance Confirmation Letters"),
        ("CR-05.04", "Documentation Review"),
        ("CR-05.05", "Reconciliation"),
    ]),
    ("CR-06", "Audit Completion & Reporting", [
        ("CR-06.01", "Finalization of Financial Statements"),
        ("CR-06.02", "Audit Completion Letters"),
        ("CR-06.03", "Audit Report"),
        ("CR-06.04", "DVC Readiness Check"),
        ("CR-06.05", "DVC"),
        ("CR-06.06", "Report Delivery"),
        ("CR-06.07", "Billing & Collection"),
        ("CR-06.08", "File Closing"),
    ]),
]


def set_cg(run, size=11, bold=False):
    run.font.name = "Century Gothic"
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = RGBColor(0, 0, 0)


def init_audit(payload: dict) -> dict:
    client = payload.get("clientName") or "[CLIENT NAME]"
    fy = payload.get("financialYear") or "30 June 2026"
    has_draft = bool(payload.get("hasDraftFs", True))
    out_dir = Path(payload.get("outputDir") or Path.cwd() / "output" / "audit")
    out_dir.mkdir(parents=True, exist_ok=True)

    safe_client = "".join(c if c.isalnum() or c in (" ", "-", "_") else "_" for c in client).strip().replace(" ", "_")
    safe_fy = fy.replace(" ", "_").replace("/", "-")
    now_bd = datetime.now(BD_TZ).strftime("%Y-%m-%d %H:%M BST")

    # 1. Task Log DOCX
    log_path = out_dir / f"{safe_client}_Audit_Task_Log_{safe_fy}.docx"
    doc = Document()
    for section in doc.sections:
        section.page_width = Inches(8.27)
        section.page_height = Inches(11.69)
        section.top_margin = Inches(0.8)
        section.bottom_margin = Inches(0.8)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)

    for txt, sz, b in [
        ("FAMES & R CHARTERED ACCOUNTANTS", 13, True),
        (f"External Audit — Task Log & Roadmap ({client})", 12, True),
        (f"Financial Year: {fy} | Created: {now_bd}", 11, False),
    ]:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_cg(p.add_run(txt), sz, bold=b)

    # Client Profile Table
    set_cg(doc.add_paragraph().add_run("1. Client Profile & Engagement Details"), 12, bold=True)
    fields = [
        ("Client Name", client),
        ("Financial Year", fy),
        ("Job / Engagement ID", payload.get("jobId") or "[OPTIONAL]"),
        ("Audit Start Date", payload.get("startDate") or datetime.now(BD_TZ).strftime("%Y-%m-%d")),
        ("Student / Assigned To", payload.get("student") or "[NAME]"),
        ("Reviewer", payload.get("reviewer") or "[NAME]"),
        ("Engagement Partner", payload.get("partner") or "Shafi Uddin Ahmed, FCA"),
        ("Audit Manager", payload.get("manager") or "Md. Zahirul Islam"),
        ("Draft FS Available", "Yes (CR-03 N/A)" if has_draft else "No (CR-03 Required)"),
    ]
    t1 = doc.add_table(rows=len(fields), cols=2)
    t1.style = "Table Grid"
    for idx, (k, v) in enumerate(fields):
        set_cg(t1.rows[idx].cells[0].paragraphs[0].add_run(k), 11, bold=True)
        set_cg(t1.rows[idx].cells[1].paragraphs[0].add_run(str(v)), 11)

    # Document Tracker (Found / Partial Found / Not Found)
    set_cg(doc.add_paragraph().add_run("\n2. Requisition Document Tracker"), 12, bold=True)
    docs = payload.get("documents") or [
        {"item": "Draft Financial Statements", "status": "Found" if has_draft else "Not Found", "missing": "" if has_draft else "Full Draft FS"},
        {"item": "Prior Year Audited FS", "status": "Not Found", "missing": "Signed PY FS"},
        {"item": "Bank Statements (Full FY)", "status": "Not Found", "missing": "All bank accounts"},
    ]
    t2 = doc.add_table(rows=len(docs) + 1, cols=3)
    t2.style = "Table Grid"
    for c_idx, h in enumerate(["Document / Head", "Status (Found / Partial Found / Not Found)", "What is Still Missing"]):
        set_cg(t2.rows[0].cells[c_idx].paragraphs[0].add_run(h), 11, bold=True)
    for r_idx, d in enumerate(docs, 1):
        set_cg(t2.rows[r_idx].cells[0].paragraphs[0].add_run(d.get("item", "")), 11)
        set_cg(t2.rows[r_idx].cells[1].paragraphs[0].add_run(d.get("status", "Not Found")), 11)
        set_cg(t2.rows[r_idx].cells[2].paragraphs[0].add_run(d.get("missing", "")), 11)

    # Resume Manifest
    set_cg(doc.add_paragraph().add_run("\n3. Resume Manifest"), 12, bold=True)
    next_stage = "CR-02 Engagement Procedures & Independence"
    set_cg(doc.add_paragraph().add_run(f"Current Stage: CR-01 Done\nNext Stage: {next_stage}"), 11)

    doc.add_paragraph()
    set_cg(doc.add_paragraph().add_run("Prepared by: Md. Zahirul Islam\nManager (Audit, Tax & Corporate Compliance)\nFAMES & R Chartered Accountants"), 11)
    doc.core_properties.author = "Md. Zahirul Islam — FAMES & R Chartered Accountants"
    doc.save(str(log_path))

    # 2. HTML Checklist Compatible JSON Backup
    client_id = str(uuid.uuid4())
    topics = []
    for code, title, items in CR_SEED:
        default_status = "N/A" if (code == "CR-03" and has_draft) else ("Done" if code == "CR-01" else "Pending")
        topics.append({
            "id": str(uuid.uuid4()),
            "code": code,
            "title": title,
            "note": "",
            "status": default_status,
            "items": [
                {"id": str(uuid.uuid4()), "code": ic, "title": it, "status": default_status}
                for ic, it in items
            ],
        })

    backup = {
        "version": 1,
        "active": client_id,
        "clients": [{
            "id": client_id,
            "fields": {
                "client": client,
                "fy": fy,
                "job": payload.get("jobId") or "",
                "start": payload.get("startDate") or "",
                "student": payload.get("student") or "",
                "reviewer": payload.get("reviewer") or "",
                "partner": payload.get("partner") or "Shafi Uddin Ahmed, FCA",
                "manager": payload.get("manager") or "Md. Zahirul Islam",
            },
            "topics": topics,
            "trash": [],
        }],
    }
    json_path = out_dir / f"{safe_client}_Audit_Checklist_Backup.json"
    json_path.write_text(json.dumps(backup, indent=2), encoding="utf-8")

    return {
        "ok": True,
        "taskLogDocx": str(log_path),
        "checklistBackupJson": str(json_path),
        "nextStage": next_stage,
    }


if __name__ == "__main__":
    raw = sys.stdin.read().strip()
    payload = json.loads(raw) if raw else {}
    print(json.dumps(init_audit(payload), ensure_ascii=False))
