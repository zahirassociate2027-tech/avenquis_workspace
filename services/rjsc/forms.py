"""AGM-এর সহায়ক দলিল ও RJSC ফর্মের তথ্যপত্র (Form XII, Schedule X, Form XXIII, Form 23B)।
এগুলো RJSC portal-এ এন্ট্রির জন্য তথ্য-পত্র/খসড়া; সরকারি ফর্মের হুবহু ছক নয়।
case.json-এর directors/shareholders-এ ঐচ্ছিক ঘর: address, nationality, occupation, other_directorships,
appointment_date, distinctive_nos। না থাকলে [Insert ...] থাকে।"""
from ..common.config import firm, fmt_date, unverified_rules_used
from ..common.docx_tools import Doc
from .deadlines import pdate
from .prepare import FOOTER, Ctx, _footer, _ph, _unverified

NOTE = ("এটি RJSC e-Services portal-এ এন্ট্রির জন্য তথ্য-পত্র। portal-এর নির্ধারিত ফর্মের সাথে মিলিয়ে বসান; "
        "সরকারি ফর্মের ছক হুবহু নয়।")


def _num(v):
    try:
        return int(str(v).replace(",", "").strip())
    except (ValueError, AttributeError):
        return None


def attendance(c, out):
    d = Doc()
    d.title("ATTENDANCE REGISTER — ANNUAL GENERAL MEETING")
    d.para(f"{c.name}\nAGM held on {c.agm_txt} at {_ph(c.i.get('agm_time'), 'AGM Time')}, {_ph(c.i.get('agm_venue'), 'AGM Venue')}",
           align="left")
    rows = []
    for k, m in enumerate(c.co.get("shareholders") or [{}], 1):
        rows.append((k, m.get("name") or "[Insert Name]", m.get("shares") or "[Insert]", "", ""))
    d.table(["Sl", "Name of member / proxy", "No. of shares", "Signature", "Remarks"], rows, widths=[0.4, 2.4, 1.0, 1.5, 0.9])
    d.para("Directors present:", bold=True, align="left")
    d.table(["Name", "Designation", "Signature"],
            [(x.get("name") or "[Insert]", x.get("designation") or "", "") for x in (c.co.get("directors") or [{}])],
            widths=[2.6, 1.8, 1.8])
    return d.save(out / "06_AGM_Attendance_Register.docx")


def proxy(c, out):
    d = Doc()
    d.title("FORM OF PROXY")
    d.para(f"{c.name}\nAnnual General Meeting to be held on {c.agm_txt}", align="center")
    d.para("I/We, ______________________________ of ______________________________, being a member/members of "
           f"{c.name}, holding ____________ shares, hereby appoint ______________________________ of "
           "______________________________ as my/our proxy to attend, speak and vote for me/us on my/our behalf "
           f"at the Annual General Meeting of the Company to be held on {c.agm_txt} and at any adjournment thereof.")
    d.para("Signed this ______ day of ______________ 20____.", after=18)
    d.para("Signature of member: ______________________        Signature of proxy: ______________________", align="left")
    d.para("Note: This proxy form must be deposited at the registered office of the Company not less than "
           "[Insert hours/days as per AoA] before the time of the meeting.", italic=True)
    return d.save(out / "07_Proxy_Form.docx")


