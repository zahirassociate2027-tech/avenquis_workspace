"""কাজ ২(খ): triage সারাংশ ও Scenario অনুযায়ী দলিল তৈরি। তথ্য না থাকলে [Insert ...] হলুদে থাকে।"""
from datetime import date

from ..common.config import firm, fmt_date, unverified_rules_used
from ..common.docx_tools import Doc
from .deadlines import discrepancies, pdate

FOOTER = [
    "Correct scenario identified (1: Regular / 2: Pending / 3: High Court AGM Fail).",
    "Separate, active ICAB DVC verified for every fiscal year before Form XXIII upload.",
    "Zero mismatch between physical registers, audited accounts, and RJSC portal.",
    "3-Tier QC Review completed (Associate -> Manager -> Partner sign-off).",
    "Zero-Credit Hard Gate cleared (100% professional fees + government challans/court fees cleared) "
    "before generating RJSC tokens or releasing certified copies.",
]
SCEN = {0: "ইতিমধ্যে দাখিল (শুধু যাচাই)", 1: "Scenario 1: Regular Return", 2: "Scenario 2: Pending Return",
        3: "Scenario 3: AGM Fail (High Court Division)"}


def _ph(v, label):
    return str(v) if v not in (None, "", []) else f"[Insert {label}]"


def _footer(d):
    d.heading("QC & Zero-Credit Hard Gate Checklist")
    for t in FOOTER:
        d.para("☐  " + t, align="left", after=2)


def _unverified(d):
    u = unverified_rules_used()
    if u:
        d.para("সতর্কতা: নিচের নিয়মের মান এখনো verified নয় (config/rjsc_rules.yaml): " + ", ".join(u)
               + "। দাখিলের আগে Companies Act/RJSC circular থেকে মিলিয়ে নিন।", italic=True, align="left")


class Ctx:
    def __init__(self, case, tri):
        self.case, self.tri = case, tri
        self.co, self.i, self.meta = case.get("company", {}), case.get("inputs", {}), case.get("meta", {})
        self.name = _ph(self.co.get("name"), "Company Name")
        self.fy = _ph(self.meta.get("fy"), "FY")
        self.firm = firm()["fames_and_r"]["firm_name"] + " " + firm()["fames_and_r"]["subtitle"]
        self.agm = pdate(self.i.get("agm_date"))
        self.agm_txt = fmt_date(self.agm) if self.agm else "[Insert AGM Date]"


# ---------- সব Scenario-র জন্য ----------
def summary(c, out):
    d = Doc()
    d.title("Compliance & Discrepancy Summary")
    d.para(f"Company: {c.name}", bold=True, align="left", after=2)
    d.para(f"Financial year: {c.fy}   |   As of: {fmt_date(c.tri['as_of'])}", align="left")
    d.heading("১. নির্ধারিত Scenario")
    d.para(SCEN[c.tri["scenario"]], bold=True, align="left", after=2)
    d.bullets(c.tri["reasons"])
    d.para(f"AGM-এর শেষ তারিখ: {fmt_date(c.tri['agm_due']) or '[Insert]'}  ({c.tri['due_basis']})", align="left")
    if c.tri["agm_days_late"]:
        d.para(f"AGM নির্ধারিত সময়ের চেয়ে {c.tri['agm_days_late']} দিন দেরিতে/দেরি হয়ে গেছে।", align="left")
    if c.tri["admin_extension_note"]:
        d.para(c.tri["admin_extension_note"], align="left")
    d.heading("২. গত বছরের Schedule X/Form XII বনাম বর্তমান তথ্য")
    rows = discrepancies(c.case)
    if rows:
        d.table(["বিষয়", "গত বছর (RJSC)", "বর্তমান", "অবস্থা"],
                [(r["item"], r["prior"], r["current"], r["status"]) for r in rows], widths=[2.2, 1.6, 1.6, 1.4])
    else:
        d.para("তুলনার মতো তথ্য নেই। গত বছরের Schedule X/Form XII ও বর্তমান register/accounts 00_Input-এ দিন।")
    d.heading("৩. প্রয়োজনীয় তথ্যে ফাঁক")
    missing = []
    for lbl, v in [("AGM date", c.agm), ("Company name", c.co.get("name")), ("ICAB DVC", c.co.get("icab_dvc")),
                   ("Auditor", c.co.get("auditor")), ("Directors list", c.co.get("directors")),
                   ("Shareholders list", c.co.get("shareholders"))]:
        if not v:
            missing.append(lbl)
    d.bullets(missing or ["উল্লেখযোগ্য ফাঁক নেই"])
    if c.case.get("_ai_filled"):
        d.heading("৪. AI যে ঘর পূরণ করেছে (সব যাচাই করুন)")
        d.bullets(c.case["_ai_filled"])
    _unverified(d)
    _footer(d)
    return d.save(out / f"01_Compliance_Summary_{c.meta.get('fy', '')}.docx")


