import sys, json, os
from openpyxl import load_workbook
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib import colors
from reportlab.pdfgen import canvas as rl_canvas

FONT_SIZE = 11
MIN_FONT_SIZE = 11
PAGE_MARGIN_MM = 15

class NumberedCanvas(rl_canvas.Canvas):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []
    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()
    def save(self):
        total = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_page_number(total)
            super().showPage()
        super().save()
    def _draw_page_number(self, total):
        self.setFont("Helvetica", MIN_FONT_SIZE)
        self.drawRightString(A4[0] - PAGE_MARGIN_MM*mm, 10*mm, f"Page {self._pageNumber} of {total}")

def cell_to_text(value):
    if value is None: return ""
    if isinstance(value, (int, float)): return str(value)
    return str(value).strip()

def convert(input_xlsx, output_pdf):
    wb = load_workbook(input_xlsx, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        raise ValueError("Excel sheet is empty")

    body_style = ParagraphStyle("body", fontName="Helvetica", fontSize=FONT_SIZE,
                                 leading=FONT_SIZE*1.4, alignment=TA_JUSTIFY)
    header_style = ParagraphStyle("header", fontName="Helvetica-Bold", fontSize=FONT_SIZE,
                                   leading=FONT_SIZE*1.4, alignment=TA_LEFT)

    ncols = max(len(r) for r in rows)
    data = []
    for ri, row in enumerate(rows):
        padded = list(row) + [None]*(ncols - len(row))
        style = header_style if ri == 0 else body_style
        data.append([Paragraph(cell_to_text(v), style) for v in padded])

    col_width = (A4[0] - 2*PAGE_MARGIN_MM*mm) / ncols
    table = Table(data, colWidths=[col_width]*ncols, repeatRows=1)
    table.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.5, colors.grey),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
        ("BACKGROUND", (0,0), (-1,0), colors.lightgrey),
    ]))

    doc = SimpleDocTemplate(output_pdf, pagesize=A4,
        leftMargin=PAGE_MARGIN_MM*mm, rightMargin=PAGE_MARGIN_MM*mm,
        topMargin=PAGE_MARGIN_MM*mm, bottomMargin=20*mm)
    doc.build([table], canvasmaker=NumberedCanvas)

    return {"ok": True, "output": output_pdf,
            "pagesize": "A4", "font_size": FONT_SIZE,
            "alignment": "justify", "page_numbers": True,
            "rows": len(rows), "cols": ncols}

if __name__ == "__main__":
    if len(sys.argv) == 3:
        result = convert(sys.argv[1], sys.argv[2])
        print(json.dumps(result))
    else:
        payload = json.loads(sys.stdin.read())
        result = convert(payload["input"], payload["output"])
        print(json.dumps(result))