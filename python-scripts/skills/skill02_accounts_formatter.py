import sys, json, os, datetime
from openpyxl import load_workbook, Workbook
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
from openpyxl.utils import get_column_letter

FONT = "Century Gothic"
SIZE = 11
NUM = '#,##0;(#,##0);"-"'
NOTE_FMT = '0.00'

thin = Side(border_style="thin", color="000000")
double = Side(border_style="double", color="000000")
box = Border(left=thin, right=thin, top=thin, bottom=thin)
top_bottom = Border(top=thin, bottom=thin)
top_double_bottom = Border(top=thin, bottom=double)

def now_date():
    return datetime.date.today().strftime("%d.%m.%Y")

def _font(bold=False):
    return Font(name=FONT, size=SIZE, bold=bold, color="000000")

def _align(wrap=False, justify=False, center=False, right=False, left=False):
    if justify: return Alignment(wrap_text=wrap, vertical="top", horizontal="justify")
    if center: return Alignment(wrap_text=wrap, vertical="top", horizontal="center")
    if right: return Alignment(wrap_text=wrap, vertical="top", horizontal="right")
    if left: return Alignment(wrap_text=wrap, vertical="top", horizontal="left")
    return Alignment(wrap_text=wrap, vertical="top")

def _set_col_widths(ws, widths):
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

def _apply_brand(ws, company, title, subtitle, landscape=False):
    """Top-right brand FAMES & R, centered title block."""
    ws["A1"] = "FAMES & R"; ws["A1"].font = _font(bold=True)
    ws["A2"] = "Chartered Accountants"; ws["A2"].font = _font()
    ws["A4"] = company; ws["A4"].font = _font(bold=True); ws["A4"].alignment = _align(center=True)
    ws["A5"] = title; ws["A5"].font = _font(bold=True); ws["A5"].alignment = _align(center=True)
    ws["A6"] = subtitle; ws["A6"].font = _font(); ws["A6"].alignment = _align(center=True)
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.scale = 100
    ws.sheet_properties.pageSetUpPr.fitToPage = False
    if landscape:
        ws.page_setup.orientation = ws.ORIENTATION_LANDSCAPE
    ws.page_margins.left = 0.5
    ws.page_margins.right = 0.5
    ws.page_margins.top = 0.8
    ws.page_margins.bottom = 0.8

def _amount_borders(ws, row):
    ws.cell(row=row, column=3).border = box
    ws.cell(row=row, column=4).border = box

def _read_source(path):
    """Read the raw FS workbook, return dict of rows from standard sheets."""
    wb = load_workbook(path, data_only=False)
    data = {}
    for ws in wb.worksheets:
        title = ws.title.lower()
        rows = []
        for r in range(1, ws.max_row + 1):
            row = [ws.cell(row=r, column=c).value for c in range(1, 6)]
            if any(v not in (None, "") for v in row):
                rows.append(row)
        if "financial" in title or "balance" in title:
            data["fp"] = rows
        elif "income" in title or "profit" in title:
            data["is"] = rows
        elif "notes" in title:
            data["notes"] = rows
        elif "cash" in title:
            data["cf"] = rows
        elif "equity" in title:
            data["eq"] = rows
    return data, wb

def _copy_rows(ws, rows, start_row, col_map):
    r = start_row
    for row in rows:
        for src_idx, dst_col in col_map.items():
            val = row[src_idx] if src_idx < len(row) else None
            ws.cell(row=r, column=dst_col, value=val)
        r += 1
    return r