def filing_table(c, out):
    d = Doc()
    d.title("RJSC e-Services Filing Data & Deadlines")
    d.para(f"{c.name} — FY {c.fy} — AGM: {c.agm_txt}", align="left")
    rows = []
    for f in c.tri["forms"]:
        rows.append((f["form"], f["section"], f"{f['days']} দিন ({f['base']})", fmt_date(f["deadline"]),
                     f"{f['days_late']} দিন দেরি" if f["days_late"] else "সময়ের মধ্যে/বাকি"))
    if rows:
        d.table(["Form", "ধারা", "সময়সীমা", "শেষ তারিখ", "অবস্থা (আজকের হিসাবে)"], rows, widths=[2.1, 0.7, 1.5, 1.0, 1.3])
    else:
        d.para("AGM-এর তারিখ [Insert AGM Date] পেলে শেষ তারিখ হিসাব হবে।")
    d.bullets([
        "Form XXIII আপলোডের আগে প্রতিটি অর্থবছরের জন্য ICAB DVC \"Active and Valid\" কিনা যাচাই করুন।",
        "Portal-এর চালান (challan) ও fee ভাউচার টাকার অঙ্কে হুবহু মিলতে হবে।",
        "Zero-Credit Gate: পূর্ণ fee ও সরকারি চার্জ ক্লিয়ার না হলে portal token তৈরি বা counter-এ জমা নয়।",
    ])
    _unverified(d)
    _footer(d)
    return d.save(out / "Filing_Data_and_Deadlines.docx")