def form_xii(c, out):
    d = Doc()
    d.title("FORM XII — PARTICULARS OF DIRECTORS (Data Sheet, s.115)")
    d.para(f"{c.name} — Reg. No. {_ph(c.co.get('registration_no'), 'Reg. No.')} — as on {c.agm_txt}", align="left")
    rows = []
    for x in (c.co.get("directors") or [{}]):
        rows.append((x.get("name") or "[Insert Name]", x.get("designation") or "[Insert]",
                     x.get("address") or "[Insert Address]", x.get("nationality") or "[Insert]",
                     x.get("occupation") or "[Insert]", x.get("other_directorships") or "[Insert/None]",
                     x.get("appointment_date") or "[Insert Date]"))
    d.table(["Name", "Designation", "Residential address", "Nationality", "Business occupation",
             "Other directorships", "Date of appointment / change"], rows,
            widths=[1.0, 0.8, 1.2, 0.7, 0.8, 0.9, 0.8])
    pd = {(x.get("name") or "").strip().lower() for x in (c.case.get("prior", {}).get("directors") or [])}
    cd = {(x.get("name") or "").strip().lower() for x in (c.co.get("directors") or [])}
    if pd or cd:
        d.heading("Changes since last Form XII")
        d.bullets([f"New: {n.title()}" for n in sorted(cd - pd)] + [f"Ceased: {n.title()}" for n in sorted(pd - cd)]
                  or ["No change in names of directors"])
    d.para("Filing deadline: " + next((fmt_date(f["deadline"]) for f in c.tri["forms"] if f["form"] == "Form XII"), "[Insert]")
           + " (s.115). NID and e-TIN copies are required for new or changed directors.", align="left")
    d.para(NOTE, italic=True, align="left")
    _unverified(d)
    return d.save(out / "08_Form_XII_Data_Sheet.docx")


def schedule_x(c, out):
    d = Doc()
    d.title("SCHEDULE X — ANNUAL SUMMARY OF SHARE CAPITAL, MEMBERS AND DIRECTORS (Data Sheet, s.36)")
    d.para(f"{c.name} — Reg. No. {_ph(c.co.get('registration_no'), 'Reg. No.')}\nSummary made up to the date of the AGM: {c.agm_txt}", align="left")
    d.heading("A. Company and capital")
    d.table(["Particulars", "Details"],
            [("Registered office", _ph(c.co.get("registered_office"), "Address")),
             ("Authorized capital", _ph(c.co.get("authorized_capital"), "Authorized Capital")),
             ("Issued / paid-up capital", _ph(c.co.get("paid_up_capital"), "Paid-up Capital")),
             ("Face value per share", _ph(c.co.get("share_face_value"), "Face Value")),
             ("Calls received / unpaid", "[Insert]")], widths=[2.4, 3.8])
    d.heading("B. List of members and shareholding")
    members = c.co.get("shareholders") or [{}]
    d.table(["Sl", "Name", "Address", "No. of shares", "Distinctive nos."],
            [(k, m.get("name") or "[Insert Name]", m.get("address") or "[Insert Address]", m.get("shares") or "[Insert]",
              m.get("distinctive_nos") or "[Insert]") for k, m in enumerate(members, 1)], widths=[0.4, 1.6, 2.0, 1.0, 1.2])
    total = sum(_num(m.get("shares")) or 0 for m in members)
    paid, face = _num(c.co.get("paid_up_capital")), _num(c.co.get("share_face_value"))
    if total:
        line = f"Total shares listed: {total:,}."
        if paid and face:
            exp = paid // face
            line += f" Paid-up capital ÷ face value = {exp:,}. " + ("মিলেছে।" if exp == total else "অমিল — যাচাই করুন।")
        else:
            line += " Paid-up capital বা face value না থাকায় মিলানো যায়নি।"
        d.para(line, bold=True, align="left")
    d.heading("C. Transfers of shares since last return")
    d.para("[Insert date, transferor, transferee, shares (Form 117) — or: None]")
    d.heading("D. Directors on the date of the AGM")
    d.table(["Name", "Designation"], [(x.get("name") or "[Insert]", x.get("designation") or "") for x in (c.co.get("directors") or [{}])],
            widths=[3.4, 2.8])
    d.para("Filing deadline: " + next((fmt_date(f["deadline"]) for f in c.tri["forms"] if f["form"] == "Schedule X"), "[Insert]")
           + " (s.36).", align="left")
    d.para(NOTE, italic=True, align="left")
    _unverified(d)
    return d.save(out / "09_Schedule_X_Data_Sheet.docx")


