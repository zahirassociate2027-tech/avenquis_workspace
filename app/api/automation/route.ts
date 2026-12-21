import { NextRequest, NextResponse } from 'next/server';
import {
  clearAutomationLogs,
  enqueueWhatsAppItem,
  getAutomationStatusSnapshot,
  runAutomationCycle,
  saveAutomationConfig,
  setRuntimeCredentials,
  startAutomationScheduler,
  stopAutomationScheduler,
} from '@/lib/automation-engine';
import { AutomationActionMode } from '@/lib/automation-types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const snapshot = await getAutomationStatusSnapshot();
    return NextResponse.json({ ok: true, snapshot });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Failed to load automation status.',
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?:
        | 'start'
        | 'stop'
        | 'run-once'
        | 'update-config'
        | 'clear-logs'
        | 'ingest-whatsapp'
        | 'sync-session';
      googleAccessToken?: string | null;
      whatsappRuntime?: {
        mode?: 'webhook' | 'cloud-api';
        webhookUrl?: string;
        phoneNumberId?: string;
      };
      permissions?: {
        channels?: {
          gmail?: boolean;
          whatsapp?: boolean;
          drive?: boolean;
        };
        actionMode?: AutomationActionMode;
        whitelist?: string[];
      };
      rules?: {
        keywords?: string[];
        extensions?: string[];
        templateReply?: string;
      };
      whatsappEvent?: {
        id?: string;
        sender?: string;
        text?: string;
        attachmentName?: string;
      };
    };

    const whatsappTokenHeader =
      req.headers.get('X-WhatsApp-Token')?.trim() ?? undefined;

    if (
      body.googleAccessToken !== undefined ||
      body.whatsappRuntime !== undefined ||
      whatsappTokenHeader !== undefined
    ) {
      setRuntimeCredentials({
        googleAccessToken: body.googleAccessToken,
        whatsappMode: body.whatsappRuntime?.mode,
        whatsappWebhookUrl: body.whatsappRuntime?.webhookUrl,
        whatsappPhoneNumberId: body.whatsappRuntime?.phoneNumberId,
        whatsappToken: whatsappTokenHeader,
      });
    }

    switch (body.action) {
      case 'start': {
        const snapshot = await startAutomationScheduler();
        return NextResponse.json({ ok: true, snapshot });
      }

      case 'stop': {
        const snapshot = await stopAutomationScheduler();
        return NextResponse.json({ ok: true, snapshot });
      }

      case 'run-once': {
        const result = await runAutomationCycle('Manual Run Once');
        return NextResponse.json({
          ok: result.ok,
          skippedOverlap: result.skippedOverlap,
          snapshot: result.snapshot,
        });
      }

      case 'update-config': {
        await saveAutomationConfig({
          permissions: body.permissions,
          rules: body.rules,
        });
        const snapshot = await getAutomationStatusSnapshot();
        return NextResponse.json({ ok: true, snapshot });
      }

      case 'clear-logs': {
        await clearAutomationLogs();
        const snapshot = await getAutomationStatusSnapshot();
        return NextResponse.json({ ok: true, snapshot });
      }

      case 'ingest-whatsapp': {
        const ev = body.whatsappEvent;
        if (!ev || !ev.sender?.trim() || !ev.text?.trim()) {
          return NextResponse.json(
            {
              ok: false,
              error: 'WhatsApp sender and message text are required.',
            },
            { status: 400 }
          );
        }
        const queued = enqueueWhatsAppItem({
          id: ev.id,
          sender: ev.sender,
          text: ev.text,
          attachmentName: ev.attachmentName,
        });
        const snapshot = await getAutomationStatusSnapshot();
        return NextResponse.json({ ok: true, queued, snapshot });
      }

      case 'sync-session': {
        const snapshot = await getAutomationStatusSnapshot();
        return NextResponse.json({ ok: true, snapshot });
      }

      default:
        return NextResponse.json(
          { ok: false, error: 'Unsupported automation action.' },
          { status: 400 }
        );
    }
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Automation route failed to process request.',
      },
      { status: 500 }
    );
  }
}