# ---------- Scenario 1 ----------
def s1_docs(c, out):
    paths = []
    ven = _ph(c.i.get("agm_venue"), "AGM Venue")
    time = _ph(c.i.get("agm_time"), "AGM Time")
    bdate = _ph(c.i.get("board_meeting_date"), "Board Meeting Date")
    dirs = [x.get("name") for x in c.co.get("directors", []) if x.get("name")] or ["[Insert Director Names]"]
    dvc = _ph(c.co.get("icab_dvc"), "ICAB DVC")
    auditor = _ph(c.co.get("auditor"), "Auditor")

    d = Doc()
    d.title("NOTICE OF BOARD MEETING")
    d.para(c.name, bold=True, align="center")
    d.para(f"Notice is hereby given that a meeting of the Board of Directors of {c.name} will be held on {bdate} at "
           f"[Insert Time] at [Insert Venue] to consider the following agenda:")
    d.numbered([f"To consider and approve the draft audited financial statements for the year ended {_ph(c.co.get('fy_end'), 'FY End Date')}.",
                "To note the ICAB DVC of the audit report.",
                "To consider the appointment/re-appointment of statutory auditor and fix remuneration.",
                "To fix the date, time, place and agenda of the Annual General Meeting and approve the AGM notice.",
                "To approve the Directors' Report and authorise signing.",
                "Any other business with the permission of the Chair."])
    d.para("By order of the Board", align="left", after=18)
    d.para("[Insert Name], Company Secretary / Director", align="left")
    d.page_break()
    d.title("MINUTES OF THE MEETING OF THE BOARD OF DIRECTORS")
    d.para(f"Minutes of the meeting of the Board of Directors of {c.name} held on {bdate} at [Insert Time] at [Insert Venue].")
    d.heading("Present")
    d.numbered(dirs)
    d.para("The Chairperson took the chair; the requisite quorum being present, called the meeting to order.", after=6)
    d.numbered([
        f"Audited accounts: The Board considered and approved the audited financial statements for the year ended {_ph(c.co.get('fy_end'), 'FY End Date')}, "
        f"audited by {auditor}, with ICAB DVC {dvc}.",
        f"Auditors: RESOLVED that {auditor} be recommended for appointment/re-appointment as statutory auditor at a remuneration of [Insert Amount].",
        f"AGM: RESOLVED that the Annual General Meeting be held on {c.agm_txt} at {time} at {ven}, and that the notice be issued to all members.",
        "Directors' Report: RESOLVED that the Directors' Report be approved and signed by the authorised directors.",
        "Retirement/re-election of directors in accordance with the Articles of Association: [Insert Names]."])
    d.para("There being no other business, the meeting ended with a vote of thanks to the Chair.", after=18)
    d.para("Chairperson: ____________________      Date: ____________", align="left")
    _footer(d)
    paths.append(d.save(out / "02_Board_Notice_and_Minutes.docx"))

    d = Doc()
    d.title("NOTICE OF ANNUAL GENERAL MEETING")
    d.para(c.name, bold=True, align="center")
    d.para(f"Notice is hereby given that the Annual General Meeting of the members of {c.name} will be held on {c.agm_txt} "
           f"at {time} at {ven}, to transact the following business, after giving notice of not less than "
           f"[Insert notice period as per AoA / Companies Act 1994]:")
    d.heading("Ordinary Business")
    d.numbered(["To receive, consider and adopt the audited financial statements for the year ended "
                f"{_ph(c.co.get('fy_end'), 'FY End Date')} together with the Directors' Report and the Auditors' Report.",
                "To declare dividend, if any, as recommended by the Board: [Insert/None].",
                "To elect/re-elect directors in place of those retiring by rotation: [Insert Names].",
                "To appoint/re-appoint statutory auditor and fix remuneration."])
    d.heading("Special Business")
    d.para("[Insert if any, otherwise: None]")
    d.para("A member entitled to attend and vote may appoint a proxy, whose proxy form must be deposited at the "
           "registered office not less than [Insert hours/days as per AoA] before the meeting.")
    d.para(f"Date: [Insert Notice Date]\nBy order of the Board", align="left", after=18)
    d.para("[Insert Name], Company Secretary / Director", align="left")
    paths.append(d.save(out / "03_AGM_Notice.docx"))

    d = Doc()
    d.title("DIRECTORS' REPORT")
    d.para(f"To the Members of {c.name}", bold=True, align="left")
    d.para(f"The Directors present their report together with the audited financial statements for the year ended {_ph(c.co.get('fy_end'), 'FY End Date')}.")
    d.heading("1. Financial results")
    d.table(["Particulars", "Amount (BDT)"],
            [("Turnover/Revenue", _ph(c.co.get("turnover"), "Turnover")),
             ("Net profit/(loss) after tax", _ph(c.co.get("net_profit"), "Net Profit")),
             ("Total assets", _ph(c.co.get("total_assets"), "Total Assets"))], widths=[3.5, 2.5])
    d.heading("2. State of the Company's affairs")
    d.para("[Insert business review and significant events during the year]")
    d.heading("3. Dividend")
    d.para("[Insert Board's recommendation, or: No dividend has been recommended]")
    d.heading("4. Directors")
    d.para("The directors during the year were: " + "; ".join(dirs) + ". Retirement and re-election: [Insert Names].")
    d.heading("5. Board meetings")
    d.para("[Insert number] Board meetings were held during the year, attendance as per the register.")
    d.heading("6. Auditors")
    d.para(f"{auditor} retire(s) and, being eligible, offer(s) themselves for re-appointment. [Confirm]")
    d.heading("7. Acknowledgement")
    d.para("The Directors thank members, bankers, customers and employees for their support.", after=18)
    d.para("For and on behalf of the Board", align="left", after=18)
    d.para("Chairperson / Director: ____________________", align="left")
    paths.append(d.save(out / "04_Directors_Report.docx"))

    d = Doc()
    d.title("MINUTES OF THE ANNUAL GENERAL MEETING")
    d.para(f"Minutes of the Annual General Meeting of {c.name} held on {c.agm_txt} at {time} at {ven}.")
    d.heading("Present")
    d.para("Members present in person/by proxy as per the attendance register: [Insert]. Directors present: " + "; ".join(dirs) + ".")
    d.para("The Chairperson took the chair. The requisite quorum being present, the meeting was called to order and the notice convening the meeting was taken as read.")
    d.numbered([
        f"RESOLVED that the audited financial statements for the year ended {_ph(c.co.get('fy_end'), 'FY End Date')} with the Directors' Report and Auditors' Report be and are hereby received and adopted.",
        "Dividend: [Insert resolution / No dividend declared].",
        "RESOLVED that [Insert Names], retiring by rotation, be re-elected as directors.",
        f"RESOLVED that {auditor} be appointed/re-appointed as statutory auditor at a remuneration of [Insert Amount]."])
    d.para("The meeting ended with a vote of thanks to the Chair.", after=18)
    d.para("Chairperson: ____________________      Date: ____________", align="left")
    paths.append(d.save(out / "05_AGM_Minutes.docx"))
    return paths


