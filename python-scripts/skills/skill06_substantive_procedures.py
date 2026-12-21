import sys, json, os, datetime
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
from openpyxl.utils import get_column_letter

FONT = "Century Gothic"
SIZE = 11
NUM = '#,##0;(#,##0);"-"'
thin = Side(border_style="thin", color="000000")
box = Border(left=thin, right=thin, top=thin, bottom=thin)

WP_HEADS = [
    ("WP-A1", "Property, Plant & Equipment & Intangibles", "IAS 16 / IAS 38"),
    ("WP-A2", "Inventories & Cost of Sales", "IAS 2"),
    ("WP-A3", "Trade & Other Receivables, Advances & Deposits", "IFRS 9 / IAS 37"),
    ("WP-A4", "Cash & Bank Balances", "IAS 7 / ISA 505"),
    ("WP-A5", "Share Capital, Reserves & Borrowings", "Companies Act 1994 / IFRS 9"),
    ("WP-A6", "Trade & Other Payables, Accruals & Tax Liabilities", "IAS 37 / IAS 12"),
    ("WP-A7", "Revenue & Other Income", "IFRS 15"),
    ("WP-A8", "Administrative, Selling & Finance Expenses", "IAS 1 / IAS 23"),
]

def today():
    return datetime.date.today().strftime("%d.%m.%Y")

def _font(bold=False):
    return Font(name=FONT, size=SIZE, bold=bold, color="000000")

def _align(wrap=False, center=False, left=False):
    if center: return Alignment(wrap_text=wrap, vertical="top", horizontal="center")
    if left: return Alignment(wrap_text=wrap, vertical="top", horizontal="left")
    return Alignment(wrap_text=wrap, vertical="top", horizontal="general")

def _set_widths(ws, widths):
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w

def _print_setup(ws):
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.scale = 100
    ws.sheet_properties.pageSetUpPr.fitToPage = False

def _load_fs_rows(fs_path):
    """Reads the draft FS, pulls the 8 heads (labels + current/prev)."""
    wb = load_workbook(fs_path, data_only=False)
    fp = None; inc = None
    for ws in wb.worksheets:
        low = ws.title.lower()
        if "financial" in low or "balance" in low: fp = ws
        elif "income" in low or "profit" in low: inc = ws
    heads = {}
    if fp:
        for r in range(1, fp.max_row + 1):
            lbl = fp.cell(row=r, column=1).value
            cy = fp.cell(row=r, column=3).value
            py = fp.cell(row=r, column=4).value
            if isinstance(lbl, str):
                key = lbl.strip().lower()
                heads[key] = (cy, py, fp, r)
    if inc:
        for r in range(1, inc.max_row + 1):
            lbl = inc.cell(row=r, column=1).value
            cy = inc.cell(row=r, column=3).value
            py = inc.cell(row=r, column=4).value
            if isinstance(lbl, str):
                key = "is:" + lbl.strip().lower()
                heads[key] = (cy, py, inc, r)
    return wb, heads

def _safe_amount(v):
    if isinstance(v, (int, float)): return float(v)
    return None

