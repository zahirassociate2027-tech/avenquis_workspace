#!/usr/bin/env python3
"""
Bangladesh Personal Tax Return Specialist (V3.1) — Python-first Engine (Zero API Cost).
Generates:
  1. [Client]_Tax_Requisition_IY_[year].docx (Formal Requisition Letter)
  2. [Client]_Checklist_and_Work_Log_IY_[year].docx (Part A Checklist + Part B Work Log + Resume Manifest)
  3. [Client]_Tax_Computation_IY_[year].xlsx (Client_Profile + Full_Return_Summary)
"""

import json
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

try:
    from docx import Document
    from docx.shared import Pt, Inches, RGBColor
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    import openpyxl
    from openpyxl.styles import Font, Alignment
except ImportError as exc:
    print(json.dumps({
        "ok": False,
        "error": f"Missing Python dependency ({exc}). Run: pip install python-docx openpyxl"
    }))
    sys.exit(1)

BD_TZ = timezone(timedelta(hours=6))

PTR_CHECKLIST = [
    ("PTR-01", "Client Intake & Profile"),
    ("PTR-02", "Tax Requisition Letter"),
    ("PTR-03", "Document Verification"),
    ("PTR-04", "Raw Bank Working (Full Statement)"),
    ("PTR-05", "Debit / Credit Classification"),
    ("PTR-06", "Individual Item Ledgers"),
    ("PTR-07", "Journal & Trial Balance"),
    ("PTR-08", "Master Tax Computation (IT-11GA)"),
    ("PTR-09", "Wealth Reconciliation (IT-10B / IT-10BB)"),
    ("PTR-10", "Internal Review"),
    ("PTR-11", "Client Approval"),
    ("PTR-12", "Authorized Submission / Manual Handoff"),
    ("PTR-13", "File Closing & Archiving"),
]

HEAD_DOCS = {
    "2A": "Employment: Salary Certificate, Form 16 / TDS Challans, Festival Bonus & Perquisites.",
    "2B": "Rent: Tenancy Agreement, Rent Receipts, Municipal Tax, Repair & Mortgage Interest.",
    "2C": "Agriculture: Land Records, Crop Sale Receipts, Cultivation Cost Records.",
    "2D": "Business/Profession: Bank Statements, Trade License, Cashbook, P&L & Balance Sheet.",
    "2E": "Capital Gains: Sale/Purchase Deeds, Share Ledger, BO Statement & Broker Notes.",
    "2F": "Financial Assets: FDR/DPS/Savings Interest Certificates & TDS Certificates.",
    "2G": "Other Sources: Dividend Warrants, Honorarium, Gift Deeds & Supporting Vouchers.",
}


def set_cg(run, size=11, bold=False):
    run.font.name = "Century Gothic"
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = RGBColor(0, 0, 0)


def setup_a4(doc: Document):
    for section in doc.sections:
        section.page_width = Inches(8.27)
        section.page_height = Inches(11.69)
        section.top_margin = Inches(0.8)
        section.bottom_margin = Inches(0.8)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)


def add_credit(doc: Document):
    doc.add_paragraph()
    p = doc.add_paragraph()
    set_cg(
        p.add_run(
            "Prepared by: Md. Zahirul Islam\n"
            "Manager (Audit, Tax & Corporate Compliance)\n"
            "FAMES & R Chartered Accountants"
        ),
        size=11,
    )
    doc.core_properties.author = "Md. Zahirul Islam — FAMES & R Chartered Accountants"



# ===== TAX VERIFICATION GATE (from knowledge.txt §5) =====
# Every tax parameter used in a final computation MUST be verified.
# If any required parameter is unverified, final computation is BLOCKED.

REQUIRED_TAX_PARAMETERS = [
    "individual_tax_rates",
    "investment_rebate_rate",
    "investment_rebate_cap",
    "minimum_tax",
    "surcharge_threshold",
    "surcharge_rate",
    "tds_rates",
    "filing_deadline",
]

def verify_parameters(payload: dict) -> dict:
    """
    Payload may include:
      "taxParameters": {
         "individual_tax_rates": {"verified": true, "source": "ITA 2023", ...},
         "investment_rebate_rate": {"verified": true, ...},
         ...
      }
    OR:
      "assessmentYear": "2026-2027"  -> without verified parameters, status = BLOCKED
    """
    params = payload.get("taxParameters") or {}
    missing = []
    unverified = []
    for p in REQUIRED_TAX_PARAMETERS:
        entry = params.get(p)
        if not entry:
            missing.append(p)
            continue
        if not entry.get("verified"):
            unverified.append(p)
    if missing or unverified:
        return {
            "ok": False,
            "verificationStatus": "BLOCKED",
            "missing": missing,
            "unverified": unverified,
            "reason": "Tax parameters not verified against current NBR/Act/SRO sources. Final computation blocked per knowledge.txt §5.",
            "preliminaryAllowed": True,
        }
    return {"ok": True, "verificationStatus": "VERIFIED", "parameters": params}