# ---------- Scenario 2 ----------
def s2_docs(c, out):
    paths = []
    d = Doc()
    d.title("Pending Filing Audit Checklist")
    d.para(f"{c.name} — FY {c.fy}", bold=True, align="left")
    d.bullets(["☐ AGM notice ও AGM minutes স্বাক্ষরিত ও তারিখযুক্ত",
               "☐ Audited accounts স্বাক্ষরিত; audit report-এর তারিখ AGM-এর আগে",
               "☐ প্রতিটি অর্থবছরের জন্য আলাদা, active ICAB DVC (portal-এ যাচাই)",
               "☐ Form 23B (auditor) প্রস্তুত/দাখিলযোগ্য",
               "☐ Year N-এর closing balance = Year N+1-এর opening balance",
               "☐ Schedule X ও Form XII বর্তমান register-এর সাথে মিলেছে (Summary দেখুন)",
               "☐ কোনো AGM s.81(1)-এর সীমা (৩১ ডিসেম্বর) ভঙ্গ করেছে কিনা যাচাই"])
    _footer(d)
    paths.append(d.save(out / "02_Pending_Filing_Audit_Checklist.docx"))

    d = Doc()
    d.title("Delay & Penalty Assessment")
    d.para(f"{c.name} — AGM: {c.agm_txt} — হিসাবের তারিখ: {fmt_date(c.tri['as_of'])}", align="left")
    d.table(["Form", "ধারা", "শেষ তারিখ", "দেরি (দিন)", "Schedule II late fee"],
            [(f["form"], f["section"], fmt_date(f["deadline"]), f["days_late"],
              "[Insert graduated late fee from Schedule II]" if f["days_late"] else "প্রযোজ্য নয়") for f in c.tri["forms"]],
            widths=[2.2, 0.7, 1.1, 0.9, 1.9])
    if c.tri["agm_days_late"]:
        d.para(f"সতর্কতা: AGM নির্ধারিত শেষ তারিখ ({fmt_date(c.tri['agm_due'])}) পেরিয়ে {c.tri['agm_days_late']} দিন দেরিতে হয়েছে। "
               "s.81(1) ভঙ্গ হয়েছে কিনা Manager যাচাই করবেন।", bold=True)
    if c.tri["admin_extension_note"]:
        d.para(c.tri["admin_extension_note"])
    d.para("Schedule II-এর graduated fee এই টুলে হিসাব হয় না; আইনের সর্বশেষ তফসিল থেকে বসান।", italic=True)
    _unverified(d)
    _footer(d)
    paths.append(d.save(out / "03_Delay_and_Penalty_Assessment.docx"))

    d = Doc()
    d.para(f"Date: {fmt_date(date.today())}", align="left", after=8)
    d.para("The Assistant Registrar\nRegistrar of Joint Stock Companies and Firms, Dhaka", align="left", after=8)
    d.para(f"Subject: Submission of annual returns of {c.name} for the financial year {c.fy} (scrutiny)", bold=True, align="left")
    d.para("Sir,")
    d.para(f"We submit herewith the annual returns of {c.name}: Form XII, Schedule X, Form XXIII with audited accounts "
           f"(ICAB DVC {_ph(c.co.get('icab_dvc'), 'ICAB DVC')}) and Form 23B, following the Annual General Meeting held on {c.agm_txt}. "
           "The delay, if any, was due to [Insert reason]. We request you to kindly accept the returns and oblige.")
    d.para("Yours faithfully,", align="left", after=16)
    d.para(f"For {c.firm}\n[Insert Name and Designation]", align="left")
    paths.append(d.save(out / "04_Scrutiny_Cover_Letter.docx"))

    d = Doc()
    d.title("Upload & Physical Scrutiny Checklist (oldest year first)")
    d.numbered(["Zero-Credit Gate: ফি ও সরকারি চার্জ পূর্ণ ক্লিয়ার (লিখিত Confirmation of Full Settlement)",
                "ICAB DVC \"Active and Valid\" যাচাই (প্রতিটি বছর)",
                "প্রথমে সবচেয়ে পুরোনো বছরের ফর্ম আপলোড: Form XII → Schedule X → Form XXIII → Form 23B",
                "Portal-এর challan ও ভাউচার অঙ্কে মিলানো; পেমেন্ট",
                "RJSC counter-এ original স্বাক্ষরিত/stamped নথিসহ scrutiny",
                "Certified true copy সংগ্রহ; Permanent Client File-এ আর্কাইভ"])
    paths.append(d.save(out / "05_Upload_and_Scrutiny_Checklist.docx"))
    return paths


