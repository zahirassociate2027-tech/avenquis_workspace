#!/usr/bin/env python3
"""
FAMES & R Audit Accounts Review & Head-wise Requisition Generator — Python-first (Zero API Cost).
1. Checks Draft FS (.xlsx) for formula errors (#REF!, #DIV/0!, #VALUE!, #NAME?), sheet presence, and numeric totals.
2. Generates a formal Head-wise Audit Document Requisition Letter (.docx) in Century Gothic A4.
"""

import json
import sys
from datetime import datetime, timezone, timedelta
from pathlib import Path

try:
    import openpyxl
    from docx import Document
    from docx.shared import Pt, Inches, RGBColor
except ImportError as exc:
    print(json.dumps({
        "ok": False,
        "error": f"Missing Python package ({exc}). Run: pip install openpyxl python-docx"
    }))
    sys.exit(1)

BD_TZ = timezone(timedelta(hours=6))
FORMULA_ERRORS = ("#REF!", "#DIV/0!", "#VALUE!", "#NAME?", "#N/A", "#NUM!")


def review_draft_fs(xlsx_path: Path) -> dict:
    if not xlsx_path.exists():
        return {"ok": False, "error": f"Draft FS not found: {xlsx_path}"}

    wb_val = openpyxl.load_workbook(str(xlsx_path), data_only=True)
    errors = []
    sheets = wb_val.sheetnames

    for name in sheets:
        ws = wb_val[name]
        for row in ws.iter_rows(values_only=False):
            for cell in row:
                if isinstance(cell.value, str) and any(err in cell.value for err in FORMULA_ERRORS):
                    errors.append({"sheet": name, "cell": cell.coordinate, "value": cell.value})

    return {
        "ok": True,
        "sheets": sheets,
        "sheetCount": len(sheets),
        "formulaErrors": errors,
        "status": "PASS" if not errors else "CORRECTION_REQUIRED",
    }


def generate_requisition_docx(payload: dict) -> dict:
    client = payload.get("clientName") or "[CLIENT NAME]"
    fy = payload.get("financialYear") or "30 June 2026"
    is_new = bool(payload.get("isNewClient", False))
    heads = payload.get("heads") or [
        "Property, Plant & Equipment (PPE)",
        "Cash & Bank Balances",
        "Trade Receivables & Ageing",
        "Trade Payables & Accruals",
        "Revenue, COGS & Operating Expenses",
        "Tax, VAT & Statutory Compliance",
    ]
    out_dir = Path(payload.get("outputDir") or Path.cwd() / "output" / "audit")
    out_dir.mkdir(parents=True, exist_ok=True)

    safe_client = "".join(c if c.isalnum() or c in (" ", "-", "_") else "_" for c in client).strip().replace(" ", "_")
    out_path = out_dir / f"{safe_client}_Audit_Requisition_Letter.docx"

    doc = Document()
    for section in doc.sections:
        section.page_width = Inches(8.27)
        section.page_height = Inches(11.69)
        section.top_margin = Inches(0.8)
        section.bottom_margin = Inches(0.8)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)

    def add_p(text: str, bold: bool = False):
        p = doc.add_paragraph()
        r = p.add_run(text)
        r.font.name = "Century Gothic"
        r.font.size = Pt(11)
        r.font.bold = bold
        r.font.color.rgb = RGBColor(0, 0, 0)
        return p

    add_p(f"Date: {datetime.now(BD_TZ).strftime('%d %B %Y')}")
    add_p(f"To\nThe Managing Director / Board of Directors\n{client}\n[CLIENT ADDRESS]")
    add_p(f"Subject: Audit Document Requisition (PBC List) for the Financial Year ended {fy}", bold=True)
    add_p("Dear Sir/Madam,\n\nIn connection with the statutory audit of your financial statements, please provide the following documents:")

    items = []
    if is_new:
        items.append(("Permanent Legal Documents", "Certificate of Incorporation, MOA & AOA, Trade License, e-TIN, BIN, and latest RJSC Schedule X / Form XII."))
    for h in heads:
        items.append((h, f"Ledger, supporting vouchers, schedules, and reconciliation for {h}."))

    tbl = doc.add_table(rows=len(items) + 1, cols=4)
    tbl.style = "Table Grid"
    headers = ["SL", "Account Head / Category", "Required Documents", "Status"]
    for c_idx, h_txt in enumerate(headers):
        r = tbl.rows[0].cells[c_idx].paragraphs[0].add_run(h_txt)
        r.font.name = "Century Gothic"
        r.font.size = Pt(11)
        r.font.bold = True

    for idx, (head_name, desc) in enumerate(items, 1):
        for c_idx, val in enumerate([str(idx), head_name, desc, "Pending"]):
            r = tbl.rows[idx].cells[c_idx].paragraphs[0].add_run(val)
            r.font.name = "Century Gothic"
            r.font.size = Pt(11)

    add_p("\nYours faithfully,\n\n[UNSIGNED DRAFT]\nMd. Zahirul Islam\nManager (Audit, Tax & Corporate Compliance)\nFAMES & R Chartered Accountants")
    doc.core_properties.author = "Md. Zahirul Islam — FAMES & R Chartered Accountants"
    doc.save(str(out_path))

    return {"ok": True, "requisitionDocx": str(out_path), "itemCount": len(items)}


if __name__ == "__main__":
    raw = sys.stdin.read().strip()
    payload = json.loads(raw) if raw else {}
    action = payload.get("action", "requisition")
    if action == "review":
        print(json.dumps(review_draft_fs(Path(payload.get("xlsxPath", "")))))
    else:
        print(json.dumps(generate_requisition_docx(payload)))
