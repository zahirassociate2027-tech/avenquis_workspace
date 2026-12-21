import sys, json, os, datetime
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader, PdfWriter

LETTERHEAD = os.path.join(os.getcwd(), "FAMES_R_Clean_Office_Pad(6).pdf")

for _n, _p in [("CenturyGothic", r"C:\Windows\Fonts\GOTHIC.TTF")]:
    if os.path.exists(_p):
        try: pdfmetrics.registerFont(TTFont(_n, _p))
        except Exception: pass
FONT = "CenturyGothic" if "CenturyGothic" in pdfmetrics.getRegisteredFontNames() else "Helvetica"

def today():
    return datetime.date.today().strftime("%d.%m.%Y")

def _styles():
    body = ParagraphStyle("b", fontName=FONT, fontSize=11, leading=15, alignment=TA_JUSTIFY, textColor=colors.black)
    left = ParagraphStyle("l", fontName=FONT, fontSize=11, leading=15, alignment=TA_LEFT, textColor=colors.black)
    return body, left

def _flow_start(flow, date, addressee_lines, subject):
    body, left = _styles()
    flow.append(Paragraph(f"Date: {date}", left)); flow.append(Spacer(1, 2*mm))
    for ln in addressee_lines:
        flow.append(Paragraph(ln, left))
    flow.append(Spacer(1, 3*mm))
    flow.append(Paragraph(f"<b>Subject: {subject}</b>", left))
    flow.append(Spacer(1, 3*mm))

def _signatures(flow, client_name):
    body, left = _styles()
    flow.append(Spacer(1, 6*mm))
    flow.append(Paragraph("Yours faithfully,", left))
    flow.append(Spacer(1, 10*mm))
    flow.append(Paragraph("Md. Zahirul Islam", left))
    flow.append(Paragraph("Manager (Audit &amp; Tax)", left))
    flow.append(Paragraph("FAMES &amp; R, Chartered Accountants", left))
    flow.append(Spacer(1, 8*mm))
    flow.append(Paragraph("<b>Client Authorization Block</b>", left))
    flow.append(Paragraph(f"I/We, authorized person of {client_name}, authorize you to provide all the above information to our auditor.", body))
    flow.append(Spacer(1, 6*mm))
    flow.append(Paragraph("Managing Director", left))
    flow.append(Paragraph(client_name, left))

def _add_table(flow, rows, col_widths):
    tbl = Table(rows, colWidths=col_widths)
    tbl.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.5, colors.black),
        ("FONTNAME", (0,0), (-1,-1), FONT),
        ("FONTSIZE", (0,0), (-1,-1), 11),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
        ("TEXTCOLOR", (0,0), (-1,-1), colors.black),
    ]))
    flow.append(tbl)

def bank_letter(bank):
    flow = []
    body, left = _styles()
    date = today()
    _flow_start(flow, date,
        ["The Manager", bank.get("bank_name", "[TO BE CONFIRMED]"),
         bank.get("branch_address", "[TO BE CONFIRMED]")],
        f"Request for confirmation of closing balance as on {bank.get('as_on', '[DATE]')}")
    flow.append(Paragraph("Dear Sir,", left))
    flow.append(Spacer(1, 2*mm))
    flow.append(Paragraph(
        "In connection with the audit of our financial statements, we kindly request you to confirm the closing balance "
        "of the following account(s) as at the close of business on the date mentioned above, including any liens, "
        "encumbrances or charges. Please direct your reply to our auditor at the email/address of FAMES &amp; R, Chartered Accountants.", body))
    flow.append(Spacer(1, 3*mm))

    accounts = bank.get("accounts", [])
    if accounts and all(all(k in a for k in ("account_no","opening","debit","credit","closing")) for a in accounts):
        rows = [["Account Number", "Opening Balance", "Debit Balance", "Credit Balance", "Closing Balance"]]
        for a in accounts:
            rows.append([str(a["account_no"]), f'{a["opening"]:,.0f}', f'{a["debit"]:,.0f}',
                         f'{a["credit"]:,.0f}', f'{a["closing"]:,.0f}'])
        _add_table(flow, rows, [42*mm, 28*mm, 28*mm, 28*mm, 28*mm])
    elif accounts:
        rows = [["Account Number", "Closing Balance"]]
        for a in accounts:
            rows.append([str(a.get("account_no","[TO BE CONFIRMED]")), f'{a.get("closing",0):,.0f}'])
        _add_table(flow, rows, [80*mm, 60*mm])
    else:
        flow.append(Paragraph("(No accounts specified — [TO BE CONFIRMED])", body))

    _signatures(flow, bank.get("client_name", "[CLIENT LEGAL NAME]"))
    return flow

