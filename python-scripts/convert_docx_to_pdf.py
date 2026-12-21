import sys, json
from docx import Document
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_JUSTIFY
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

def convert(input_docx, output_pdf):
    doc = Document(input_docx)
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=FONT_SIZE, leading=FONT_SIZE*1.4, alignment=TA_JUSTIFY)
    flow = []
    paras = 0
    for p in doc.paragraphs:
        text = p.text.strip()
        if text:
            flow.append(Paragraph(text.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;"), body))
            flow.append(Spacer(1, 2*mm))
            paras += 1
    tables = 0
    for t in doc.tables:
        data = []
        for row in t.rows:
            data.append([Paragraph(c.text.strip(), body) for c in row.cells])
        if data:
            tbl = Table(data)
            tbl.setStyle(TableStyle([("GRID",(0,0),(-1,-1),0.5,colors.grey),("VALIGN",(0,0),(-1,-1),"TOP")]))
            flow.append(tbl)
            flow.append(Spacer(1, 3*mm))
            tables += 1
    if not flow:
        flow.append(Paragraph("(Empty document)", body))
    pdf_doc = SimpleDocTemplate(output_pdf, pagesize=A4, leftMargin=PAGE_MARGIN_MM*mm, rightMargin=PAGE_MARGIN_MM*mm, topMargin=PAGE_MARGIN_MM*mm, bottomMargin=20*mm)
    pdf_doc.build(flow, canvasmaker=NumberedCanvas)
    return {"ok": True, "output": output_pdf, "pagesize": "A4", "font_size": FONT_SIZE, "alignment": "justify", "page_numbers": True, "paragraphs": paras, "tables": tables}

if __name__ == "__main__":
    if len(sys.argv) == 3:
        print(json.dumps(convert(sys.argv[1], sys.argv[2])))
    else:
        payload = json.loads(sys.stdin.read())
        print(json.dumps(convert(payload["input"], payload["output"])))