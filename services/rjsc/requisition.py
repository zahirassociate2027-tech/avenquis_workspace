"""কাজ ১: Requisition (PBC) চিঠি (Word) ও ট্র্যাকার (Excel) বানানো।"""
from datetime import date

import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

from ..common.config import firm, fmt_date
from ..common.docx_tools import Doc
from .checklists import items_for

SCEN_NAME = {1: "a regular annual return (AGM to be held within time)",
             2: "a pending return (AGM held, filing with RJSC outstanding)",
             3: "an AGM default requiring permission of the High Court Division"}


def build(case, scenario, out_dir):
    co = case.get("company", {})
    meta = case.get("meta", {})
    name = co.get("name") or "[Insert Company Name]"
    fy = meta.get("fy") or "[Insert FY]"
    firm_name = firm()["fames_and_r"]["firm_name"] + " " + firm()["fames_and_r"]["subtitle"]
    sections = items_for(scenario)

    d = Doc()
    d.para(f"Date: {fmt_date(date.today())}", align="left", after=2)
    d.para(f"Ref: {meta.get('client_code', '[Insert Ref]')}/RJSC/{fy}/REQ-01", align="left", after=10)
    d.para("To", align="left", after=2)
    d.para("The Managing Director / Company Secretary", align="left", after=2, bold=True)
    d.para(name, align="left", after=2, bold=True)
    d.para(co.get("registered_office") or "[Insert Address]", align="left", after=10)
    d.para(f"Subject: Requisition of documents and information for RJSC Annual Return, AGM and filings "
           f"of {name} for the financial year {fy}", bold=True, align="left", after=8)
    d.para("Dear Sir/Madam,", align="left")
    d.para("We are assisting the Company with its Annual General Meeting and annual filings with the Registrar of "
           "Joint Stock Companies and Firms (RJSC) under the Companies Act, 1994. To prepare the documents and "
           "returns accurately, please provide the documents and information listed below. "
           f"Based on the information available to us, the position is {SCEN_NAME.get(scenario, '')}.")
    d.para("Please send clear scanned copies (PDF) of signed documents. Where a document does not exist, please "
           "mark it \"Not applicable\" or \"Not available\" with a short explanation.")
    n = 0
    for title, rows in sections:
        d.heading(title)
        data = []
        for desc, why in rows:
            n += 1
            data.append((n, desc, why))
        d.table(["Sl", "Document / Information", "Purpose / Basis"], data, widths=[0.4, 3.9, 1.8])
    d.para("Please provide the above by [Insert Date]. Any delay may affect the statutory time limits for the AGM "
           "and for filing of Form XII, Schedule X, Form XXIII and Form 23B, and may attract late fees and penalties.")
    d.para("Please note that, in line with our engagement terms, work on RJSC filings proceeds only after the "
           "agreed advance has been received, and filing on the RJSC portal is made after full settlement of "
           "professional fees and government charges.")
    d.para("Thank you for your cooperation.", after=14)
    d.para("Yours faithfully,", align="left", after=2)
    d.para(f"For {firm_name}", align="left", bold=True, after=20)
    d.para("[Insert Name and Designation]", align="left")
    path = out_dir / f"RJSC_Requisition_{fy}.docx"
    left = d.save(path)

    # Excel ট্র্যাকার
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "PBC Tracker"
    fn = firm()["firm_defaults"]["font_name"]
    head = ["Sl", "Section", "Document / Information", "Purpose / Basis", "Status", "Date received", "File reference", "Remarks"]
    ws.append(head)
    k = 0
    for title, rows in sections:
        for desc, why in rows:
            k += 1
            ws.append([k, title, desc, why, "Pending", None, None, None])
    for c in ws[1]:
        c.font = Font(name=fn, size=11, bold=True)
        c.fill = PatternFill("solid", fgColor="D9D9D9")
    for row in ws.iter_rows(min_row=2):
        for c in row:
            c.font = Font(name=fn, size=11)
            c.alignment = Alignment(wrap_text=True, vertical="top")
    for col, w in zip("ABCDEFGH", [5, 28, 60, 38, 12, 14, 20, 26]):
        ws.column_dimensions[col].width = w
    dv = DataValidation(type="list", formula1='"Pending,Partial,Received,N/A"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add(f"E2:E{k + 1}")
    ws.freeze_panes = "A2"
    xpath = out_dir / f"RJSC_PBC_Tracker_{fy}.xlsx"
    wb.save(xpath)
    return [path, xpath], left