def build_workbook(fs_path, out_path, gp_target=0.21, pbt_target=0.03):
    wb_in, heads = _load_fs_rows(fs_path)
    # derive planning materiality from PBT if available
    pbt_cy = None
    for k, (cy, py, ws, r) in heads.items():
        if "profit before tax" in k:
            pbt_cy = _safe_amount(cy); break
    if pbt_cy is None:
        pbt_cy = 0
    planning = pbt_cy * 0.05
    performance = pbt_cy * 0.03
    trivial = pbt_cy * 0.01

    wb = Workbook()
    default = wb.active; default.title = "_tmp"

    # ---------- Index & Materiality ----------
    ws = wb.create_sheet("Index & Materiality")
    ws["A1"] = "SUBSTANTIVE PROCEDURES — SET A"; ws["A1"].font = _font(True)
    ws["A2"] = "Index & Materiality"; ws["A2"].font = _font(True)
    ws["A4"] = "Preparer"; ws["B4"] = "Md. Zahirul Islam, Manager"
    ws["A5"] = "Reviewer"; ws["B5"] = "Shafi Uddin Ahmed, FCA"
    ws["A6"] = "Date"; ws["B6"] = today()
    ws["A8"] = "Materiality (ISA 320)"; ws["A8"].font = _font(True)
    ws["A9"] = "Planning Materiality (PBT × 5%)"; ws["B9"] = planning
    ws["A10"] = "Performance Materiality (PBT × 3%)"; ws["B10"] = performance
    ws["A11"] = "Trivial Threshold (PBT × 1%)"; ws["B11"] = trivial
    ws["A13"] = "Head Mapping"; ws["A13"].font = _font(True)
    ws["A14"] = "WP Ref"; ws["B14"] = "Head"; ws["C14"] = "Draft FS Amount"; ws["D14"] = "Audit Adjustment"; ws["E14"] = "Final Audited Amount"; ws["F14"] = "Conclusion"
    for c in range(1, 7):
        ws.cell(row=14, column=c).font = _font(True); ws.cell(row=14, column=c).border = box

    # map 8 WP refs to matches in heads
    mapping = [
        ("WP-A1", "property, plant"),
        ("WP-A2", "inventories"),
        ("WP-A3", "trade receivables"),
        ("WP-A4", "cash & bank"),
        ("WP-A5", "share capital"),
        ("WP-A6", "trade payables"),
        ("WP-A7", "is:revenue"),
        ("WP-A8", "is:administrative expenses"),
    ]
    row = 15
    for wp, key_frag in mapping:
        amount = None
        for k, (cy, py, ws_src, r_src) in heads.items():
            if key_frag in k:
                amount = _safe_amount(cy)
                break
        ws.cell(row=row, column=1, value=wp)
        ws.cell(row=row, column=2, value=next((h[1] for h in WP_HEADS if h[0] == wp), ""))
        ws.cell(row=row, column=3, value=amount if amount is not None else 0)
        ws.cell(row=row, column=4, value=0)
        ws.cell(row=row, column=5, value=f"=C{row}+D{row}")
        ws.cell(row=row, column=6, value="Pending Verification")
        for c in range(1, 7):
            ws.cell(row=row, column=c).font = _font(); ws.cell(row=row, column=c).border = box
        row += 1
    _set_widths(ws, [10, 45, 20, 20, 20, 25])
    _print_setup(ws)

    # ---------- WP-A1 .. WP-A8 ----------
    for wp, title, std in WP_HEADS:
        ws = wb.create_sheet(f"{wp} {title[:20]}")
        ws["A1"] = f"{wp} — {title}"; ws["A1"].font = _font(True)
        ws["A2"] = f"Standard: {std}"; ws["A2"].font = _font()
        ws["A4"] = "Audit Objective"; ws["B4"] = f"Obtain sufficient appropriate audit evidence regarding {title.lower()} as per ISA."
        ws["A5"] = "Assertions Tested"; ws["B5"] = "Existence, Completeness, Accuracy, Valuation, Cutoff, Rights & Obligations, Presentation"
        ws["A6"] = "Procedures Performed"; ws["B6"] = "Pending Verification — procedures to be executed."
        ws["A7"] = "Sample / Population Tested"; ws["B7"] = "Document Not Provided"
        ws["A8"] = "Findings / Exceptions"; ws["B8"] = "Pending Verification"
        ws["A9"] = "Audit Conclusion"; ws["B9"] = "Pending Verification"
        for r in range(4, 10):
            ws.cell(row=r, column=1).font = _font(True)
            ws.cell(row=r, column=2).font = _font()
            ws.cell(row=r, column=2).alignment = _align(wrap=True)
        _set_widths(ws, [30, 90])
        _print_setup(ws)

    # ---------- Audit Exceptions Log ----------
    ws = wb.create_sheet("Audit Exceptions Log")
    ws["A1"] = "AUDIT EXCEPTIONS LOG"; ws["A1"].font = _font(True)
    ws["A2"] = "Consolidated summary of proposed audit adjustments and open queries"
    headers = ["SL", "WP Ref", "Account Head", "Exception Description", "Proposed Adjustment (Dr/Cr)", "Amount", "Status"]
    ws["A4"] = ""  # spacer
    for i, h in enumerate(headers, start=1):
        ws.cell(row=4, column=i, value=h).font = _font(True)
        ws.cell(row=4, column=i).border = box
    row = 5
    for idx, (wp, title, std) in enumerate(WP_HEADS, start=1):
        ws.cell(row=row, column=1, value=idx)
        ws.cell(row=row, column=2, value=wp)
        ws.cell(row=row, column=3, value=title)
        ws.cell(row=row, column=4, value="Pending Verification — no vouchers/ledger provided.")
        ws.cell(row=row, column=5, value="-")
        ws.cell(row=row, column=6, value=0)
        ws.cell(row=row, column=7, value="OPEN")
        for c in range(1, 8):
            ws.cell(row=row, column=c).font = _font(); ws.cell(row=row, column=c).border = box
        row += 1
    _set_widths(ws, [6, 10, 30, 50, 20, 15, 15])
    _print_setup(ws)

    wb.remove(default)
    wb.save(out_path)
    return {"ok": True, "output": out_path, "sheets": [ws.title for ws in wb.worksheets],
            "materiality": {"planning": planning, "performance": performance, "trivial": trivial}}

def handle(payload):
    action = payload.get("action", "generate")
    if action == "generate":
        return build_workbook(
            payload.get("fs_path"),
            payload.get("out_path"),
            float(payload.get("gp_target", 0.21)),
            float(payload.get("pbt_target", 0.03)),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}

if __name__ == "__main__":
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))