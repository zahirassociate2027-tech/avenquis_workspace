import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const run = promisify(execFile);

export async function POST(req: NextRequest) {
  const tempFiles: string[] = [];
  try {
    const form = await req.formData();
    const files = form.getAll('files').filter((f): f is File => f instanceof File);

    if (files.length === 0) {
      return NextResponse.json({ ok: false, error: 'No files provided.' }, { status: 400 });
    }

    const baseDir = path.join(
      process.env.LOCALAPPDATA || process.cwd(),
      'AVENQUIS',
      'Local-Extract',
      randomUUID()
    );
    await fs.mkdir(baseDir, { recursive: true });

    const python = path.resolve(process.cwd(), '..', '.venv', 'Scripts', 'python.exe');
    const script = path.join(process.cwd(), 'python-scripts', 'extract_text_for_ai.py');

    const extractedParts: string[] = [];

    for (const file of files.slice(0, 5)) {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = path.join(baseDir, safeName);
      tempFiles.push(filePath);
      const bytes = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(filePath, bytes);

      const { stdout } = await run(python, [script, filePath], {
        timeout: 60000,
        maxBuffer: 5 * 1024 * 1024,
        windowsHide: true,
      });
      const parsed = JSON.parse(stdout) as { ok?: boolean; text?: string };
      if (parsed.ok && parsed.text) {
        extractedParts.push(`=== FILE: ${file.name} ===\n${parsed.text}\n=== END FILE ===`);
      }
    }

    return NextResponse.json({
      ok: true,
      extractedText: extractedParts.join('\n\n'),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to extract file text.',
      },
      { status: 500 }
    );
  } finally {
    for (const f of tempFiles) {
      await fs.unlink(f).catch(() => {});
    }
  }
}