# ---------- Scenario 3 ----------
def s3_docs(c, out):
    paths = []
    yrs = c.i.get("defaulted_years") or []
    n = int(c.i.get("agm_years_missed") or len(yrs) or 0)
    yrs = yrs + [f"[Insert FY {k + 1}]" for k in range(len(yrs), n)]
    ex = c.tri["exposure"]

    d = Doc()
    d.title("Default Timeline & Statutory Penalty Matrix")
    d.para(f"{c.name} — হিসাবের তারিখ: {fmt_date(c.tri['as_of'])}", align="left")
    d.table(["বিষয়", "ধারা", "সর্বোচ্চ শাস্তি (per officer)", "Mitigation"],
            [("AGM না করা", "s.81(2)",
              f"BDT {ex['one_off_max_per_officer']:,} + দৈনিক BDT {ex['daily_max_per_officer']:,}" if ex else "[Insert]",
              "High Court petition: s.81(2), s.85(3), s.396"),
             ("Schedule X দাখিল না", "s.36", "Schedule II-এর graduated late fee", "আদালতের নির্দেশে RJSC কর্তৃক গ্রহণ"),
             ("Accounts দাখিল না", "s.183", "দৈনিক জরিমানা (কোম্পানি ও officer)", "Condonation ও DVC যাচাই")],
            widths=[1.5, 0.8, 2.3, 1.9])
    if ex:
        d.para(f"AGM-এর নির্ধারিত তারিখ থেকে {ex['days_since_due']} দিন। s.81(2)-এর সর্বোচ্চ সম্ভাব্য দায় প্রতি officer-এ "
               f"আনুমানিক BDT {ex['indicative_max_per_officer']:,} (সূচক সর্বোচ্চ সীমা; আদালত s.396-এ অব্যাহতি দিতে পারেন)।", bold=True)
    _unverified(d)
    _footer(d)
    paths.append(d.save(out / "02_Default_Timeline_and_Penalty_Matrix.docx"))

    d = Doc()
    d.title("Pre-Petition Sequential Accounting & ICAB DVC Alignment Plan")
    d.para("একাধিক বছর একত্র করে একটি হিসাব করা s.183 অনুযায়ী অবৈধ। প্রতিটি বছরের আলাদা audit ও আলাদা DVC লাগবে। "
           "Year N-এর closing = Year N+1-এর opening।")
    d.table(["অর্থবছর", "Audit report তারিখ", "ICAB DVC", "AGM (আদালতের অনুমতির পর)", "Opening = আগের closing"],
            [(y, "[Insert]", "[Insert DVC]", "[Insert Date]", "☐") for y in yrs] or
            [("[Insert FY]", "[Insert]", "[Insert DVC]", "[Insert Date]", "☐")], widths=[1.1, 1.3, 1.3, 1.6, 1.2])
    paths.append(d.save(out / "03_Sequential_Accounting_and_DVC_Plan.docx"))

    d = Doc()
    d.title("Company Matter Petition — Framework")
    d.para("[এটি কাঠামো মাত্র; চূড়ান্ত খসড়া Supreme Court-এ practice করার অধিকারপ্রাপ্ত আইনজীবী করবেন।]", italic=True)
    d.heading("In the High Court Division (Company Bench)")
    d.para(f"In the matter of: {c.name}, [Insert Registration No.]\nPetitioner: {c.name}")
    d.heading("১. Jurisdiction")
    d.para("Companies Act, 1994, s.3(1); applications under s.81(2) and s.85(3), read with s.396.")
    d.heading("২. Facts")
    d.numbered([f"Incorporation: {_ph(c.i.get('incorporation_date'), 'Incorporation Date')}; last AGM held: {_ph(c.i.get('last_agm_date'), 'Last AGM Date')}.",
                "Default years: " + ", ".join(yrs) + ".",
                "Last accepted Schedule X and Form XII: [Insert].",
                "Reasons for default (bona fide; not intentional or fraudulent): [Insert grounds]."])
    d.heading("৩. Grounds")
    d.para("[Insert grounds: e.g. accounting system transition, illness of key officer, operational disruption — with supporting evidence]")
    d.heading("৪. Prayers")
    d.numbered(["Condone the delay and grant leave to convene and hold the omitted AGMs within [90] days.",
                "Direct the Registrar (RJSC) to accept all backlog returns (Schedule X, Form XII, Form XXIII, Form 23B).",
                "Relieve the officers from statutory daily penal liability under s.396.",
                "Any other relief the Court deems fit."])
    paths.append(d.save(out / "04_HC_Petition_Framework.docx"))

    d = Doc()
    d.title("Post-Admission Notice Publication & Post-Order Filing Package")
    d.heading("A. প্রাথমিক গ্রহণের পর")
    d.bullets(["☐ আদালতের নির্দেশমতো দুটি জাতীয় দৈনিকে (একটি বাংলা, একটি ইংরেজি) বিজ্ঞপ্তি প্রকাশ",
               "☐ পত্রিকার মূল কাটিংসহ Affidavit-in-Compliance দাখিল",
               "☐ চূড়ান্ত শুনানি; CSR/দাতব্য অনুদান pay order (আদালত যে অঙ্ক নির্ধারণ করেন)",
               "☐ অনুদানের প্রমাণ জমা দিয়ে certified Court Order সংগ্রহ"])
    d.heading("B. আদেশের পর বছরভিত্তিক প্যাকেজ (আদালতের দেওয়া সময়ের মধ্যে)")
    d.table(["অর্থবছর", "Board minutes", "AGM notice", "AGM minutes", "Directors' Report", "Schedule X", "Form XII", "Form XXIII (DVC)", "Form 23B"],
            [(y, "☐", "☐", "☐", "☐", "☐", "☐", "☐", "☐") for y in yrs] or [("[Insert FY]",) + ("☐",) * 8])
    d.bullets(["Certified High Court order, পত্রিকার কাটিং ও সব রিটার্ন RJSC portal-এ আপলোড",
               "RJSC counter-এ original নথি ও sealed order নিয়ে scrutiny; certified copy সংগ্রহ"])
    _footer(d)
    paths.append(d.save(out / "05_Publication_and_Post_Order_Package.docx"))
    return paths


