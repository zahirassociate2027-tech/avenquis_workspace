import sys
from pathlib import Path
from html import escape

file = Path(sys.argv[1])
parts = []

if file.suffix.lower() == ".docx":
    from docx import Document
    doc = Document(file)

    for para in doc.paragraphs[:1000]:
        parts.append("<p>" + escape(para.text) + "</p>")

elif file.suffix.lower() == ".xlsx":
    import openpyxl
    wb = openpyxl.load_workbook(
        file, read_only=True, data_only=True
    )

    for ws in wb.worksheets[:20]:
        parts.append("<h3>" + escape(ws.title) + "</h3><table>")

        for row in ws.iter_rows(
            max_row=min(ws.max_row or 1, 200),
            max_col=min(ws.max_column or 1, 30),
            values_only=True
        ):
            parts.append("<tr>" + "".join(
                "<td>" + escape(str(v if v is not None else "")) + "</td>"
                for v in row
            ) + "</tr>")

        parts.append("</table>")

    wb.close()

else:
    raise ValueError("Unsupported preview file")

html = """<!doctype html>
<meta charset="utf-8">
<style>
*{box-sizing:border-box;}
body{
    font-family:"Century Gothic","Nirmala UI",Arial,sans-serif;
    font-size:11pt;
    color:#000;
    background:#fff;
    max-width:210mm;
    margin:0 auto;
    padding:18mm;
    line-height:1.4;
}
h2,h3{font-size:12pt;font-weight:600;}
p{white-space:pre-wrap;margin:5px 0;}
table{
    border-collapse:collapse;
    font-size:11pt;
    max-width:100%;
}
td{
    border:1px solid #aaa;
    padding:5px 7px;
    vertical-align:top;
    white-space:pre-wrap;
    overflow-wrap:anywhere;
}
@media(max-width:600px){
    body{padding:20px;}
}
@page{size:A4 portrait;margin:18mm;}
</style>
<h2>Document Preview</h2>
<p>Content preview only. Open the downloaded file for full formatting.</p>
"""

sys.stdout.buffer.write(
    (html + "".join(parts)).encode("utf-8")
)
