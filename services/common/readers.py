"""ইনপুট ফাইল (txt, docx, xlsx, pdf, ছবি) থেকে টেক্সট পড়া। NID/ফোন নম্বর AI-তে যাওয়ার আগে মাস্ক হয়।"""
import re
from pathlib import Path

MAX_CHARS = 30000
MAX_VISION_BYTES = 15 * 1024 * 1024
MIME = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}


def mask(text):
    text = re.sub(r"\b(?:\d{10}|\d{13}|\d{17})\b", "[ID-MASKED]", text)
    return re.sub(r"\b01\d{9}\b", "[PHONE-MASKED]", text)


def read_file(path):
    """{'name','text','vision'(None বা (mime, bytes)),'note'} ফেরত দেয়।"""
    p = Path(path)
    ext = p.suffix.lower()
    out = {"name": p.name, "text": "", "vision": None, "note": ""}
    try:
        if ext in (".txt", ".md", ".csv"):
            out["text"] = p.read_text(encoding="utf-8-sig", errors="replace")
        elif ext == ".docx":
            import docx
            d = docx.Document(str(p))
            lines = [x.text for x in d.paragraphs if x.text.strip()]
            for t in d.tables:
                for row in t.rows:
                    lines.append(" | ".join(c.text.strip() for c in row.cells))
            out["text"] = "\n".join(lines)
        elif ext in (".xlsx", ".xlsm"):
            import openpyxl
            wb = openpyxl.load_workbook(str(p), data_only=True, read_only=True)
            lines = []
            for ws in wb.worksheets:
                lines.append(f"## Sheet: {ws.title}")
                for i, row in enumerate(ws.iter_rows(values_only=True)):
                    if i >= 300:
                        lines.append("... (আরও সারি বাদ)")
                        break
                    if any(c is not None for c in row):
                        lines.append(" | ".join("" if c is None else str(c) for c in row))
            out["text"] = "\n".join(lines)
        elif ext == ".pdf":
            from pypdf import PdfReader
            out["text"] = "\n".join((pg.extract_text() or "") for pg in PdfReader(str(p)).pages)
            if len(out["text"].strip()) < 200:
                out["note"] = "স্ক্যান PDF মনে হচ্ছে; Gemini vision ব্যবহার হবে"
                out["vision"] = _vision(p, ext)
        elif ext in (".png", ".jpg", ".jpeg"):
            out["note"] = "ছবি; Gemini vision ব্যবহার হবে"
            out["vision"] = _vision(p, ext)
        else:
            out["note"] = f"অসমর্থিত ফরম্যাট ({ext}), বাদ"
    except Exception as e:  # noqa: BLE001
        out["note"] = f"পড়তে ব্যর্থ: {e}"
    out["text"] = mask(out["text"])[:MAX_CHARS]
    return out


def _vision(p, ext):
    data = p.read_bytes()
    if len(data) > MAX_VISION_BYTES:
        return None
    return (MIME[ext], data)
