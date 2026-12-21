import { NextRequest, NextResponse } from 'next/server';
import {
  listDir, makeDir, readTextFile, writeTextFile,
  movePath, deletePath, cloneTemplate,
} from '@/lib/workspace-ops';

export const runtime = 'nodejs';

function bad(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const action = url.searchParams.get('action') || 'list';
  const rel = url.searchParams.get('path') || '';

  if (action !== 'list') return bad('Unsupported GET action. Use action=list.');

  const r = await listDir(rel);
  return NextResponse.json(r, { status: r.ok ? 200 : 400 });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; }
  catch { return bad('Invalid JSON body.'); }

  const action = String(body.action || '');

  if ('clients' in body || 'clientDirectory' in body || 'clientData' in body) {
    return bad('Client data is not accepted by workspace operations.');
  }

  switch (action) {
    case 'mkdir': {
      const r = await makeDir(String(body.path || ''));
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }
    case 'read': {
      const r = await readTextFile(String(body.path || ''));
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }
    case 'write': {
      const r = await writeTextFile(
        String(body.path || ''),
        body.content as string,
        body.approveOverwrite === true
      );
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }
    case 'move': {
      const r = await movePath(String(body.from || ''), String(body.to || ''));
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }
    case 'delete': {
      const r = await deletePath(String(body.path || ''));
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }
    case 'clone-template': {
      const r = await cloneTemplate(body as Parameters<typeof cloneTemplate>[0]);
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }
    default:
      return bad('Unknown action: ' + action);
  }
}