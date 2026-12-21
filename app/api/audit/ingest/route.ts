import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import path from 'node:path';

const WORKSPACE_ROOT = process.cwd();
const PYTHON_EXE = path.join(WORKSPACE_ROOT, '.venv', 'Scripts', 'python.exe');
const SCRIPT = path.join(WORKSPACE_ROOT, 'python-scripts', 'manual_ingest.py');

export const runtime = 'nodejs';

function runPython(payload: object): Promise<{ ok: boolean; [k: string]: unknown }> {
  return new Promise((resolve) => {
    const child = execFile(PYTHON_EXE, [SCRIPT], { timeout: 60000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) { resolve({ ok: false, error: stderr || err.message }); return; }
      try { resolve(JSON.parse(stdout)); } catch { resolve({ ok: false, error: 'Invalid JSON from python' }); }
    });
    if (child.stdin) { child.stdin.write(JSON.stringify(payload)); child.stdin.end(); }
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; }
  catch { return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 }); }
  const r = await runPython(body);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}