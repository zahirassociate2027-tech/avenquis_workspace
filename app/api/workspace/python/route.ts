import { NextRequest, NextResponse } from 'next/server';
import { runPilotOperation, runScript, type PilotOperation } from '@/lib/python-pilot';

export const runtime = 'nodejs';

const VALID_OPS: PilotOperation[] = ['python_version', 'create_dummy_folder', 'create_dummy_file', 'readback_file'];
const RUN_SCRIPT = 'run_script';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { operation?: string; name?: string; content?: string };

    if ('clients' in body || 'clientDirectory' in body || 'clientData' in body) {
      return NextResponse.json({ ok: false, error: 'Client data is not accepted by the pilot endpoint.' }, { status: 400 });
    }

    if (body.operation === RUN_SCRIPT) {
      const r = await runScript({ scriptId: String((body as any).scriptId || ''), input: String((body as any).input || ''), output: String((body as any).output || '') });
      return NextResponse.json(r, { status: r.ok ? 200 : 400 });
    }

    if (!body.operation || !VALID_OPS.includes(body.operation as PilotOperation)) {
      return NextResponse.json({ ok: false, error: 'Invalid or unsupported pilot operation.' }, { status: 400 });
    }

    const result = await runPilotOperation({
      operation: body.operation as PilotOperation,
      name: typeof body.name === 'string' ? body.name : undefined,
      content: typeof body.content === 'string' ? body.content.slice(0, 4096) : undefined,
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Python pilot failed.';
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}