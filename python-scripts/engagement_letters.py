import sys, json, os, datetime
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak
)
from pypdf import PdfReader, PdfWriter
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

LETTERHEAD_PATH = os.path.join(os.getcwd(), "FAMES_R_Clean_Office_Pad(6).pdf")
OUT_ROOT = os.path.join(os.getcwd(), "Clients")
REG_PATH = os.path.join(os.getcwd(), "FAMES_R_Letter_Reference_Register.xlsx")

from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# Register Century Gothic from Windows Fonts (fallback to Helvetica if missing)
_FONT_CANDIDATES = [
    ("CenturyGothic", r"C:\Windows\Fonts\GOTHIC.TTF"),
    ("CenturyGothic-Bold", r"C:\Windows\Fonts\GOTHICB.TTF"),
]
_REGISTERED = {}
for name, path in _FONT_CANDIDATES:
    if os.path.exists(path):
        try:
            pdfmetrics.registerFont(TTFont(name, path))
            _REGISTERED[name] = True
        except Exception:
            pass

FONT = "CenturyGothic" if "CenturyGothic" in _REGISTERED else "Helvetica"
MIN_SIZE = 11
TOP_MARGIN = 42 * mm   # reserve space for letterhead header
BOTTOM_MARGIN = 34 * mm  # reserve space for letterhead footer

SIGNATORY = [
    "Shafi Uddin Ahmed, FCA",
    "Partner",
    "FAMES & R, Chartered Accountants",
    "Enrolment No. 0839",
]

def now_iso():
    return datetime.datetime.now().isoformat(timespec="seconds")

def safe_slug(text):
    return "".join(ch if ch.isalnum() or ch in "-_ " else "-" for ch in text).strip().replace(" ", "-")

def client_dir(client, fy):
    cdir = os.path.join(OUT_ROOT, f"{safe_slug(client)}_{safe_slug(fy)}")
    os.makedirs(cdir, exist_ok=True)
    return cdir

def state_path(cdir):
    return os.path.join(cdir, "letters-state.json")

def load_state(cdir):
    p = state_path(cdir)
    if os.path.exists(p):
        with open(p, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"sequence": 0, "letters": []}

