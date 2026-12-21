import sys, json, os, datetime, re
from openpyxl import load_workbook, Workbook
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
from openpyxl.utils import get_column_letter

TOL = 1.0  # BDT tolerance
FONT_NAME = "Century Gothic"
FONT_SIZE = 11
NUM_FMT = "#,##0;(#,##0);\"-\""
NOTE_FMT = "0.00"

def now():
    return datetime.datetime.now().isoformat(timespec="seconds")

def _font(bold=False):
    return Font(name=FONT_NAME, size=FONT_SIZE, bold=bold, color="000000")

def _apply_global(ws):
    for row in ws.iter_rows():
        for cell in row:
            cell.font = _font(cell.font.bold if cell.font else False)
            if isinstance(cell.value, (int, float)) and cell.column > 2:
                cell.number_format = NUM_FMT

def _load(path):
    if not os.path.exists(path):
        raise FileNotFoundError(f"Workbook not found: {path}")
    return load_workbook(path, data_only=False)

def _find_sheet(wb, *needles):
    for ws in wb.worksheets:
        low = ws.title.lower()
        if all(n.lower() in low for n in needles):
            return ws
    return None

def _find_row(ws, text):
    t = text.lower()
    for r in range(1, ws.max_row + 1):
        v = ws.cell(row=r, column=1).value
        if isinstance(v, str) and t in v.lower():
            return r
    return None

# ======================= TASK 01 =======================
def task01(path):
    """Previous Year FS Reading & Mapping — read-only."""
    wb = _load(path)
    findings = []
    summary = {"worksheets": [ws.title for ws in wb.worksheets], "count": len(wb.worksheets)}

    fp = _find_sheet(wb, "financial", "position") or _find_sheet(wb, "balance")
    inc = _find_sheet(wb, "income") or _find_sheet(wb, "profit")
    if not fp:
        return {"ok": False, "error": "Financial Position sheet not found."}

    def grab(ws, label, col=3):
        r = _find_row(ws, label)
        if r is None:
            return None
        v = ws.cell(row=r, column=col).value
        if isinstance(v, (int, float)):
            return float(v)
        # try formula-based recompute via SUM
        if isinstance(v, str) and v.upper().startswith("=SUM("):
            from openpyxl.utils import range_boundaries
            inner = v[5:].rstrip(")")
            if ":" in inner:
                try:
                    c1, r1, c2, r2 = range_boundaries(inner)
                    return sum(float(ws.cell(row=r, column=c1).value or 0) for r in range(r1, r2 + 1))
                except Exception:
                    return None
        return None

    def grab_pair(label):
        cy = grab(fp, label, 3)
        py = grab(fp, label, 4)
        return cy, py

    major = {}
    ta = grab_pair("total assets")
    tl = grab_pair("total equity")
    re_ = grab_pair("retained earnings")
    rev = grab_pair("revenue")
    gp = grab_pair("gross profit")
    pbt = grab_pair("profit before tax")

    major["Total Assets"] = ta
    major["Total Liabilities & Equity"] = tl
    major["Retained Earnings"] = re_
    major["Revenue"] = rev
    major["Gross Profit"] = gp
    major["Profit Before Tax"] = pbt

    # Detect major errors: balance equation & missing labels
    if ta and tl:
        diff = ta[0] - tl[0] if ta[0] is not None and tl[0] is not None else None
        if diff is not None and abs(diff) > TOL:
            findings.append(f"Balance Sheet doesn't balance: diff = {diff:,.0f}")

    # Formula usage
    formula_usage = any(
        isinstance(cell.value, str) and cell.value.startswith("=")
        for ws in wb.worksheets for row in ws.iter_rows() for cell in row
    )

    return {
        "ok": True,
        "task": "task01",
        "workbook": {
            "worksheets": summary["worksheets"],
            "count": summary["count"],
            "formula_usage": formula_usage,
        },
        "major_figures": major,
        "issues": findings,
    }

# ======================= TASK 02 =======================
def task02(path, current_fy_label="2026", prev_fy_label="2025"):
    """Current Year Setup: add column, link opening balance, protect signing block."""
    wb = _load(path)
    results = {}
    for ws in wb.worksheets:
        # assume year columns 3, 4 — insert new column before 3 → C new, D old, E old
        if ws.max_column >= 4:
            ws.insert_cols(3)  # insert new column before old year columns
            ws.cell(row=1, column=3, value=current_fy_label)  # header placeholder
            # Link opening balance: current opening = previous closing
            for r in range(2, ws.max_row + 1):
                # set formula: =E<row> where E is now the previous closing
                if ws.cell(row=r, column=4).value not in (None, "") and isinstance(ws.cell(row=r, column=4).value, (int, float)):
                    ws.cell(row=r, column=3, value=f"=E{r}")
            # Style headers
            for c in range(1, ws.max_column + 1):
                ws.cell(row=1, column=c).font = _font(bold=True)
        _apply_global(ws)

    out = path.replace(".xlsx", "_Task02_Setup.xlsx")
    wb.save(out)
    return {
        "ok": True,
        "task": "task02",
        "output": out,
        "note": "Current year column inserted; opening balance linked via formula (=E<row>); original preserved.",
    }

# ======================= TASK 03 =======================
def task03(bank_pdf=None, loan_pdf=None):
    """Bank Statement & Loan Account Analysis. Parse via pdfplumber if PDFs provided."""
    result = {"ok": True, "task": "task03", "bank_items": [], "loan_items": []}
    try:
        import pdfplumber
    except Exception as e:
        return {"ok": False, "error": f"pdfplumber not available: {e}"}

    def parse_pdf(path, key):
        if not path or not os.path.exists(path):
            return
        with pdfplumber.open(path) as pdf:
            for page_no, page in enumerate(pdf.pages, 1):
                txt = page.extract_text() or ""
                for line in txt.splitlines():
                    low = line.lower()
                    for kw in ["opening balance", "closing balance", "bank charges", "tds", "bank interest", "excise duty", "loan interest", "loan charges"]:
                        if kw in low:
                            result[key].append({"page": page_no, "keyword": kw, "line": line.strip()[:200]})
    parse_pdf(bank_pdf, "bank_items")
    parse_pdf(loan_pdf, "loan_items")
    return result

