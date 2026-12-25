import sys
import base64
import io
import pypdfium2 as pdfium

doc = pdfium.PdfDocument(sys.argv[1])

try:
    if sys.argv[2] == "count":
        print(len(doc))
    else:
        i = int(sys.argv[2])

        if not 0 <= i < len(doc):
            raise ValueError("Invalid page")

        page = doc[i]

        try:
            w, h = page.get_size()

            bitmap = page.render(
                scale=min(1.8, 1600 / max(w, h))
            )

            try:
                image = bitmap.to_pil().convert("RGB")
                buf = io.BytesIO()
                image.save(buf, format="JPEG", quality=90)

                print(
                    base64.b64encode(
                        buf.getvalue()
                    ).decode("ascii")
                )
            finally:
                bitmap.close()
        finally:
            page.close()
finally:
    doc.close()
