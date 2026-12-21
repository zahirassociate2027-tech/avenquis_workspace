import sys, json, os, datetime
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader, PdfWriter

FONT = "Century Gothic"
SIZE = 11
LETTERHEAD = os.path.join(os.getcwd(), "FAMES_R_Clean_Office_Pad(6).pdf")

for _n, _p in [("CenturyGothic", r"C:\Windows\Fonts\GOTHIC.TTF")]:
    if os.path.exists(_p):
        try: pdfmetrics.registerFont(TTFont(_n, _p))
        except Exception: pass
RL_FONT = "CenturyGothic" if "CenturyGothic" in pdfmetrics.getRegisteredFontNames() else "Helvetica"

thin = Side(border_style="thin", color="000000")
box = Border(left=thin, right=thin, top=thin, bottom=thin)

def now():
    return datetime.date.today().isoformat()

def _font(bold=False):
    return Font(name=FONT, size=SIZE, bold=bold, color="000000")

def _align(justify=False, center=False):
    if justify: return Alignment(wrap_text=True, vertical="top", horizontal="justify")
    if center: return Alignment(wrap_text=True, vertical="top", horizontal="center")
    return Alignment(wrap_text=True, vertical="top", horizontal="left")

def classify(item):
    """Determine status from item flags."""
    if item.get("received"):
        if item.get("complete", True):
            return "Received & Complete"
        return "Partially Received"
    return "Missing"

def build_workbook(client, fy_end, reviewer, legal_items, acct_items, out_xlsx):
    wb = Workbook()

    # Sheet 1: Summary Dashboard
    ws1 = wb.active
    ws1.title = "Summary Dashboard"
    ws1["A1"] = "AUDIT DOCUMENT REVIEW"; ws1["A1"].font = _font(True)
    ws1["A3"] = "Company Legal Name"; ws1["B3"] = client
    ws1["A4"] = "Financial Year Ended"; ws1["B4"] = fy_end
    ws1["A5"] = "Review Date"; ws1["B5"] = now()
    ws1["A6"] = "Reviewed By"; ws1["B6"] = reviewer

    total = len(legal_items) + len(acct_items)
    ws1["A8"] = "Total Required"; ws1["B8"] = total
    ws1["A9"] = "Received & Complete"; ws1["B9"] = f'=COUNTIF(StatusAll,"Received & Complete")'
    ws1["A10"] = "Partially Received"; ws1["B10"] = f'=COUNTIF(StatusAll,"Partially Received")'
    ws1["A11"] = "Missing"; ws1["B11"] = f'=COUNTIF(StatusAll,"Missing")'
    ws1["A12"] = "Completion %"; ws1["B12"] = '=IF(B8=0,0,B9/B8)'; ws1["B12"].number_format = "0.0%"
    for r in range(3, 13):
        ws1.cell(row=r, column=1).font = _font(True)
        ws1.cell(row=r, column=2).font = _font()

    # Sheet 2: Legal & Permanent Docs
    ws2 = wb.create_sheet("Legal & Permanent Docs")
    headers2 = ["SL", "Document Description", "Requisition Ref", "Status", "File / Reference Received", "Deficiency / Remarks"]
    ws2.append(headers2)
    for i, h in enumerate(headers2, start=1):
        ws2.cell(row=1, column=i).font = _font(True); ws2.cell(row=1, column=i).border = box
    r = 2
    for idx, it in enumerate(legal_items, start=1):
        status = classify(it)
        ws2.cell(row=r, column=1, value=idx)
        ws2.cell(row=r, column=2, value=it.get("description", ""))
        ws2.cell(row=r, column=3, value=it.get("requisition_ref", "-"))
        ws2.cell(row=r, column=4, value=status)
        ws2.cell(row=r, column=5, value=it.get("file", ""))
        ws2.cell(row=r, column=6, value=it.get("remarks", ""))
        for c in range(1, 7):
            ws2.cell(row=r, column=c).font = _font()
        r += 1

    # Sheet 3: Accounts & Substantive Docs
    ws3 = wb.create_sheet("Accounts & Substantive Docs")
    headers3 = ["SL", "Account Head", "Note No.", "Draft FS Amount (BDT)", "Required Document", "Status", "Verified Amount / Coverage", "Missing / Gap Details"]
    ws3.append(headers3)
    for i, h in enumerate(headers3, start=1):
        ws3.cell(row=1, column=i).font = _font(True); ws3.cell(row=1, column=i).border = box
    r = 2
    for idx, it in enumerate(acct_items, start=1):
        status = classify(it)
        ws3.cell(row=r, column=1, value=idx)
        ws3.cell(row=r, column=2, value=it.get("account_head", ""))
        ws3.cell(row=r, column=3, value=it.get("note_no", ""))
        ws3.cell(row=r, column=4, value=it.get("amount", ""))
        ws3.cell(row=r, column=5, value=it.get("required_doc", ""))
        ws3.cell(row=r, column=6, value=status)
        ws3.cell(row=r, column=7, value=it.get("verified_amount", "-"))
        ws3.cell(row=r, column=8, value=it.get("gap_details", ""))
        for c in range(1, 9):
            ws3.cell(row=r, column=c).font = _font()
        r += 1

    # Define named ranges for COUNTIF
    try:
        wb.defined_names.add("StatusAll", f"'Legal & Permanent Docs'!$D$2:$D${r-1}")
    except Exception:
        pass

    wb.save(out_xlsx)

