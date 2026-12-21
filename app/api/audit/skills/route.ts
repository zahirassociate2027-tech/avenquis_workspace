import { NextRequest, NextResponse } from 'next/server';
import { execFile } from 'node:child_process';
import path from 'node:path';

const WORKSPACE_ROOT = process.cwd();
const PYTHON_EXE = path.join(WORKSPACE_ROOT, '.venv', 'Scripts', 'python.exe');

const SKILLS: Record<string, { file: string; actions: string[] }> = {
  skill00: { file: 'skills/skill00_draft_fs.py', actions: ['task01','task02','task03','task04','task05','task06'] },
  skill01: { file: 'skills/skill01_dfs_review.py', actions: ['dfs_review'] },
  skill02: { file: 'skills/skill02_accounts_formatter.py', actions: ['format'] },
  skill04: { file: 'skills/skill04_balance_confirmations.py', actions: ['generate'] },
  skill06: { file: 'skills/skill06_substantive_procedures.py', actions: ['generate'] },
  skill05: { file: 'skills/skill05_document_review.py', actions: ['review'] },
  rjsc: { file: 'skills/rjsc_generator.py', actions: ['generate', 'annual-return', 'share-transfer', 'office-change', 'portal-access'] },
  tax: { file: 'skills/personal_tax_engine.py', actions: ['generate'] },
  doc_converter: { file: 'skills/doc_converter.py', actions: ['images-to-pdf', 'pdf-to-xlsx', 'csv-to-xlsx', 'xlsx-to-csv', 'docx-to-pdf'] },
  audit_workflow: { file: 'skills/audit_workflow_engine.py', actions: ['generate'] },
  audit_review: { file: 'skills/audit_review_requisition.py', actions: ['review', 'requisition'] },
};

export const runtime = 'nodejs';

function runPython(scriptFile: string, payload: object): Promise<{ ok: boolean; [k: string]: unknown }> {
  const scriptPath = path.join(WORKSPACE_ROOT, 'python-scripts', scriptFile);
  return new Promise((resolve) => {
    const child = execFile(PYTHON_EXE, [scriptPath], { timeout: 120000, windowsHide: true }, (err, stdout, stderr) => {
      if (err) { resolve({ ok: false, error: stderr || err.message }); return; }
      try { resolve(JSON.parse(stdout)); }
      catch { resolve({ ok: false, error: 'Invalid JSON: ' + stdout.slice(0, 200) }); }
    });
    if (child.stdin) { child.stdin.write(JSON.stringify(payload)); child.stdin.end(); }
  });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; }
  catch { return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 }); }

  const skill = String(body.skill || '');
  const action = String(body.action || '');
  const skillDef = SKILLS[skill];

  if (!skillDef) {
    return NextResponse.json({ ok: false, error: 'Unknown skill: ' + skill }, { status: 400 });
  }
  if (!skillDef.actions.includes(action)) {
    return NextResponse.json({ ok: false, error: 'Invalid action for ' + skill }, { status: 400 });
  }

  const r = await runPython(skillDef.file, body);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}