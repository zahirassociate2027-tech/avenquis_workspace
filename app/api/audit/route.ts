import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import path from 'node:path';

const WORKSPACE_ROOT = process.cwd();
const PYTHON_EXE = path.join(WORKSPACE_ROOT, '.venv', 'Scripts', 'python.exe');
const SCRIPTS_DIR = path.join(WORKSPACE_ROOT, 'python-scripts');

const ALLOWED_SCRIPTS = new Set(['audit_checklist.py', 'audit_checks.py']);
const CHECKLIST_ACTIONS = new Set(['init', 'get', 'set_status', 'set_evidence', 'log_append', 'summary']);
const CHECK_ACTIONS = new Set(['accounting_equation', 'opening_balance', 'calculation', 'reconcile']);

export const runtime = 'nodejs';

async function runPython(scriptFile: string, payload: object): Promise<{ ok: boolean; [k: string]: unknown }> {
  if (!ALLOWED_SCRIPTS.has(scriptFile)) return { ok: false, error: 'Script not allowed.' };
  const scriptPath = path.join(SCRIPTS_DIR, scriptFile);
  return new Promise((resolve) => {
    const child = execFile(PYTHON_EXE, [scriptPath], { timeout: 30000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) {
        resolve({ ok: false, error: stderr || err.message });
        return;
      }
      try {
        resolve(JSON.parse(stdout) as { ok: boolean; [k: string]: unknown });
      } catch {
        resolve({ ok: false, error: 'Invalid JSON from python: ' + stdout.slice(0, 200) });
      }
    });
    if (child.stdin) {
      child.stdin.write(JSON.stringify(payload));
      child.stdin.end();
    }
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; }
  catch { return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 }); }

  const action = String(body.action || '');

  if (CHECKLIST_ACTIONS.has(action)) {
    if (!body.client || !body.fy) {
      return NextResponse.json({ ok: false, error: 'client and fy are required.' }, { status: 400 });
    }
    const r = await runPython('audit_checklist.py', body);
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }

  if (CHECK_ACTIONS.has(action)) {
    const r = await runPython('audit_checks.py', body);
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }

  return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
}