def build_requirement_letter(client, fy_end, legal_items, acct_items, out_pdf):
    flow = []
    body = ParagraphStyle("b", fontName=RL_FONT, fontSize=11, leading=15, alignment=TA_JUSTIFY, textColor=colors.black)
    left = ParagraphStyle("l", fontName=RL_FONT, fontSize=11, leading=15, alignment=TA_LEFT, textColor=colors.black)

    def P(t): flow.append(Paragraph(t, body))
    def L(t): flow.append(Paragraph(t, left))
    def SP(h=3): flow.append(Spacer(1, h*mm))

    L(f"Date: {now()}")
    SP(2)
    L("The Managing Director")
    L(client)
    SP(3)
    L(f"<b>Subject: Follow-up Requirement of Outstanding Audit Documents for the year ended {fy_end}</b>")
    SP(3)
    L("Dear Sir,")
    SP(2)
    P("We acknowledge with thanks the documents received to date. In order to complete the audit smoothly, we kindly request the following remaining outstanding/incomplete documents.")
    SP(3)
    L("<b>A. Outstanding Legal & Permanent Documents</b>")
    SP(2)
    legal_rows = [["SL", "Required Documents"]]
    for it in legal_items:
        if classify(it) != "Received & Complete":
            legal_rows.append([str(len(legal_rows)), it.get("description", "")])
    t1 = Table(legal_rows, colWidths=[15*mm, 155*mm])
    t1.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.5, colors.black),
        ("FONTNAME", (0,0), (-1,-1), RL_FONT),
        ("FONTSIZE", (0,0), (-1,-1), 11),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
    ]))
    flow.append(t1)
    SP(3)
    L("<b>B. Outstanding Accounts & Supporting Documents</b>")
    SP(2)
    acct_rows = [["SL", "Particulars", "Note", "Amount (BDT)", "Required Documents"]]
    for it in acct_items:
        if classify(it) != "Received & Complete":
            acct_rows.append([
                str(len(acct_rows)),
                it.get("account_head", ""),
                str(it.get("note_no", "-")),
                str(it.get("amount", "-")),
                it.get("required_doc", "") + (f" — {it.get('gap_details','')}" if it.get("gap_details") else ""),
            ])
    t2 = Table(acct_rows, colWidths=[10*mm, 45*mm, 15*mm, 25*mm, 75*mm])
    t2.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.5, colors.black),
        ("FONTNAME", (0,0), (-1,-1), RL_FONT),
        ("FONTSIZE", (0,0), (-1,-1), 11),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
    ]))
    flow.append(t2)
    SP(3)
    P("Your prompt cooperation in providing the above documents will be highly appreciated.")
    SP(4)
    L("Yours faithfully,")
    SP(10)
    L("Md. Zahirul Islam")
    L("Manager (Audit, Tax &amp; Corporate)")
    L("FAMES &amp; R, Chartered Accountants")

    overlay = out_pdf + ".overlay.pdf"
    doc = SimpleDocTemplate(overlay, pagesize=A4,
        leftMargin=15*mm, rightMargin=15*mm,
        topMargin=42*mm, bottomMargin=34*mm)
    doc.build(flow)

    base = PdfReader(LETTERHEAD)
    ov = PdfReader(overlay)
    writer = PdfWriter()
    writer.add_page(base.pages[0])
    writer.pages[-1].merge_page(ov.pages[0])
    with open(out_pdf, "wb") as f:
        writer.write(f)
    os.remove(overlay)

def handle(payload):
    action = payload.get("action", "review")
    if action == "review":
        client = payload.get("client")
        fy_end = payload.get("fy_end")
        reviewer = payload.get("reviewer", "Md. Zahirul Islam, Manager")
        legal = payload.get("legal_items", [])
        acct = payload.get("acct_items", [])
        out_dir = payload.get("out_dir")
        out_xlsx = os.path.join(out_dir, f"{client.replace(' ', '_')}_Audit_Document_Review.xlsx")
        out_pdf = os.path.join(out_dir, f"{client.replace(' ', '_')}_Client_Requirement_Letter.pdf")
        build_workbook(client, fy_end, reviewer, legal, acct, out_xlsx)
        build_requirement_letter(client, fy_end, legal, acct, out_pdf)
        return {"ok": True, "xlsx": out_xlsx, "pdf": out_pdf}
    return {"ok": False, "error": f"Unknown action: {action}"}

if __name__ == "__main__":
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))