def form_xxiii(c, out):
    d = Doc()
    d.title("FORM XXIII — FILING OF AUDITED ACCOUNTS (Data Sheet, s.183)")
    d.para(f"{c.name} — Reg. No. {_ph(c.co.get('registration_no'), 'Reg. No.')} — FY {c.fy}", align="left")
    d.para("RJSC portal ICAB-এর DVC database-এর সাথে নিচের মান মিলিয়ে দেখে। কোনো অমিল থাকলে দাখিল আটকে যায়।", italic=True, align="left")
    d.table(["Item", "Value (audited accounts অনুযায়ী)"],
            [("Financial year end", _ph(c.co.get("fy_end"), "FY End")),
             ("Audit firm / auditor", _ph(c.co.get("auditor"), "Auditor")),
             ("Audit report date", _ph(c.co.get("audit_report_date"), "Report Date")),
             ("ICAB DVC", _ph(c.co.get("icab_dvc"), "ICAB DVC")),
             ("Turnover (BDT)", _ph(c.co.get("turnover"), "Turnover")),
             ("Net profit/(loss) (BDT)", _ph(c.co.get("net_profit"), "Net Profit")),
             ("Total assets (BDT)", _ph(c.co.get("total_assets"), "Total Assets")),
             ("AGM date (accounts adopted)", c.agm_txt)], widths=[2.6, 3.6])
    d.heading("Attachments")
    d.bullets(["☐ Audited BS, P&L, SOCE, Cash Flow and Notes, signed (PDF)",
               "☐ Audit report with ICAB DVC (\"Active and Valid\" যাচাই করা)",
               "☐ AGM minutes / adoption of accounts"])
    d.para("Filing deadline: " + next((fmt_date(f["deadline"]) for f in c.tri["forms"] if f["form"].startswith("Form XXIII")), "[Insert]")
           + " (s.183).", align="left")
    d.para(NOTE, italic=True, align="left")
    _unverified(d)
    return d.save(out / "10_Form_XXIII_Data_Sheet.docx")


def form_23b(c, out):
    f = firm()["fames_and_r"]
    d = Doc()
    d.title("FORM 23B — NOTICE BY AUDITOR OF APPOINTMENT (Draft, s.210(2))")
    d.para(f"Date: [Insert Date]", align="left", after=8)
    d.para("The Registrar of Joint Stock Companies and Firms\nDhaka", align="left", after=8)
    d.para(f"Subject: Notice of appointment as statutory auditor of {c.name}", bold=True, align="left")
    d.para("Sir,")
    d.para(f"In compliance with section 210(2) of the Companies Act, 1994, I/we, {_ph(c.co.get('auditor'), 'Auditor / Firm')}, "
           f"Chartered Accountants, hereby give notice that I/we have been appointed/re-appointed as the statutory auditor of "
           f"{c.name} (Reg. No. {_ph(c.co.get('registration_no'), 'Reg. No.')}) by the members at the Annual General Meeting held on "
           f"{_ph(fmt_date(pdate(c.i.get('auditor_appointment_date'))) or c.agm_txt, 'Appointment Date')} "
           f"at a remuneration of [Insert Amount], and that I/we accept the appointment.")
    d.para("Yours faithfully,", align="left", after=18)
    d.para("[Insert Name, Enrolment No. and Signature of Auditor]\n[Insert Firm Registration No.]", align="left")
    d.para("Filing deadline: " + next((fmt_date(f["deadline"]) for f in c.tri["forms"] if f["form"].startswith("Form 23B")), "[Insert]")
           + " (s.210(2)).", align="left")
    d.para(NOTE, italic=True, align="left")
    _unverified(d)
    return d.save(out / "11_Form_23B_Auditor_Notice.docx")


def run(case, tri, out):
    c = Ctx(case, tri)
    fns = [attendance, proxy, form_xii, schedule_x, form_xxiii, form_23b]
    names = []
    left = 0
    for fn in fns:
        left += fn(c, out)
        names.append(fn.__name__)
    return names, left
