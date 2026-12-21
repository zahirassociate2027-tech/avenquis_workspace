#!/usr/bin/env python3
"""
Scans C:\\Users\\RAKIB\\Downloads\\submit document against the 29 ApprovedTemplates,
scores FAMES & R format compliance (Century Gothic >= 11pt, A4), keeps the best match
for duplicates, and moves extra/duplicate files to _Extra_and_Duplicates.
"""

import shutil
from pathlib import Path

BASE_DIR = Path(r"C:\Users\RAKIB\Downloads\submit document")
EXTRA_DIR = BASE_DIR / "_Extra_and_Duplicates"

TEMPLATES = [
    # Audit (15)
    ("Audit/Audit_Report_Template.docx", ["audit_report", "audit report", "auditor"]),
    ("Audit/Financial_Position_Template.xlsx", ["financial_position", "financial position", "balance sheet"]),
    ("Audit/Income_Statement_Template.xlsx", ["income_statement", "income statement", "profit or loss"]),
    ("Audit/Changes_in_Equity_Template.xlsx", ["changes_in_equity", "changes in equity"]),
    ("Audit/Cash_Flow_Template.xlsx", ["cash_flow", "cash flow"]),
    ("Audit/Policy_Notes_Template.xlsx", ["policy_notes", "policy notes", "accounting policies"]),
    ("Audit/Accounts_Notes_Template.xlsx", ["accounts_notes", "accounts notes"]),
    ("Audit/Asset_Schedule_Template.xlsx", ["asset_schedule", "asset schedule", "ppe"]),
    ("Audit/Engagement_Letter_Template.docx", ["engagement_letter", "engagement letter", "eoi", "consent", "isa 210"]),
    ("Audit/Requisition_Letter_Template.docx", ["requisition_letter", "requisition letter", "pbc"]),
    ("Audit/Balance_Confirmation_Template.docx", ["balance_confirmation", "balance confirmation", "isa 505"]),
    ("Audit/Management_Letter_Template.docx", ["management_letter", "management letter"]),
    ("Audit/Representation_Letter_Template.docx", ["representation_letter", "representation letter", "isa 580"]),
    ("Audit/Substantive_Workpaper_Template.xlsx", ["substantive_workpaper", "workpaper", "wp-a"]),
    ("Audit/Document_Review_Tracker_Template.xlsx", ["document_review", "tracker"]),
    # RJSC (9)
    ("RJSC/Schedule_X_Annual_Return_Template.docx", ["schedule_x", "schedule x", "annual return"]),
    ("RJSC/Form_XII_Directors_Template.docx", ["form_xii", "form xii", "form 12"]),
    ("RJSC/Form_23B_Auditor_Template.docx", ["form_23b", "23b"]),
    ("RJSC/Form_117_Share_Transfer_Template.docx", ["form_117", "117", "share transfer"]),
    ("RJSC/Form_VI_Office_Change_Template.docx", ["form_vi", "form vi", "office change"]),
    ("RJSC/Form_VIII_Resolution_Template.docx", ["form_viii", "form viii", "resolution"]),
    ("RJSC/RJSC_Technical_Proposal_Template.docx", ["technical_proposal", "technical proposal"]),
    ("RJSC/RJSC_Financial_Proposal_Template.docx", ["financial_proposal", "financial proposal"]),
    ("RJSC/RJSC_Portal_Access_Template.docx", ["portal_access", "portal access"]),
    # Tax (5)
    ("Tax/Tax_Requisition_Template.docx", ["tax_requisition", "tax requisition"]),
    ("Tax/Tax_Checklist_WorkLog_Template.docx", ["tax_checklist", "worklog", "work log", "ptr"]),
    ("Tax/Tax_Computation_Template.xlsx", ["tax_computation", "tax computation", "it-11ga"]),
    ("Tax/Bank_Workings_Template.xlsx", ["bank_workings", "bank workings"]),
    ("Tax/Wealth_Reconciliation_Template.xlsx", ["wealth_reconciliation", "wealth reconciliation"]),
]


def score_format(path: Path) -> int:
    score = 0
    ext = path.suffix.lower()
    try:
        if ext == ".docx":
            from docx import Document
            doc = Document(str(path))
            for s in doc.sections:
                if abs(s.page_width.inches - 8.27) < 0.3:
                    score += 2
                    break
            for p in doc.paragraphs[:30]:
                for r in p.runs:
                    if r.font.name == "Century Gothic":
                        score += 3
                    if r.font.size and r.font.size.pt >= 11:
                        score += 1
                    break
                if score >= 6:
                    break
        elif ext == ".xlsx":
            import openpyxl
            wb = openpyxl.load_workbook(str(path), read_only=True)
            ws = wb.active
            for row in ws.iter_rows(max_row=20, max_col=10):
                for cell in row:
                    if cell.font and cell.font.name == "Century Gothic":
                        score += 3
                    if cell.font and cell.font.size and cell.font.size >= 11:
                        score += 1
                    if score >= 5:
                        break
                if score >= 5:
                    break
            wb.close()
    except Exception:
        pass
    return score


def main():
    BASE_DIR.mkdir(parents=True, exist_ok=True)
    EXTRA_DIR.mkdir(parents=True, exist_ok=True)

    files = [p for p in BASE_DIR.iterdir() if p.is_file() and p.suffix.lower() in (".docx", ".xlsx")]
    matched = {}
    extras = []

    for f in files:
        lname = f.name.lower()
        target = None
        for tpl_name, keys in TEMPLATES:
            if f.suffix.lower() == Path(tpl_name).suffix.lower() and any(k in lname for k in keys):
                target = tpl_name
                break
        if target:
            matched.setdefault(target, []).append(f)
        else:
            extras.append(f)

    found_list = []
    missing_list = []
    moved_list = []

    for tpl_name, _ in TEMPLATES:
        candidates = matched.get(tpl_name, [])
        if not candidates:
            missing_list.append(tpl_name)
        elif len(candidates) == 1:
            found_list.append((tpl_name, candidates[0].name, score_format(candidates[0])))
        else:
            scored = sorted(((score_format(c), c) for c in candidates), key=lambda x: x[0], reverse=True)
            best_score, best_file = scored[0]
            found_list.append((tpl_name, best_file.name, best_score))
            for _, dup in scored[1:]:
                dest = EXTRA_DIR / dup.name
                shutil.move(str(dup), str(dest))
                moved_list.append(dup.name)

    for ex in extras:
        dest = EXTRA_DIR / ex.name
        shutil.move(str(ex), str(dest))
        moved_list.append(ex.name)

    print(f"=== FOUND ({len(found_list)}) ===")
    for tpl, fname, sc in found_list:
        print(f"  [OK] {tpl}  <--  {fname} (format score: {sc})")

    print(f"\n=== MISSING ({len(missing_list)}) ===")
    for tpl in missing_list:
        print(f"  [MISSING] {tpl}")

    print(f"\n=== MOVED TO _Extra_and_Duplicates ({len(moved_list)}) ===")
    for m in moved_list:
        print(f"  -> {m}")


if __name__ == "__main__":
    main()