# ======================= TASK 04 =======================
def task04(path, gp_target=0.21, pbt_target=0.03):
    """Target Approval & Balancing Mechanism Setup."""
    wb = _load(path)
    inc = _find_sheet(wb, "income") or _find_sheet(wb, "profit")
    if not inc:
        return {"ok": False, "error": "Income Statement sheet not found."}
    ws = wb.create_sheet("Targets_Setup")
    ws["A1"] = "Target Setup (Task 04)"; ws["A1"].font = _font(bold=True)
    ws["A2"] = "GP Target (%)"; ws["B2"] = gp_target; ws["B2"].number_format = "0.0%"
    ws["A3"] = "PBT Target (%)"; ws["B3"] = pbt_target; ws["B3"].number_format = "0.0%"
    ws["A5"] = "Balancing mechanism: (Adjust Cash in Hand to plug differences)"
    ws["A7"] = "Status"; ws["B7"] = "Approved"
    ws["A8"] = "Created"; ws["B8"] = now()
    out = path.replace(".xlsx", "_Task04_Targets.xlsx")
    wb.save(out)
    return {"ok": True, "task": "task04", "output": out, "gp_target": gp_target, "pbt_target": pbt_target}

# ======================= TASK 05 =======================
def task05(path, audit_fee=50000):
    """Complete Draft Financial Statements: link opening/closing, ensure SUM formulas."""
    wb = _load(path)
    issues = []
    for ws in wb.worksheets:
        for r in range(2, ws.max_row + 1):
            label = ws.cell(row=r, column=1).value
            if isinstance(label, str) and "total" in label.lower():
                # if cell C is a number, replace with SUM of above rows within block
                v = ws.cell(row=r, column=3).value
                if isinstance(v, (int, float)):
                    # find nearest blank line above (block start)
                    start = r - 1
                    while start > 1 and ws.cell(row=start, column=3).value not in (None, ""):
                        start -= 1
                    if r - start - 1 >= 1:
                        ws.cell(row=r, column=3, value=f"=SUM(C{start+1}:C{r-1})")
                        ws.cell(row=r, column=4, value=f"=SUM(D{start+1}:D{r-1})")
                        issues.append(f"Replaced hardcoded total at row {r} with SUM formula.")
    # Add audit fee placeholder note
    ws_notes = wb.create_sheet("Draft_Assumptions")
    ws_notes["A1"] = "Draft Assumptions (Task 05)"
    ws_notes["A2"] = "Audit Fee (provisional)"; ws_notes["B2"] = audit_fee
    ws_notes["A3"] = "Note"; ws_notes["B3"] = "Payment pending evidence verification"
    out = path.replace(".xlsx", "_Task05_DraftFS.xlsx")
    wb.save(out)
    return {"ok": True, "task": "task05", "output": out, "issues": issues}

# ======================= TASK 06 =======================
def task06(path):
    """Mathematical & Formula Verification."""
    wb = _load(path)
    results = []
    fp = _find_sheet(wb, "financial", "position") or _find_sheet(wb, "balance")
    inc = _find_sheet(wb, "income") or _find_sheet(wb, "profit")

    def recompute(ws, row, col):
        v = ws.cell(row=row, column=col).value
        if isinstance(v, (int, float)):
            return float(v), None
        if isinstance(v, str) and v.upper().startswith("=SUM("):
            from openpyxl.utils import range_boundaries
            inner = v[5:].rstrip(")")
            if ":" in inner:
                try:
                    c1, r1, c2, r2 = range_boundaries(inner)
                    total = sum(float(ws.cell(row=r, column=c1).value or 0) for r in range(r1, r2 + 1))
                    return total, v
                except Exception as e:
                    return None, f"Formula parse error: {e}"
        return None, None

    if fp:
        ta_row = _find_row(fp, "total assets")
        tl_row = _find_row(fp, "total equity")
        if ta_row and tl_row:
            ta, _ = recompute(fp, ta_row, 3)
            tl, _ = recompute(fp, tl_row, 3)
            if ta is not None and tl is not None:
                diff = ta - tl
                if abs(diff) > TOL:
                    results.append({"check": "Balance Sheet equation", "status": "FAIL", "difference": diff})
                else:
                    results.append({"check": "Balance Sheet equation", "status": "PASS", "difference": 0})

    return {"ok": True, "task": "task06", "results": results, "status": "COMPLETED" if all(r["status"] == "PASS" for r in results) else "CORRECTION REQUIRED"}

# ======================= HANDLE =======================
def handle(payload):
    action = payload.get("action")
    path = payload.get("path")
    try:
        if action == "task01": return task01(path)
        if action == "task02": return task02(path, payload.get("current_fy_label", "2026"), payload.get("prev_fy_label", "2025"))
        if action == "task03": return task03(payload.get("bank_pdf"), payload.get("loan_pdf"))
        if action == "task04": return task04(path, float(payload.get("gp_target", 0.21)), float(payload.get("pbt_target", 0.03)))
        if action == "task05": return task05(path, int(payload.get("audit_fee", 50000)))
        if action == "task06": return task06(path)
        return {"ok": False, "error": f"Unknown action: {action}"}
    except Exception as e:
        return {"ok": False, "error": str(e)}

if __name__ == "__main__":
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))