def _write_signoff(ws, with_auditor=True):
    r = ws.max_row + 3
    ws.cell(row=r, column=1, value="Managing Director").font = _font(bold=True)
    ws.cell(row=r, column=4, value="Director").font = _font(bold=True)
    if with_auditor:
        ws.cell(row=r + 2, column=4, value="Signed in terms of our annexed report of even date").font = _font()
        ws.cell(row=r + 4, column=4, value="Sign for & on behalf of").font = _font()
        ws.cell(row=r + 5, column=4, value="FAMES & R").font = _font(bold=True)
        ws.cell(row=r + 6, column=4, value="Chartered Accountants").font = _font()
        ws.cell(row=r + 8, column=4, value="Shafi Uddin Ahmed, FCA").font = _font()
        ws.cell(row=r + 9, column=4, value="Partner").font = _font()
        ws.cell(row=r + 10, column=4, value="Enrolment No. 0839").font = _font()
    ws.cell(row=r + 12, column=1, value=f"Date : {now_date()}").font = _font()
    ws.cell(row=r + 13, column=1, value="Place: Dhaka").font = _font()

def format_workbook(input_path, output_path, company="TEST CLIENT LTD", fy_end="30 June 2026"):
    src, wb = _read_source(input_path)
    wb2 = Workbook()
    # Remove default sheet later
    default = wb2.active
    default.title = "_tmp"

    # ===== 1. Audit Report =====
    ws = wb2.create_sheet("Audit Report")
    _apply_brand(ws, company, "INDEPENDENT AUDITOR'S REPORT", f"For the year ended {fy_end}")
    ws["A8"] = f"To the Shareholders of {company}."
    ws["A10"] = "Report on the Audit of the Financial Statements"
    ws["A11"] = "We have audited the accompanying financial statements of the Company, which comprise the Statement of Financial Position as at " + fy_end + " and the related Statement of Profit or Loss and Other Comprehensive Income, Statement of Changes in Equity and Statement of Cash Flows for the year then ended, and a summary of significant accounting policies and other explanatory information."
    for row in range(11, 20):
        ws.cell(row=row, column=1).alignment = _align(wrap=True, justify=True)
    _write_signoff(ws, with_auditor=True)
    _set_col_widths(ws, [18, 12, 18, 18])

    # ===== 2. Financial Position =====
    ws = wb2.create_sheet("Financial Position")
    _apply_brand(ws, company, "Statement of Financial Position", f"As at {fy_end}")
    ws["A8"] = "Particulars"; ws["B8"] = "Notes"; ws["C8"] = "Amount in Taka"; ws["D8"] = "Amount in Taka"
    ws["C9"] = fy_end; ws["D9"] = "Comparative"
    r = 10
    if "fp" in src:
        r = _copy_rows(ws, src["fp"], 10, {0: 1, 1: 2, 2: 3, 3: 4})
    # borders on amounts only
    for row in range(10, r):
        for col in (3, 4):
            c = ws.cell(row=row, column=col)
            if isinstance(c.value, (int, float)) or (isinstance(c.value, str) and c.value.startswith("=")):
                c.number_format = NUM
                c.border = box
    _write_signoff(ws, with_auditor=True)
    _set_col_widths(ws, [30, 10, 18, 18])

    # ===== 3. Income Statement =====
    ws = wb2.create_sheet("Income Statement")
    _apply_brand(ws, company, "Statement of Profit or Loss and Other Comprehensive Income", f"For the year ended {fy_end}")
    ws["A8"] = "Particulars"; ws["B8"] = "Notes"; ws["C8"] = fy_end; ws["D8"] = "Comparative"
    if "is" in src:
        _copy_rows(ws, src["is"], 9, {0: 1, 1: 2, 2: 3, 3: 4})
    _write_signoff(ws, with_auditor=True)
    _set_col_widths(ws, [30, 10, 18, 18])

    # ===== 4. Changes in Equity =====
    ws = wb2.create_sheet("Changes in Equity")
    _apply_brand(ws, company, "Statement of Changes in Equity", f"For the year ended {fy_end}")
    ws["A8"] = "Particulars"; ws["B8"] = "Share Capital"; ws["C8"] = "Share Money Deposit"; ws["D8"] = "Retained Earnings"; ws["E8"] = "Total"
    for c in "ABCDE":
        ws[f"{c}8"].font = _font(bold=True); ws[f"{c}8"].border = box; ws[f"{c}8"].alignment = _align(center=True, wrap=True)
    _write_signoff(ws, with_auditor=False)
    _set_col_widths(ws, [30, 18, 18, 18, 18])

    # ===== 5. Cash Flow =====
    ws = wb2.create_sheet("Cash Flow")
    _apply_brand(ws, company, "Statement of Cash Flows", f"For the year ended {fy_end}")
    ws["A8"] = "Particulars"; ws["B8"] = fy_end; ws["C8"] = "Comparative"
    if "cf" in src:
        _copy_rows(ws, src["cf"], 9, {0: 1, 1: 2, 2: 3})
    _write_signoff(ws, with_auditor=False)
    _set_col_widths(ws, [30, 18, 18])

    # ===== 6. Policy Notes =====
    ws = wb2.create_sheet("Policy Notes")
    _apply_brand(ws, company, "Notes to the Financial Statements — Significant Accounting Policies", f"For the year ended {fy_end}")
    ws["A8"] = "1.00"; ws["B8"] = "Reporting Entity"; ws["B8"].font = _font(bold=True)
    ws["B9"] = "The Company is a private limited company incorporated in Bangladesh."; ws["B9"].alignment = _align(wrap=True, justify=True)
    _set_col_widths(ws, [6, 80])

    # ===== 7. Accounts Notes =====
    ws = wb2.create_sheet("Accounts Notes")
    _apply_brand(ws, company, "Notes to the Financial Statements", f"For the year ended {fy_end}")
    ws["A8"] = "Notes"; ws["B8"] = "Particulars"; ws["C8"] = fy_end; ws["D8"] = "Comparative"
    if "notes" in src:
        _copy_rows(ws, src["notes"], 9, {0: 1, 1: 2, 2: 3, 3: 4})
    # Shareholding table
    r = ws.max_row + 2
    ws.cell(row=r, column=1, value="Shareholding Table").font = _font(bold=True)
    headers = ["Name of the Shareholder", "Position", "No. of Shares", fy_end, "Comparative"]
    for i, h in enumerate(headers, start=1):
        ws.cell(row=r + 1, column=i, value=h).font = _font(bold=True)
        ws.cell(row=r + 1, column=i).border = box
    _set_col_widths(ws, [30, 30, 18, 18, 18])

    # ===== 8. Asset Schedule (Landscape) =====
    ws = wb2.create_sheet("Asset Schedule")
    _apply_brand(ws, company, "Schedule of Property, Plant & Equipment", f"As at {fy_end}", landscape=True)
    ws["A8"] = "Particulars"
    ws["B8"] = "Cost"; ws["F8"] = "Rate of Dep."; ws["G8"] = "Depreciation"; ws["K8"] = "Written Down Value"
    for col in ["B", "F", "G", "K"]:
        ws[f"{col}8"].font = _font(bold=True); ws[f"{col}8"].alignment = _align(center=True)
    ws["B9"] = "Balance as on Opening"; ws["C9"] = "Addition"; ws["D9"] = "Adjustment"; ws["E9"] = "Balance as on Closing"
    ws["G9"] = "Balance as on Opening"; ws["H9"] = "Charged"; ws["I9"] = "Adjustment"; ws["J9"] = "Balance as on Closing"

    wb2.remove(default)
    wb2.save(output_path)
    return {"ok": True, "output": output_path, "sheets": [ws.title for ws in wb2.worksheets]}

def handle(payload):
    action = payload.get("action", "format")
    if action == "format":
        try:
            return format_workbook(
                payload.get("input"),
                payload.get("output"),
                payload.get("company", "TEST CLIENT LTD"),
                payload.get("fy_end", "30 June 2026"),
            )
        except Exception as e:
            return {"ok": False, "error": str(e)}
    return {"ok": False, "error": f"Unknown action: {action}"}

if __name__ == "__main__":
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))