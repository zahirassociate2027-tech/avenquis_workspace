import sys
import json
from pathlib import Path

import pdfplumber
import openpyxl
from docx import Document
from docx.shared import Pt, Mm, RGBColor
from openpyxl.styles import Font

source = Path(sys.argv[1])
out = Path(sys.argv[2])
make_doc = sys.argv[3] == "true"
make_xlsx = sys.argv[4] == "true"

doc = Document() if make_doc else None

if doc is not None:
    style = doc.styles["Normal"]
    style.font.name = "Century Gothic"
    style.font.size = Pt(11)
    style.font.color.rgb = RGBColor(0, 0, 0)

    style.paragraph_format.space_after = Pt(3)
    style.paragraph_format.line_spacing = 1.15

    for section in doc.sections:
        section.page_width = Mm(210)
        section.page_height = Mm(297)
        section.top_margin = Mm(18)
        section.bottom_margin = Mm(18)
        section.left_margin = Mm(18)
        section.right_margin = Mm(18)
wb = openpyxl.Workbook() if make_xlsx else None

try:
    with pdfplumber.open(source) as pdf:
        if not pdf.pages:
            raise ValueError("Empty PDF")

        for i, page in enumerate(pdf.pages):
            text = page.extract_text() or ""
            tables = page.extract_tables() or []

            if not text.strip() and not tables:
                raise ValueError(
                    "Page " + str(i + 1) + " needs OCR. "
                    "Scanned PDF conversion is not enabled."
                )

            if doc is not None:
                if i:
                    doc.add_page_break()
                for line in text.splitlines():
                    doc.add_paragraph(line)

                if not text.strip():
                    for table in tables:
                        for row in table:
                            doc.add_paragraph(
                                " | ".join(str(x or "") for x in row)
                            )

            if wb is not None:
                ws = wb.active if i == 0 else wb.create_sheet()
                ws.title = "Page_" + str(i + 1)

                rows = []
                for table in tables:
                    rows.extend(table)
                    rows.append([])

                if not tables:
                    rows = [[line] for line in text.splitlines()]

                for row in rows:
                    ws.append([str(v or "") for v in row])
                    for cell in ws[ws.max_row]:
                        if cell.value is not None:
                            cell.data_type = "s"
                            cell.font = Font(
                                name="Century Gothic",
                                size=11,
                                color="000000"
                            )

                ws.column_dimensions["A"].width = 45

    files = []

    if doc is not None:
        p = out / "converted.docx"
        doc.save(p)
        Document(p)
        files.append(p.name)

    if wb is not None:
        p = out / "converted.xlsx"
        wb.save(p)
        check = openpyxl.load_workbook(p)
        check.close()
        files.append(p.name)

    print(json.dumps({"ok": True, "files": files}))

except Exception as e:
    print(json.dumps({"ok": False, "error": str(e)}))
    sys.exit(1)
