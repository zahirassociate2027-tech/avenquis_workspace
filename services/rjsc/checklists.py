"""Requisition (PBC) তালিকার বিষয়বস্তু। উৎস: আপনার rjsc_sop.txt ও SKILL.md।
প্রতিটি আইটেম: (বিবরণ, উদ্দেশ্য/আইনি ভিত্তি, কোন scenario-তে লাগবে)"""

ALL = {1, 2, 3}

SECTIONS = [
    ("A. Corporate records", [
        ("Certificate of Incorporation and certified copies of the Memorandum and Articles of Association with all amendments",
         "Verification of AGM and director-rotation provisions (AoA)", ALL),
        ("Evidence of registered office (lease/ownership deed, latest utility bill and, where applicable, owner's NOC)",
         "Matching registered office (Form VI, s.77)", ALL),
        ("Copies of the latest Schedule X and Form XII filed with RJSC",
         "Checking for differences against last year (s.36, s.115)", ALL),
        ("Register of Members and share certificate ledger; Register of Directors; Minute Books",
         "Reconciling shareholding and directorship (s.32)", ALL),
        ("Details and copies of changes during the year: appointment/resignation/retirement of directors; share transfers (Form 117); "
         "allotments (Form XV); increase of capital (Forms IV, VIII); charges (Forms XVIII, XIX, XXVIII)",
         "Updating Schedule X and Form XII", ALL),
        ("Full name, address, nationality, occupation and other directorships of every director and shareholder; "
         "copies of NID and e-TIN for any new or changed person",
         "Form XII (s.115) and Schedule X (s.36)", ALL),
    ]),
    ("B. Financial statements and audit", [
        ("Audited financial statements (Balance Sheet, P&L, Statement of Changes in Equity, Cash Flow, Notes) signed by directors and auditor for the relevant year",
         "Form XXIII (s.183)", ALL),
        ("Audit report carrying the ICAB Document Verification Code (DVC); a separate DVC for each financial year",
         "Portal validation: DVC, turnover, net profit and total assets must match", ALL),
        ("Auditor's appointment/re-appointment letter and consent; copy of Form 23B (if already prepared)",
         "Form 23B (s.210(2))", ALL),
    ]),
    ("C. Annual General Meeting (where the AGM has not yet been held)", [
        ("Proposed dates, time and venue of the Board meeting and the AGM",
         "AGM time limit (s.81(1)) and notice", {1}),
        ("Dividend proposal (if any); names of directors retiring by rotation / seeking re-election as per the AoA",
         "Directors' Report and AGM agenda", {1}),
        ("Inputs for the Directors' Report: state of affairs, number of Board meetings held during the year, significant events",
         "Directors' Report (s.184)", {1}),
    ]),
    ("D. Returns not yet filed (audit and AGM already completed)", [
        ("Signed AGM notice, AGM minutes and attendance record; evidence of the actual AGM date",
         "Basis for delay computation and for Form XII, Form XXIII and Schedule X", {2}),
        ("Board minutes approving the accounts; date of the auditor's signature on the audit report",
         "Pending Filing Audit Checklist", {2}),
        ("Any form, challan or receipt already submitted to RJSC for this period",
         "Avoiding duplicate filing; matching fees", {2}),
        ("A short written explanation for the delay, signed by management",
         "Scrutiny cover letter", {2}),
    ]),
    ("E. Multi-year AGM default (High Court Division application)", [
        ("Separate audited accounts and a separate ICAB DVC for each defaulted financial year (closing balance of one year = opening balance of the next)",
         "Consolidating several years is invalid (s.183)", {3}),
        ("RJSC portal registry extract; date of the last AGM accepted by RJSC; last accepted Schedule X and Form XII",
         "Historical gap audit", {3}),
        ("Existing Board/AGM records for each defaulted year; where none exist, particulars of events in that period (changes of directors, share transfers, deaths/resignations)",
         "Reconstruction of year-wise minutes", {3}),
        ("Written reasons for the default (bona fide) with supporting evidence",
         "Grounds of the petition (s.81(2), s.85(3), s.396)", {3}),
        ("Board resolution engaging counsel; particulars of directors for the affidavit",
         "Company Matter petition", {3}),
        ("Arrangements for the pay order for CSR/charitable donation and for newspaper notices (one Bangla and one English daily)",
         "Court order and publication of notice", {3}),
    ]),
    ("F. Engagement and fees (Zero-Credit Gate)", [
        ("Signed engagement letter",
         "Condition for commencing the engagement", ALL),
        ("Gate 1 advance: 50% of the agreed professional fee and 100% of the estimated government fees and stamp duty",
         "No work starts until Gate 1 is cleared", ALL),
    ]),
]


def items_for(scenario):
    s = scenario if scenario in (1, 2, 3) else 1
    out = []
    for title, items in SECTIONS:
        rows = [(d, why) for d, why, sc in items if s in sc]
        if rows:
            out.append((title, rows))
    return out
