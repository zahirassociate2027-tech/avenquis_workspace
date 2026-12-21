#!/usr/bin/env python3
"""
Document Converter — Python-first (Zero API Cost).
Supports:
  - pdf-to-xlsx  (pdfplumber + openpyxl)
  - csv-to-xlsx  (csv + openpyxl)
  - xlsx-to-csv  (openpyxl + csv)
  - images-to-pdf (Pillow)
  - docx-to-pdf  (docx2pdf or LibreOffice soffice)
"""

import csv
import json
import subprocess
import sys
from pathlib import Path


def pdf_to_xlsx(input_path: Path, output_path: Path) -> dict:
    import pdfplumber
    import openpyxl

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Extracted_Tables"
    row_cursor = 1

    with pdfplumber.open(str(input_path)) as pdf:
        for page_idx, page in enumerate(pdf.pages, 1):
            tables = page.extract_tables() or []
            if tables:
                for tbl in tables:
                    for row in tbl:
                        ws.append([cell if cell is not None else "" for cell in row])
                        row_cursor += 1
                    ws.append([])
                    row_cursor += 1
            else:
                text = page.extract_text() or ""
                for line in text.splitlines():
                    ws.cell(row=row_cursor, column=1, value=line)
                    row_cursor += 1

    wb.save(str(output_path))
    return {"ok": True, "mode": "pdf-to-xlsx", "outputPath": str(output_path)}


def csv_to_xlsx(input_path: Path, output_path: Path) -> dict:
    import openpyxl

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    with open(input_path, "r", encoding="utf-8-sig", newline="") as f:
        for row in csv.reader(f):
            ws.append(row)
    wb.save(str(output_path))
    return {"ok": True, "mode": "csv-to-xlsx", "outputPath": str(output_path)}


def xlsx_to_csv(input_path: Path, output_path: Path) -> dict:
    import openpyxl

    wb = openpyxl.load_workbook(str(input_path), data_only=True)
    ws = wb.active
    with open(output_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        for row in ws.iter_rows(values_only=True):
            writer.writerow(["" if v is None else v for v in row])
    return {"ok": True, "mode": "xlsx-to-csv", "outputPath": str(output_path)}


def images_to_pdf(input_paths: list[Path], output_path: Path) -> dict:
    from PIL import Image

    imgs = [Image.open(str(p)).convert("RGB") for p in input_paths]
    if not imgs:
        return {"ok": False, "error": "No input images provided."}
    imgs[0].save(str(output_path), save_all=True, append_images=imgs[1:])
    return {"ok": True, "mode": "images-to-pdf", "outputPath": str(output_path)}


def docx_to_pdf(input_path: Path, output_path: Path) -> dict:
    try:
        from docx2pdf import convert
        convert(str(input_path), str(output_path))
        return {"ok": True, "mode": "docx-to-pdf", "outputPath": str(output_path)}
    except Exception:
        res = subprocess.run(
            ["soffice", "--headless", "--convert-to", "pdf", "--outdir", str(output_path.parent), str(input_path)],
            capture_output=True,
            text=True,
        )
        if res.returncode == 0:
            return {"ok": True, "mode": "docx-to-pdf", "outputPath": str(output_path)}
        return {"ok": False, "error": "Install docx2pdf (with MS Word) or LibreOffice (soffice) for DOCX to PDF."}


def main():
    raw = sys.stdin.read().strip()
    payload = json.loads(raw) if raw else {}
    mode = payload.get("mode", "")
    out_dir = Path(payload.get("outputDir") or Path.cwd() / "output" / "converted")
    out_dir.mkdir(parents=True, exist_ok=True)

    try:
        if mode == "images-to-pdf":
            inputs = [Path(p) for p in payload.get("inputPaths", [])]
            out_path = out_dir / (payload.get("outputName") or "merged_images.pdf")
            print(json.dumps(images_to_pdf(inputs, out_path)))
            return

        in_path = Path(payload.get("inputPath", ""))
        if not in_path.exists():
            print(json.dumps({"ok": False, "error": f"Input file not found: {in_path}"}))
            return

        ext_map = {
            "pdf-to-xlsx": ".xlsx",
            "csv-to-xlsx": ".xlsx",
            "xlsx-to-csv": ".csv",
            "docx-to-pdf": ".pdf",
        }
        if mode not in ext_map:
            print(json.dumps({"ok": False, "error": f"Unsupported mode: {mode}"}))
            return

        out_path = out_dir / f"{in_path.stem}{ext_map[mode]}"
        handlers = {
            "pdf-to-xlsx": pdf_to_xlsx,
            "csv-to-xlsx": csv_to_xlsx,
            "xlsx-to-csv": xlsx_to_csv,
            "docx-to-pdf": docx_to_pdf,
        }
        print(json.dumps(handlers[mode](in_path, out_path)))
    except ImportError as exc:
        print(json.dumps({"ok": False, "error": f"Missing Python package: {exc}"}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))


if __name__ == "__main__":
    main()