def _mine(out):
    """prepare-এর নিজের docx; requisition (RJSC_...) বাদ।"""
    return [p for p in out.glob("*.docx") if not p.name.startswith("RJSC_")
            and not p.name[:2] in ("06", "07", "08", "09", "10", "11")]


def run(case, tri, out):
    from .organize import clear_prepared
    clear_prepared(out)
    c = Ctx(case, tri)
    made, left = [], 0
    left += summary(c, out)
    made.append("01_Compliance_Summary")
    sc = tri["scenario"]
    fn = {1: s1_docs, 2: s2_docs, 3: s3_docs}.get(sc)
    if fn:
        before = set(p.name for p in _mine(out))
        fn(c, out)
        made += sorted(p.stem for p in _mine(out) if p.name not in before)
    filing_table(c, out)
    made.append("Filing_Data_and_Deadlines")
    # বাকি [Insert ...] গণনা (সব docx)
    from docx import Document
    import re
    ph = re.compile(r"\[[^\]\n]{1,140}\]")
    total = 0
    for p in _mine(out):
        dd = Document(str(p))
        txt = [x.text for x in dd.paragraphs] + [cell.text for t in dd.tables for r in t.rows for cell in r.cells]
        total += sum(len(ph.findall(x)) for x in txt if "☐" not in x)
    return made, total
