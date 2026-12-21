#!/usr/bin/env python3
"""
RJSC Company Filings — Python-first DOCX & Checklist Generator (Zero API Cost).
Generates Century Gothic .docx packs for:
  1. annual-return (AGM, Schedule X, Form XII/23B)
  2. share-transfer (Form 117, Board Approval, Register of Members)
  3. office-change (Board/EGM, Form VIII, Proof Documents)
  4. portal-access (Entity ID, Authorisation Letter)
"""

import json
import os
import sys
from datetime import datetime
from pathlib import Path

try:
    from docx import Document
    from docx.shared import Pt, Inches, RGBColor
    from docx.enum.text import WD_ALIGN_PARAGRAPH
except ImportError:
    print(json.dumps({
        "ok": False,
        "error": "python-docx is not installed. Run: pip install python-docx"
    }))
    sys.exit(1)


TOPIC_META = {
    "annual-return": {
        "title": "RJSC Annual Return Filing Pack",
        "forms": ["Schedule X (Annual Return)", "Audited Financial Statements", "Form XII (if directors changed)", "Form 23B (Auditor Consent)"],
        "sections": [
            "1. Notice of Annual General Meeting (AGM)",
            "2. Minutes of the Annual General Meeting",
            "3. Board Resolution Approving Audited Accounts",
            "4. Schedule X — Annual Return Particulars [verify]",
            "5. Filing Checklist & Statutory Register Update"
        ],
    },
    "share-transfer": {
        "title": "RJSC Share Transfer Filing Pack",
        "forms": ["Form 117 (Instrument of Transfer)", "Board Resolution", "Share Certificates", "Register of Members"],
        "sections": [
            "1. Share Transfer Request & Board Notice",
            "2. Board Resolution Approving Share Transfer",
            "3. Form 117 — Instrument of Share Transfer [verify]",
            "4. Stamp Duty & Register of Members Update [verify]",
            "5. Filing Checklist"
        ],
    },
    "office-change": {
        "title": "RJSC Registered Office Address Change Pack",
        "forms": ["Form VIII (Notice of Situation/Change)", "Board / EGM Resolution", "Tenancy Agreement / Utility Bill"],
        "sections": [
            "1. Board / EGM Notice & Resolution",
            "2. Form VIII — Notice of Change of Registered Office [verify]",
            "3. Supporting Proof Documents Checklist",
            "4. Filing Checklist"
        ],
    },
    "portal-access": {
        "title": "RJSC Portal Entity ID & Authorisation Pack",
        "forms": ["Board Resolution for Authorised Person", "Authorisation Letter on Company Letterhead"],
        "sections": [
            "1. Board Resolution for RJSC/eBRS Portal Access",
            "2. Authorisation Letter for Authorised Representative",
            "3. Portal Credentials & Security Reminder (Keep Offline)"
        ],
    },

    "form-12": {
        "title": "RJSC Form XII - Particulars of Directors / Management",
        "forms": ["Form XII"],
        "sections": [
            "1. Director / Management Change Details",
            "2. Form XII - Particulars of Directors [verify]",
            "3. Board / AGM Resolution (if appointment/change)",
            "4. Filing Checklist",
        ],
    },
    "form-23b": {
        "title": "RJSC Form 23B - Auditor Appointment Intimation",
        "forms": ["Form 23B"],
        "sections": [
            "1. Auditor Appointment Resolution",
            "2. Form 23B - Auditor Consent / Intimation [verify]",
            "3. Auditor Acceptance / Refusal Evidence",
            "4. Filing Checklist",
        ],
    },
    "form-9": {
        "title": "RJSC Form IX - Filing",
        "forms": ["Form IX"],
        "sections": [
            "1. Form IX - [verify applicable event]",
            "2. Supporting Documents",
            "3. Filing Checklist",
        ],
    },
    "form-15": {
        "title": "RJSC Form XV - Filing",
        "forms": ["Form XV"],
        "sections": [
            "1. Form XV - [verify applicable event]",
            "2. Supporting Documents",
            "3. Filing Checklist",
        ],
    },
    "company-registration": {
        "title": "RJSC Company Registration Forms (Incorporation)",
        "forms": ["Name Clearance", "Incorporation Application", "MOA/AOA"],
        "sections": [
            "1. Company Name Clearance",
            "2. Incorporation Application",
            "3. MOA & AOA",
            "4. Registered Office Documents",
            "5. Filing Checklist",
        ],
    },}


def set_century_gothic(run, size=11, bold=False):
    run.font.name = "Century Gothic"
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = RGBColor(0, 0, 0)