def party_letter(party, kind):
    """kind: 'payable' or 'receivable'."""
    flow = []
    body, left = _styles()
    date = today()
    _flow_start(flow, date,
        [party.get("name", "[PARTY NAME]"), party.get("address", "[ADDRESS]")],
        f"Request for confirmation of closing balance as on {party.get('as_on', '[DATE]')}")
    flow.append(Paragraph("Dear Sir,", left))
    flow.append(Spacer(1, 2*mm))
    bal = party.get("balance", 0)
    if kind == "payable":
        text = f"In connection with the audit of our financial statements, we kindly request you to confirm the closing balance of BDT {bal:,.0f} as payable to you as at the close of business on {party.get('as_on','[DATE]')} per our records, or provide a detailed breakdown if you disagree."
    else:
        text = f"In connection with the audit of our financial statements, we kindly request you to confirm the closing balance of BDT {bal:,.0f} as receivable from you as at the close of business on {party.get('as_on','[DATE]')} per our records, or provide a detailed breakdown if you disagree."
    flow.append(Paragraph(text, body))
    _signatures(flow, party.get("client_name", "[CLIENT LEGAL NAME]"))
    return flow

def merge_overlays(overlays, out_pdf):
    base = PdfReader(LETTERHEAD)
    writer = PdfWriter()
    for i, ov_path in enumerate(overlays):
        ov = PdfReader(ov_path)
        for j, ov_page in enumerate(ov.pages):
            base_page = base.pages[0]
            writer.add_page(base_page)
            writer.pages[-1].merge_page(ov_page)
    with open(out_pdf, "wb") as f:
        writer.write(f)

def build_pdf(flow_list, out_pdf):
    overlays = []
    for idx, flow in enumerate(flow_list):
        ov_path = out_pdf + f".overlay{idx}.pdf"
        doc = SimpleDocTemplate(ov_path, pagesize=A4,
            leftMargin=15*mm, rightMargin=15*mm,
            topMargin=42*mm, bottomMargin=34*mm)
        doc.build(flow)
        overlays.append(ov_path)
    merge_overlays(overlays, out_pdf)
    for p in overlays:
        try: os.remove(p)
        except Exception: pass

def handle(payload):
    action = payload.get("action", "generate")
    if action != "generate":
        return {"ok": False, "error": f"Unknown action: {action}"}
    out_dir = payload.get("out_dir")
    control = []
    bank_flow_list = []
    party_flow_list = []

    for b in payload.get("banks", []):
        bank_flow_list.append(bank_letter(b))
        acc_total = sum(a.get("closing", 0) for a in b.get("accounts", []))
        control.append({"type": "bank", "name": b.get("bank_name","[TO BE CONFIRMED]"),
                        "account": ", ".join(str(a.get("account_no","-")) for a in b.get("accounts", [])),
                        "balance": acc_total,
                        "missing": b.get("missing", "")})
    for p in payload.get("suppliers", []):
        party_flow_list.append(party_letter(p, "payable"))
        control.append({"type": "supplier", "name": p.get("name","[PARTY NAME]"),
                        "account": p.get("account_no","-"),
                        "balance": p.get("balance",0),
                        "missing": p.get("missing","")})
    for p in payload.get("customers", []):
        party_flow_list.append(party_letter(p, "receivable"))
        control.append({"type": "customer", "name": p.get("name","[PARTY NAME]"),
                        "account": p.get("account_no","-"),
                        "balance": p.get("balance",0),
                        "missing": p.get("missing","")})

    bank_pdf = os.path.join(out_dir, f"{payload.get('client','CLIENT').replace(' ','_')}_Bank_Confirmations.pdf")
    party_pdf = os.path.join(out_dir, f"{payload.get('client','CLIENT').replace(' ','_')}_Party_Confirmations.pdf")
    if bank_flow_list:
        build_pdf(bank_flow_list, bank_pdf)
    if party_flow_list:
        build_pdf(party_flow_list, party_pdf)

    control_path = os.path.join(out_dir, f"{payload.get('client','CLIENT').replace(' ','_')}_Control_Summary.json")
    with open(control_path, "w", encoding="utf-8") as f:
        json.dump(control, f, indent=2, ensure_ascii=False)

    return {
        "ok": True,
        "bank_pdf": bank_pdf if bank_flow_list else None,
        "party_pdf": party_pdf if party_flow_list else None,
        "control_summary": control_path,
        "counts": {"banks": len(bank_flow_list), "suppliers": len(payload.get("suppliers", [])), "customers": len(payload.get("customers", []))},
        "control": control,
    }

if __name__ == "__main__":
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))