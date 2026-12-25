import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const run = promisify(execFile);

function allowed(req: NextRequest, post = false) {
  const host = req.headers.get('host') || '';
  return process.platform === 'win32' &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) &&
    req.headers.get('sec-fetch-site') !== 'cross-site' &&
    (!post || req.headers.get('origin') === `http://${host}`);
}

function baseDir() {
  if (!process.env.LOCALAPPDATA) throw new Error('LOCALAPPDATA unavailable');
  return path.join(process.env.LOCALAPPDATA, 'AVENQUIS', 'Local-Converter');
}

export async function POST(req: NextRequest) {
  if (!allowed(req, true)) {
    return NextResponse.json({ ok: false, error: 'Local converter disabled' }, { status: 403 });
  }

  let input: string | undefined;

  try {
    const size = Number(req.headers.get('content-length') || 0);
    if (size > 22 * 1024 * 1024) throw new Error('Upload too large');

    const form = await req.formData();
    const file = form.get('file');

    if (!(file instanceof File) || file.size > 20 * 1024 * 1024) {
      throw new Error('Select a PDF, DOCX, or XLSX file up to 20 MB');
    }

    const isPdf = /\.pdf$/i.test(file.name);
    const isDocx = /\.docx$/i.test(file.name);
    const isXlsx = /\.xlsx$/i.test(file.name);
    if (!isPdf && !isDocx && !isXlsx) {
      throw new Error('Only PDF, DOCX, or XLSX files are supported');
    }

    const docx = form.get('docx') === 'true';
    const xlsx = form.get('xlsx') === 'true';
    const pdf = form.get('pdf') === 'true';
    if (isPdf && !docx && !xlsx) throw new Error('Choose output format');
    if ((isDocx || isXlsx) && !pdf) throw new Error('Choose PDF output format');

    const bytes = Buffer.from(await file.arrayBuffer());
    if (isPdf && bytes.subarray(0, 5).toString() !== '%PDF-') {
      throw new Error('Invalid PDF signature');
    }

    const id = randomUUID();
    const folder = path.join(baseDir(), id);
    await fs.mkdir(folder, { recursive: true });

    const ext = isPdf ? '.pdf' : isDocx ? '.docx' : '.xlsx';
    input = path.join(folder, `input${ext}`);
    await fs.writeFile(input, bytes);

    const python = path.resolve(
      process.cwd(), '..', '.venv', 'Scripts', 'python.exe'
    );

    let outputNames: string[] = [];

    if (isPdf) {
      const script = path.join(
        process.cwd(), 'python-scripts', 'pdf_chat_converter.py'
      );
      const result = await run(python, [
        script, input, folder, String(docx), String(xlsx)
      ], { timeout: 120000, windowsHide: true });
      const data = JSON.parse(result.stdout);
      if (!data.ok) throw new Error(data.error || 'Conversion failed');
      outputNames = data.files as string[];
    } else {
      const script = path.join(
        process.cwd(),
        'python-scripts',
        isDocx ? 'convert_docx_to_pdf.py' : 'convert_excel_to_pdf.py'
      );
      const outPath = path.join(folder, 'converted.pdf');
      const result = await run(python, [script, input, outPath], {
        timeout: 120000,
        windowsHide: true,
      });
      const data = JSON.parse(result.stdout);
      if (!data.ok) throw new Error(data.error || 'Conversion failed');
      outputNames = ['converted.pdf'];
    }

    const files = [];
    for (const name of outputNames) {
      const stat = await fs.stat(path.join(folder, name));
      if (!stat.size) throw new Error('Empty output');
      files.push({
        name,
        url: `/api/workspace/convert?id=${id}&file=${name}`
      });
    }

    return NextResponse.json({ ok: true, files });
  } catch (err) {
    const e = err as { message?: string; stdout?: string };
    let error = e.message || 'Conversion failed';

    if (e.stdout) {
      try { error = JSON.parse(e.stdout).error || error; } catch {}
    }

    return NextResponse.json({ ok: false, error }, { status: 400 });
  } finally {
    if (input) await fs.unlink(input).catch(() => {});
  }
}

export async function GET(req: NextRequest) {
  if (!allowed(req)) return new Response('Forbidden', { status: 403 });

  const id = req.nextUrl.searchParams.get('id') || '';
  const file = req.nextUrl.searchParams.get('file') || '';

  if (!/^[0-9a-f-]{36}$/i.test(id) ||
      !['converted.docx', 'converted.xlsx', 'converted.pdf'].includes(file)) {
    return new Response('Invalid file', { status: 400 });
  }

  try {
    const filePath = path.join(baseDir(), id, file);

    if (req.nextUrl.searchParams.get('preview') === '1') {
      if (file === 'converted.pdf') {
        const python = path.resolve(
          process.cwd(), '..', '.venv', 'Scripts', 'python.exe'
        );

        const script = path.join(
          process.cwd(), 'python-scripts', 'pdf_page_preview.py'
        );

        const options = {
          timeout: 30000,
          maxBuffer: 8 * 1024 * 1024,
          windowsHide: true
        };

        const page = req.nextUrl.searchParams.get('page');

        if (page !== null) {
          if (!/^\d+$/.test(page)) {
            return new Response('Invalid page', { status: 400 });
          }

          const result = await run(
            python, [script, filePath, page], options
          );

          const image = Buffer.from(
            result.stdout.trim(), 'base64'
          );

          return new Response(new Uint8Array(image), {
            headers: {
              'Content-Type': 'image/jpeg',
              'Cache-Control': 'no-store'
            }
          });
        }

        const info = await run(
          python, [script, filePath, 'count'], options
        );

        const count = Number(info.stdout.trim());

        if (!Number.isSafeInteger(count) || count < 1) {
          throw new Error('Invalid PDF');
        }

        const pages = Array.from(
          { length: count },
          (_, i) =>
            `<section><img loading="lazy"
            src="?id=${id}&file=converted.pdf&preview=1&page=${i}"
            alt="Page ${i + 1}">
            <footer>Page ${i + 1} of ${count}</footer></section>`
        ).join('');

        return new Response(
          `<!doctype html><meta charset="utf-8">
          <style>
          body{margin:0;background:#202124;
               font-family:Century Gothic,Arial,sans-serif}
          section{max-width:794px;margin:16px auto;padding:8px}
          img{display:block;width:100%;height:auto;background:white}
          footer{text-align:center;color:#aaa;padding:8px}
          </style>${pages}`,
          {
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'Content-Security-Policy':
                "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'"
            }
          }
        );
      }
      const python = path.resolve(
        process.cwd(), '..', '.venv', 'Scripts', 'python.exe'
      );

      const script = path.join(
        process.cwd(), 'python-scripts', 'converter_preview.py'
      );

      const result = await run(python, [script, filePath], {
        timeout: 30000,
        maxBuffer: 5 * 1024 * 1024,
        windowsHide: true
      });

      return new Response(result.stdout, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'"
        }
      });
    }

    const bytes = await fs.readFile(filePath);
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${file}"`,
        'Cache-Control': 'no-store'
      }
    });
  } catch {
    return new Response('File not found', { status: 404 });
  }
}
