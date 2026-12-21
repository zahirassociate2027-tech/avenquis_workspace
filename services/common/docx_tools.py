"""FAMES & R ফরম্যাটে (Century Gothic, ১১, কালো, headerless) Word ফাইল বানানোর সহায়ক।
[Insert ...] জাতীয় ফাঁকা ঘর হলুদে হাইলাইট হয়, যাতে ছাপার আগে চোখে পড়ে।"""
import re
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

from .config import firm

PH = re.compile(r"(\[[^\]\n]{1,140}\])")
ALIGN = {"justify": WD_ALIGN_PARAGRAPH.JUSTIFY, "left": WD_ALIGN_PARAGRAPH.LEFT,
         "center": WD_ALIGN_PARAGRAPH.CENTER, "right": WD_ALIGN_PARAGRAPH.RIGHT}


class Doc:
    def __init__(self):
        f = firm()["firm_defaults"]
        self.font, self.size = f["font_name"], max(11, int(f["min_font_size"]))
        self.d = Document()
        s = self.d.sections[0]
        s.top_margin, s.bottom_margin = Inches(f["top_margin_inches"]), Inches(f["bottom_margin_inches"])
        s.left_margin, s.right_margin = Inches(f["left_margin_inches"]), Inches(f["right_margin_inches"])
        st = self.d.styles["Normal"]
        st.font.name, st.font.size = self.font, Pt(self.size)
        st.element.rPr.rFonts.set(qn("w:eastAsia"), self.font)

    def _runs(self, p, text, bold=False, italic=False):
        for part in PH.split(text):
            if not part:
                continue
            r = p.add_run(part)
            r.bold, r.italic = bold, italic
            r.font.name, r.font.size = self.font, Pt(self.size)
            r.font.color.rgb = RGBColor(0, 0, 0)
            r._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), self.font)
            if PH.fullmatch(part):
                r.font.highlight_color = WD_COLOR_INDEX.YELLOW

    def para(self, text="", bold=False, italic=False, align="justify", after=6, indent=0.0):
        p = self.d.add_paragraph()
        p.alignment = ALIGN[align]
        p.paragraph_format.space_after = Pt(after)
        if indent:
            p.paragraph_format.left_indent = Inches(indent)
        self._runs(p, text, bold, italic)
        return p

    def title(self, text):
        return self.para(text, bold=True, align="center", after=10)

    def heading(self, text):
        p = self.para(text, bold=True, align="left", after=4)
        p.paragraph_format.keep_with_next = True
        return p

    def bullets(self, items):
        for it in items:
            p = self.para("", after=3, indent=0.3)
            p.paragraph_format.first_line_indent = Inches(-0.2)
            self._runs(p, "•  " + it)

    def numbered(self, items):
        for i, it in enumerate(items, 1):
            p = self.para("", after=3, indent=0.35)
            p.paragraph_format.first_line_indent = Inches(-0.3)
            self._runs(p, f"{i}.  {it}")

    def spacer(self):
        self.para("", after=2)

    def table(self, header, rows, widths=None):
        t = self.d.add_table(rows=1, cols=len(header))
        t.style = "Table Grid"
        for i, h in enumerate(header):
            c = t.rows[0].cells[i]
            c.paragraphs[0].text = ""
            self._runs(c.paragraphs[0], str(h), bold=True)
        for row in rows:
            cells = t.add_row().cells
            for i, v in enumerate(row):
                cells[i].paragraphs[0].text = ""
                self._runs(cells[i].paragraphs[0], "" if v is None else str(v))
        if widths:
            t.autofit = False
            for i, w in enumerate(widths):
                t.columns[i].width = Inches(w)
            for row in t.rows:
                for i, w in enumerate(widths):
                    row.cells[i].width = Inches(w)
        self.spacer()
        return t

    def page_break(self):
        self.d.add_page_break()

    def save(self, path):
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        self.d.save(str(path))
        n = 0
        d2 = Document(str(path))
        texts = [p.text for p in d2.paragraphs]
        for t in d2.tables:
            for row in t.rows:
                texts += [c.text for c in row.cells]
        for tx in texts:
            n += len(PH.findall(tx))
        return n  # বাকি থাকা [Insert ...] ঘরের সংখ্যা
