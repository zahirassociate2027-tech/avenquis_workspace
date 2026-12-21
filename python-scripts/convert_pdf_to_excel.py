import sys, json
import pdfplumber
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill
from openpyxl.utils import get_column_letter

def convert(input_pdf, output_xlsx):
    wb = Workbook()
    ws = wb.active
    ws.title = "Extracted"
    header_font = Font(name="Calibri", size=11, bold=True)
    body_font = Font(name="Calibri", size=11)
    wrap_justify = Alignment(wrap_text=True, vertical="top", horizontal="justify")
    row_idx = 1
    pages_with_tables = 0
    pages_with_text = 0

    with pdfplumber.open(input_pdf) as pdf:
        for page_no, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables() or []
            if tables:
                pages_with_tables += 1
                ws.cell(row=row_idx, column=1, value=f"=== Page {page_no} ===").font = header_font
                row_idx += 1
                for t in tables:
                    for r_i, row in enumerate(t):
                        for c_i, val in enumerate(row):
                            cell = ws.cell(row=row_idx, column=c_i+1, value="" if val is None else str(val))
                            cell.font = header_font if r_i == 0 else body_font
                            cell.alignment = wrap_justify
                        row_idx += 1
                    row_idx += 1  # blank row between tables
            else:
                text = (page.extract_text() or "").strip()
                if text:
                    pages_with_text += 1
                    ws.cell(row=row_idx, column=1, value=f"=== Page {page_no} (text) ===").font = header_font
                    row_idx += 1
                    for line in text.splitlines():
                        cell = ws.cell(row=row_idx, column=1, value=line)
                        cell.font = body_font
                        cell.alignment = wrap_justify
                        row_idx += 1
                    row_idx += 1

    # Auto column widths (cap at 60)
    for col_cells in ws.columns:
        letter = get_column_letter(col_cells[0].column)
        max_len = max((len(str(c.value or "")) for c in col_cells), default=10)
        ws.column_dimensions[letter].width = min(max(max_len + 2, 14), 60)

    wb.save(output_xlsx)
    return {"ok": True, "output": output_xlsx, "pages_tables": pages_with_tables, "pages_text": pages_with_text, "rows": row_idx - 1}

if __name__ == "__main__":
    if len(sys.argv) == 3:
        print(json.dumps(convert(sys.argv[1], sys.argv[2])))
    else:
        payload = json.loads(sys.stdin.read())
        print(json.dumps(convert(payload["input"], payload["output"])))