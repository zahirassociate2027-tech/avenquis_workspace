import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import path from 'node:path';

const WORKSPACE_ROOT = process.cwd();
const PYTHON_EXE = path.join(WORKSPACE_ROOT, '.venv', 'Scripts', 'python.exe');
const SCRIPT = path.join(WORKSPACE_ROOT, 'python-scripts', 'engagement_letters.py');

export const runtime = 'nodejs';

function runPython(payload: object): Promise<{ ok: boolean; [k: string]: unknown }> {
  return new Promise((resolve) => {
    const child = execFile(PYTHON_EXE, [SCRIPT], { timeout: 60000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) { resolve({ ok: false, error: stderr || err.message }); return; }
      try { resolve(JSON.parse(stdout)); } catch { resolve({ ok: false, error: 'Invalid JSON: ' + stdout.slice(0, 200) }); }
    });
    if (child.stdin) { child.stdin.write(JSON.stringify(payload)); child.stdin.end(); }
  });
}

const VALID_KINDS = new Set(['EOI', 'Consent210', 'Acceptance', 'ISA210', 'TeamAuth']);

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; }
  catch { return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 }); }

  const action = String(body.action || '');
  const client = String(body.client || '');
  const fy = String(body.fy || '');

  if (!client || !fy) {
    return NextResponse.json({ ok: false, error: 'client and fy are required.' }, { status: 400 });
  }

  if (action === 'generate') {
    const kind = String(body.kind || '');
    if (!VALID_KINDS.has(kind)) {
      return NextResponse.json({ ok: false, error: 'Invalid kind. Must be one of: ' + [...VALID_KINDS].join(', ') }, { status: 400 });
    }
  } else if (!['submit', 'approve', 'issue', 'list'].includes(action)) {
    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  }

  const r = await runPython(body);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}