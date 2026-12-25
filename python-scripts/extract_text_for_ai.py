import sys
import json
from pathlib import Path

MAX_CHARS = 30000

def extract_file(file_path: Path) -> str:
    ext = file_path.suffix.lower()
    if ext == ".pdf":
        import pdfplumber
        parts = []
        with pdfplumber.open(file_path) as pdf:
            for i, page in enumerate(pdf.pages[:25], 1):
                txt = page.extract_text() or ""
                if txt.strip():
                    parts.append(f"[Page {i}]\n{txt.strip()}")
        return "\n\n".join(parts)

    if ext == ".docx":
        from docx import Document
        doc = Document(file_path)
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for ti, tbl in enumerate(doc.tables[:15], 1):
            rows = []
            for row in tbl.rows[:50]:
                rows.append(" | ".join(c.text.strip().replace("\n", " ") for c in row.cells))
            if rows:
                parts.append(f"[Table {ti}]\n" + "\n".join(rows))
        return "\n".join(parts)

    if ext in (".xlsx", ".xlsm"):
        import openpyxl
        wb = openpyxl.load_workbook(file_path, read_only=True, data_only=True)
        parts = []
        for sheet in wb.sheetnames[:10]:
            ws = wb[sheet]
            rows = []
            for r in ws.iter_rows(max_row=120, values_only=True):
                vals = [str(v).strip() if v is not None else "" for v in r]
                if any(vals):
                    rows.append(" | ".join(vals))
            if rows:
                parts.append(f"[Sheet: {sheet}]\n" + "\n".join(rows))
        return "\n\n".join(parts)

    if ext in (".txt", ".csv", ".md", ".json"):
        return file_path.read_text(encoding="utf-8", errors="replace")

    return f"(Unsupported file format: {ext})"

if __name__ == "__main__":
    p = Path(sys.argv[1])
    text = extract_file(p)
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS] + "\n\n...[truncated]"
    print(json.dumps({"ok": True, "text": text}, ensure_ascii=False))