def save_state(cdir, state):
    with open(state_path(cdir), "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2, ensure_ascii=False)

def body_style():
    return ParagraphStyle("body", fontName=FONT, fontSize=MIN_SIZE, leading=MIN_SIZE * 1.45,
                          alignment=TA_JUSTIFY, textColor=colors.black)

def left_style():
    return ParagraphStyle("left", fontName=FONT, fontSize=MIN_SIZE, leading=MIN_SIZE * 1.4,
                          alignment=TA_LEFT, textColor=colors.black)

def build_body_flow(kind, ctx):
    b = body_style(); l = left_style()
    flow = []
    def P(t, st=b): flow.append(Paragraph(t, st)); 
    def L(t): P(t, l)
    def SP(h=3): flow.append(Spacer(1, h * mm))

    L(f"Ref No.: {ctx['ref']}")
    L(f"Date: {ctx['date']}")
    SP(2)
    L(ctx.get("addressee", "The Managing Director"))
    L(ctx.get("client", ""))
    SP(4)

    if kind == "EOI":
        P("<b>Subject: Expression of Interest for Statutory Audit / Internal Audit &amp; Special Assurance</b>", l)
        SP(2)
        P("We express our interest to be appointed as auditors for the financial year stated above. "
          "FAMES &amp; R, Chartered Accountants, is a firm of Chartered Accountants registered with the Institute of Chartered Accountants of Bangladesh (ICAB) and engaged in statutory audit, internal audit, tax, VAT and consultancy services.")
        SP(2)
        P("<b>Understanding of the Assignment:</b>")
        P("• Evaluation of internal control systems.")
        P("• Review of financial and operational activities.")
        P("• Compliance with applicable laws and policies.")
        P("• Risk identification and mitigation.")
        P("• Process improvement and efficiency enhancement.")
        P("• Statutory verification of financial statements, where applicable.")
        SP(2)
        P("<b>Our Approach:</b> Our audit methodology is risk-based, aligned with ISA / IIA standards, "
          "IAS / IFRS, the Companies Act, 1994, and ICAB Bye Laws / DVS as applicable.")
        SP(2)
        P("<b>Professional Fees:</b> A clear fee breakdown (monthly / annual / lump-sum in BDT) will be provided separately; "
          "tax and VAT treatment will be stated explicitly.")
        SP(2)
        P("<b>Commencement of Work:</b> Work will commence on a mutually agreed date upon formal appointment / instruction.")
        SP(2)
        P("<b>Our Team:</b> The engagement will be executed by qualified Chartered Accountants and experienced audit professionals.")
        SP(3)
        P("We look forward to your positive response.")
        SP(6)
        for line in SIGNATORY: L(line)

    elif kind == "Consent210":
        P("<b>Subject: Consent under Section 210(1) and 210(3) of the Companies Act, 1994</b>", l)
        SP(2)
        P("We hereby give our consent to act as auditors of the company pursuant to Section 210(1) and 210(3) "
          "of the Companies Act, 1994, subject to appointment by the shareholders and compliance with ICAB Bye Laws.")
        SP(6)
        for line in SIGNATORY: L(line)

    elif kind == "Acceptance":
        P("<b>Subject: Acceptance of Appointment as Auditors</b>", l)
        SP(2)
        P("We acknowledge receipt of the appointment and hereby accept the appointment as auditors of the company "
          "for the financial year mentioned above. Our acceptance is subject to our terms of engagement.")
        SP(6)
        for line in SIGNATORY: L(line)

    elif kind == "ISA210":
        P("<b>Subject: Audit Engagement Letter pursuant to ISA 210</b>", l)
        SP(2)
        P("You have requested that we audit the financial statements of the company for the financial year stated above. "
          "We are pleased to confirm our acceptance and our understanding of this audit engagement by means of this letter.")
        P("Our audit will be conducted in accordance with International Standards on Auditing (ISA), "
          "the Companies Act, 1994, and ICAB Bye Laws / DVS as applicable.")
        SP(4)
        L("<b>Acknowledgement and Acceptance on Behalf of Client</b>")
        L("Name of Managing Director / Director: ____________________")
        L("Signature: ____________________    Date: ____________________")
        SP(6)
        for line in SIGNATORY: L(line)

    elif kind == "TeamAuth":
        P("<b>Subject: Authorization of Audit Team Representatives</b>", l)
        SP(2)
        P("The following audit team members are authorized to represent FAMES &amp; R, Chartered Accountants, "
          "in connection with the audit engagement:")
        SP(3)
        rows = [
            ["SL", "Name of the Auditors", "Designation", "Specimen Signature"],
            ["1", ctx.get("team_member_1", ""), "Partner / Engagement Partner", ""],
            ["2", ctx.get("team_member_2", ""), "Audit Manager", ""],
            ["3", ctx.get("team_member_3", ""), "Senior Auditor", ""],
            ["4", ctx.get("team_member_4", ""), "Assistant Auditor", ""],
        ]
        tbl = Table(rows, colWidths=[15*mm, 60*mm, 50*mm, 45*mm])
        tbl.setStyle(TableStyle([
            ("GRID", (0,0), (-1,-1), 0.5, colors.black),
            ("FONTNAME", (0,0), (-1,-1), FONT),
            ("FONTSIZE", (0,0), (-1,-1), MIN_SIZE),
            ("TEXTCOLOR", (0,0), (-1,-1), colors.black),
            ("VALIGN", (0,0), (-1,-1), "TOP"),
        ]))
        flow.append(tbl)
        SP(6)
        for line in SIGNATORY: L(line)
    return flow

def build_overlay_pdf(flow, path):
    doc = SimpleDocTemplate(path, pagesize=A4,
        leftMargin=20*mm, rightMargin=20*mm,
        topMargin=TOP_MARGIN, bottomMargin=BOTTOM_MARGIN)
    doc.build(flow)

def merge_with_letterhead(overlay_pdf, out_pdf):
    base = PdfReader(LETTERHEAD_PATH)
    ov = PdfReader(overlay_pdf)
    writer = PdfWriter()
    for i, page in enumerate(ov.pages):
        base_page = base.pages[0] if i == 0 else base.pages[min(i, len(base.pages)-1)]
        writer.add_page(base_page)
        writer.pages[-1].merge_page(page)
    with open(out_pdf, "wb") as f:
        writer.write(f)

def ensure_register():
    if os.path.exists(REG_PATH):
        return
    wb = Workbook()
    ws = wb.active
    ws.title = "Letter Reference Register"
    headers = ["SL", "Reference No.", "Issue Date", "Client Name", "Financial Year",
               "Letter Type", "Addressee", "Signatory Authority", "File Name", "Dispatch / Print Status"]
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(name="Century Gothic", size=MIN_SIZE, color="000000")
    wb.save(REG_PATH)

def append_register(entry):
    ensure_register()
    wb = load_workbook(REG_PATH)
    ws = wb.active
    ws.append(entry)
    for cell in ws[ws.max_row]:
        cell.font = Font(name="Century Gothic", size=MIN_SIZE, color="000000")
    wb.save(REG_PATH)

def generate(kind, client, fy, fields=None):
    fields = fields or {}
    cdir = client_dir(client, fy)
    state = load_state(cdir)
    state["sequence"] += 1
    seq = state["sequence"]
    KINDS = {"EOI":"01","Consent210":"02","Acceptance":"03","ISA210":"04","TeamAuth":"05"}
    if kind not in KINDS:
        return {"ok": False, "error": f"Unknown letter kind: {kind}"}
    ref = f"FR/ENG/{fy}/{seq:03d}/{KINDS[kind]}"
    ctx = {
        "ref": ref,
        "date": fields.get("date", datetime.date.today().isoformat()),
        "addressee": fields.get("addressee", "The Managing Director"),
        "client": client,
        "team_member_1": fields.get("team_member_1", "Shafi Uddin Ahmed, FCA"),
        "team_member_2": fields.get("team_member_2", ""),
        "team_member_3": fields.get("team_member_3", ""),
        "team_member_4": fields.get("team_member_4", ""),
    }
    flow = build_body_flow(kind, ctx)
    overlay = os.path.join(cdir, f"_overlay_{kind}_{seq}.pdf")
    out_pdf = os.path.join(cdir, f"{kind}_{seq:03d}.pdf")
    build_overlay_pdf(flow, overlay)
    merge_with_letterhead(overlay, out_pdf)
    os.remove(overlay)

    letter = {
        "ref": ref, "kind": kind, "status": "Draft",
        "file": out_pdf, "createdAt": now_iso(),
        "approvedBy": "", "approvedAt": "", "issuedAt": "",
    }
    state["letters"].append(letter)
    save_state(cdir, state)

    append_register([seq, ref, ctx["date"], client, fy, kind, ctx["addressee"],
                     "Shafi Uddin Ahmed, FCA", os.path.basename(out_pdf), "Draft"])

    return {"ok": True, "ref": ref, "file": out_pdf, "status": "Draft"}

def update_status(client, fy, ref, action, actor=""):
    cdir = client_dir(client, fy)
    state = load_state(cdir)
    target = next((l for l in state["letters"] if l["ref"] == ref), None)
    if not target:
        return {"ok": False, "error": f"Letter not found: {ref}"}

    transitions = {
        "submit": ("Draft", "Pending Approval"),
        "approve": ("Pending Approval", "Approved"),
        "issue": ("Approved", "Issued"),
    }
    if action not in transitions:
        return {"ok": False, "error": f"Unknown action: {action}"}

    frm, to = transitions[action]
    if target["status"] != frm:
        return {"ok": False, "error": f"Invalid transition from {target['status']} to {to} (use {action})"}

    target["status"] = to
    if action == "approve":
        target["approvedBy"] = actor
        target["approvedAt"] = now_iso()
    if action == "issue":
        target["issuedAt"] = now_iso()
    save_state(cdir, state)
    return {"ok": True, "ref": ref, "status": to}

def list_letters(client, fy):
    cdir = client_dir(client, fy)
    state = load_state(cdir)
    return {"ok": True, "letters": state["letters"]}

def handle(payload):
    action = payload.get("action")
    if action == "generate":
        return generate(payload.get("kind"), payload.get("client"), payload.get("fy"), payload.get("fields"))
    if action in ("submit", "approve", "issue"):
        return update_status(payload.get("client"), payload.get("fy"), payload.get("ref"), action, payload.get("actor", ""))
    if action == "list":
        return list_letters(payload.get("client"), payload.get("fy"))
    return {"ok": False, "error": f"Unknown action: {action}"}

if __name__ == "__main__":
    payload = json.loads(sys.stdin.read())
    print(json.dumps(handle(payload), ensure_ascii=False))