def generate_preliminary_summary(payload: dict) -> dict:
    """Preliminary income summary only — NOT final tax payable."""
    client = payload.get("clientName") or "[TAXPAYER NAME]"
    iy = payload.get("incomeYear") or "2025-2026"
    ay = payload.get("assessmentYear") or "2026-2027"
    heads = payload.get("incomeHeads") or ["2A"]
    return {
        "ok": True,
        "type": "PRELIMINARY_ONLY",
        "client": client,
        "incomeYear": iy,
        "assessmentYear": ay,
        "incomeHeads": heads,
        "note": "Preliminary summary only. Final tax computation is BLOCKED until all statutory parameters are verified. See verify_parameters().",
    }


def generate_personal_tax_pack(payload: dict) -> dict:
    client = payload.get("clientName") or "[TAXPAYER NAME]"
    etin = payload.get("etin") or "[e-TIN MISSING]"
    iy = payload.get("incomeYear") or "2025-2026"
    ay = payload.get("assessmentYear") or "2026-2027"
    heads = payload.get("incomeHeads") or ["2A"]
    out_dir = Path(payload.get("outputDir") or Path.cwd() / "output" / "personal_tax")
    out_dir.mkdir(parents=True, exist_ok=True)

    safe_client = "".join(c if c.isalnum() or c in (" ", "-", "_") else "_" for c in client).strip().replace(" ", "_")
    safe_iy = iy.replace("/", "-")
    now_bd = datetime.now(BD_TZ).strftime("%Y-%m-%d %H:%M BST")

    # 1. Requisition Letter DOCX
    req_path = out_dir / f"{safe_client}_Tax_Requisition_IY_{safe_iy}.docx"
    req_doc = Document()
    setup_a4(req_doc)
    set_cg(req_doc.add_paragraph().add_run(f"Date: {datetime.now(BD_TZ).strftime('%d %B %Y')}"), 11)
    set_cg(req_doc.add_paragraph().add_run(f"To: {client}\ne-TIN: {etin}\nAddress: [TAXPAYER ADDRESS]"), 11)
    set_cg(req_doc.add_paragraph().add_run(f"Subject: Document Requisition for Personal Income Tax Return — IY {iy} (AY {ay})"), 11, bold=True)
    set_cg(req_doc.add_paragraph().add_run("Dear Sir/Madam,\n\nPlease provide the following documents for preparation of your Income Tax Return:"), 11)

    req_items = [
        "Copy of NID, e-TIN Certificate, and last year's Income Tax Return & Acknowledgment (PSR).",
        f"Complete Bank Statements for all accounts covering the full Income Year {iy}.",
        "Statement of Assets, Liabilities, and Lifestyle Expenses (IT-10B / IT-10BB).",
        "Investment Rebate evidence (DPS, Savings Certificate, Life Insurance, Zakat, Share/Mutual Fund).",
    ]
    for h in heads:
        if h in HEAD_DOCS:
            req_items.append(HEAD_DOCS[h])

    for idx, item in enumerate(req_items, 1):
        set_cg(req_doc.add_paragraph().add_run(f"{idx}. {item}"), 11)

    set_cg(req_doc.add_paragraph().add_run("\nYours faithfully,\n\n[UNSIGNED DRAFT]\nMd. Zahirul Islam\nManager (Audit, Tax & Corporate Compliance)\nFAMES & R Chartered Accountants"), 11)
    req_doc.core_properties.author = "Md. Zahirul Islam — FAMES & R Chartered Accountants"
    req_doc.save(str(req_path))

    # 2. Checklist & Work Log DOCX
    log_path = out_dir / f"{safe_client}_Checklist_and_Work_Log_IY_{safe_iy}.docx"
    log_doc = Document()
    setup_a4(log_doc)
    for text, sz, b in [
        ("FAMES & R CHARTERED ACCOUNTANTS", 13, True),
        (f"Personal Tax Return — Checklist & Work Log ({client})", 12, True),
        (f"e-TIN: {etin} | Income Year: {iy} | Assessment Year: {ay}", 11, False),
    ]:
        p = log_doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        set_cg(p.add_run(text), sz, bold=b)

    set_cg(log_doc.add_paragraph().add_run("Part A — Task Checklist"), 12, bold=True)
    tbl = log_doc.add_table(rows=len(PTR_CHECKLIST) + 1, cols=3)
    tbl.style = "Table Grid"
    for c_idx, h_text in enumerate(["Task ID", "Stage", "Status"]):
        set_cg(tbl.rows[0].cells[c_idx].paragraphs[0].add_run(h_text), 11, bold=True)
    for r_idx, (tid, tname) in enumerate(PTR_CHECKLIST, 1):
        status = "COMPLETED" if tid in ("PTR-01", "PTR-02") else "PENDING"
        set_cg(tbl.rows[r_idx].cells[0].paragraphs[0].add_run(tid), 11)
        set_cg(tbl.rows[r_idx].cells[1].paragraphs[0].add_run(tname), 11)
        set_cg(tbl.rows[r_idx].cells[2].paragraphs[0].add_run(status), 11)

    set_cg(log_doc.add_paragraph().add_run("\nPart B — Append-Only Work Log"), 12, bold=True)
    set_cg(log_doc.add_paragraph().add_run(f"[{now_bd}] PTR-01 & PTR-02 COMPLETED — Generated Requisition Letter and Control Document."), 11)

    set_cg(log_doc.add_paragraph().add_run("\nResume Manifest"), 12, bold=True)
    set_cg(log_doc.add_paragraph().add_run(f"Next Task: PTR-03 Document Verification\nRequisition File: {req_path.name}\nControl File: {log_path.name}"), 11)
    add_credit(log_doc)
    log_doc.save(str(log_path))

    # 3. Master Tax Computation XLSX Skeleton
    xlsx_path = out_dir / f"{safe_client}_Tax_Computation_IY_{safe_iy}.xlsx"
    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "Client_Profile"
    ws1.page_setup.paperSize = ws1.PAPERSIZE_A4
    cg_font = Font(name="Century Gothic", size=11, color="000000")
    cg_bold = Font(name="Century Gothic", size=11, bold=True, color="000000")

    ws1["A1"] = "FAMES & R CHARTERED ACCOUNTANTS"
    ws1["A1"].font = Font(name="Century Gothic", size=13, bold=True, color="000000")
    ws1["A1"].alignment = Alignment(horizontal="center")
    ws1["A2"] = f"Client Profile — {client} (IY {iy} / AY {ay})"
    ws1["A2"].font = cg_bold

    profile_rows = [("Client Name", client), ("e-TIN", etin), ("Income Year", iy), ("Assessment Year", ay), ("Income Heads", ", ".join(heads))]
    for idx, (k, v) in enumerate(profile_rows, 4):
        ws1[f"A{idx}"] = k
        ws1[f"A{idx}"].font = cg_bold
        ws1[f"B{idx}"] = v
        ws1[f"B{idx}"].font = cg_font

    ws2 = wb.create_sheet("Full_Return_Summary")
    ws2["A1"] = "Full Return Summary (IT-11GA) — TEMPLATE ONLY / PENDING"
    ws2["A1"].font = cg_bold
    wb.save(str(xlsx_path))

    # Tax verification gate: check before declaring any final tax computation
    gate = verify_parameters(payload)

    return {
        "ok": True,
        "requisitionDocx": str(req_path),
        "workLogDocx": str(log_path),
        "taxComputationXlsx": str(xlsx_path),
        "nextTask": "PTR-03 Document Verification",
        "taxVerificationStatus": gate.get("verificationStatus", "UNKNOWN"),
        "taxVerificationMissing": gate.get("missing", []),
        "taxVerificationUnverified": gate.get("unverified", []),
        "finalComputationBlocked": (gate.get("verificationStatus") == "BLOCKED"),
    }


def handle(payload: dict) -> dict:
    action = payload.get("action", "generate")
    if action == "generate":
        return generate_personal_tax_pack(payload)
    if action == "verify_parameters":
        return verify_parameters(payload)
    if action == "preliminary_summary":
        return generate_preliminary_summary(payload)
    return {"ok": False, "error": f"Unknown action: {action}"}


if __name__ == "__main__":
    raw = sys.stdin.read().strip()
    payload = json.loads(raw) if raw else {}
    print(json.dumps(handle(payload), ensure_ascii=False))