# ===== APPROVED TEMPLATE MAP (from ApprovedTemplates/RJSC/) =====
# Each topic references one or more approved RJSC PDF templates.
TEMPLATE_MAP = {
    "annual-return": {
        "templates": [
            "ApprovedTemplates/RJSC/RJSC_Schedule X.pdf",
        ],
        "forms": ["Schedule X", "Form XII (if directors changed)", "Form 23B (Auditor Consent)"],
    },
    "share-transfer": {
        "templates": [
            "ApprovedTemplates/RJSC/FORM-117.pdf",
        ],
        "forms": ["Form 117"],
    },
    "office-change": {
        "templates": [
            "ApprovedTemplates/RJSC/RJSC __ Form VI.pdf",
            "ApprovedTemplates/RJSC/__ Form-VIII __.pdf",
        ],
        "forms": ["Form VI", "Form VIII"],
    },
    "portal-access": {
        "templates": [
            "ApprovedTemplates/RJSC/RJSC_ Summary of Balance Sheet and Profit & Loss Account.pdf",
        ],
        "forms": ["RJSC Summary of Balance Sheet and P&L"],
    },
    "form-12": {
        "templates": [
            "ApprovedTemplates/RJSC/FORM XII.pdf",
        ],
        "forms": ["Form XII"],
    },
    "form-23b": {
        "templates": [
            "ApprovedTemplates/RJSC/___ RJSC ___ Form 23B.pdf",
        ],
        "forms": ["Form 23B"],
    },
    "form-9": {
        "templates": [
            "ApprovedTemplates/RJSC/FORM IX.pdf",
        ],
        "forms": ["Form IX"],
    },
    "form-15": {
        "templates": [
            "ApprovedTemplates/RJSC/__ Form-XV __.pdf",
        ],
        "forms": ["Form XV"],
    },
    "company-registration": {
        "templates": [
            "ApprovedTemplates/RJSC/কোম্পানি_বাণিজ্য সংগঠন _ ফরম _ যৌথমূলধন কোম্পানি ও ফার্মসমূহের পরিদপ্তর.pdf",
        ],
        "forms": ["Company Registration Forms"],
    },
}


def get_template_info(topic):
    """Return template metadata for a given RJSC topic."""
    info = TEMPLATE_MAP.get(topic)
    if not info:
        return {"templates": [], "forms": []}
    return info

def generate_rjsc_pack(payload: dict) -> dict:
    topic = payload.get("topic", "annual-return")
    if topic not in TOPIC_META:
        topic = "annual-return"

    meta = TOPIC_META[topic]
    company = payload.get("companyName") or "[COMPANY NAME LIMITED]"
    reg_no = payload.get("regNo") or "[C-NO. / REG NO.]"
    fy = payload.get("financialYear") or "[FY YYYY-YYYY]"
    out_dir = Path(payload.get("outputDir") or Path.cwd() / "output" / "rjsc")
    out_dir.mkdir(parents=True, exist_ok=True)

    safe_company = "".join(c if c.isalnum() or c in (" ", "-", "_") else "_" for c in company).strip().replace(" ", "_")
    filename = f"{safe_company}_RJSC_{topic.replace('-', '_')}.docx"
    out_path = out_dir / filename

    doc = Document()
    for section in doc.sections:
        section.page_width = Inches(8.27)   # A4
        section.page_height = Inches(11.69)
        section.top_margin = Inches(0.8)
        section.bottom_margin = Inches(0.8)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)

    # Cover Page
    p_firm = doc.add_paragraph()
    p_firm.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_century_gothic(p_firm.add_run("FAMES & R CHARTERED ACCOUNTANTS"), size=13, bold=True)

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_century_gothic(p_title.add_run(meta["title"]), size=14, bold=True)

    p_sub = doc.add_paragraph()
    p_sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_century_gothic(p_sub.add_run(f"Client: {company} | Reg: {reg_no} | Period: {fy}"), size=11)

    table = doc.add_table(rows=4, cols=2)
    table.style = "Table Grid"
    rows_data = [
        ("Company Name", company),
        ("RJSC Registration / C-No.", reg_no),
        ("Financial Year / Period", fy),
        ("Prepared Date", datetime.now().strftime("%d %B %Y")),
    ]
    for idx, (k, v) in enumerate(rows_data):
        set_century_gothic(table.rows[idx].cells[0].paragraphs[0].add_run(k), size=11, bold=True)
        set_century_gothic(table.rows[idx].cells[1].paragraphs[0].add_run(v), size=11)

    # Sections (each on a new page)
    for sec_title in meta["sections"]:
        doc.add_page_break()
        h = doc.add_paragraph()
        set_century_gothic(h.add_run(sec_title), size=12, bold=True)
        body = doc.add_paragraph()
        set_century_gothic(
            body.add_run(
                f"[DRAFT FOR REVIEW — {company} ({reg_no})]\n"
                "Complete all [PLACEHOLDER] fields and verify [verify] items against roc.gov.bd / eBRS before signing or filing."
            ),
            size=11,
        )

    # Attribution
    doc.add_paragraph()
    p_attr = doc.add_paragraph()
    set_century_gothic(
        p_attr.add_run(
            "Prepared by: Md. Zahirul Islam\n"
            "Manager (Audit, Tax & Corporate Compliance)\n"
            "FAMES & R Chartered Accountants"
        ),
        size=11,
    )

    doc.core_properties.author = "Md. Zahirul Islam — FAMES & R Chartered Accountants"
    doc.save(str(out_path))

    tmpl = get_template_info(topic)
    return {
        "ok": True,
        "topic": topic,
        "filePath": str(out_path),
        "forms": meta["forms"],
        "verifyItems": [s for s in meta["sections"] if "[verify]" in s],
        "templates": tmpl.get("templates", []),
        "templateForms": tmpl.get("forms", []),
    }


if __name__ == "__main__":
    raw = sys.stdin.read().strip()
    payload = json.loads(raw) if raw else {}
    print(json.dumps(generate_rjsc_pack(payload), ensure_ascii=False))
