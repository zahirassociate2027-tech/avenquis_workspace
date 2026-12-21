import { NextRequest, NextResponse } from 'next/server';
import { validateSafeExternalHttpsUrl } from '@/lib/url-safety';
import { buildDailyReportWorkbookBytes } from '@/lib/daily-report-xlsx';
import type { WorkspaceCardItem } from '@/lib/workspace-data';

const BOT_TOKEN_PATTERN = /^\d{5,16}:[A-Za-z0-9_-]{20,100}$/;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mode?: 'bot-api' | 'webhook';
      webhookUrl?: string;
      chatId?: string;
      message?: string;
      parseMode?: 'HTML';
      attachDailyXlsx?: boolean;
      reportCards?: WorkspaceCardItem[];
      masterSheetUrl?: string;
    };

    const mode = body.mode === 'webhook' ? 'webhook' : 'bot-api';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const rawChatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
    const chatId = rawChatId || (process.env.TELEGRAM_CHAT_ID || '').trim();
    const webhookUrl =
      typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';

    if (!message) {
      return NextResponse.json(
        { ok: false, error: 'Message content is required.' },
        { status: 400 }
      );
    }

    if (mode === 'bot-api' && !webhookUrl) {
      const authHeader = req.headers.get('authorization') || '';
      const sessionToken = authHeader.toLowerCase().startsWith('bearer ')
        ? authHeader.slice(7).trim()
        : '';
      const botToken =
        sessionToken || (process.env.TELEGRAM_BOT_TOKEN || '').trim();

      if (!botToken) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Telegram Bot Token missing. Enter your session Bot Token in Integrations -> Telegram (or set TELEGRAM_BOT_TOKEN in .env).',
          },
          { status: 400 }
        );
      }
      if (!BOT_TOKEN_PATTERN.test(botToken)) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Invalid Telegram Bot Token format.',
          },
          { status: 400 }
        );
      }
      if (!chatId) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Telegram Chat ID / @channel is required (e.g. -1001234567890 or @mychannel).',
          },
          { status: 400 }
        );
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      try {
        const sendPayload: Record<string, unknown> = {
          chat_id: chatId,
          text: message,
        };
        if (body.parseMode === 'HTML') {
          sendPayload.parse_mode = 'HTML';
          sendPayload.disable_web_page_preview = true;
        }

        const tgRes = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sendPayload),
            signal: controller.signal,
          }
        );
        const tgData = (await tgRes.json().catch(() => ({}))) as {
          ok?: boolean;
          description?: string;
        };
        if (!tgRes.ok || !tgData.ok) {
          return NextResponse.json(
            {
              ok: false,
              status: tgRes.status,
              error:
                tgData.description || `Telegram Bot API returned ${tgRes.status}`,
            },
            { status: 502 }
          );
        }

        let attachmentDetail = '';
        if (body.attachDailyXlsx) {
          const { filename, bytes } = buildDailyReportWorkbookBytes({
            cards: body.reportCards,
            masterSheetUrl: body.masterSheetUrl,
          });
          const form = new FormData();
          form.append('chat_id', chatId);
          form.append(
            'caption',
            `📥 ${filename} — Click to open Daily Regulatory & Audit Report in Excel`
          );
          form.append(
            'document',
            new Blob([Buffer.from(bytes)], {
              type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            }),
            filename
          );

          const docRes = await fetch(
            `https://api.telegram.org/bot${botToken}/sendDocument`,
            {
              method: 'POST',
              body: form,
              signal: controller.signal,
            }
          );
          const docData = (await docRes.json().catch(() => ({}))) as {
            ok?: boolean;
            description?: string;
          };
          if (!docRes.ok || !docData.ok) {
            attachmentDetail = ` (Excel upload warning: ${docData.description || docRes.status})`;
          } else {
            attachmentDetail = ` + attached ${filename}`;
          }
        }

        return NextResponse.json({
          ok: true,
          status: 200,
          detail: `Sent via Telegram Bot API to ${chatId}${attachmentDetail}.`,
        });
      } finally {
        clearTimeout(timer);
      }
    }

    if (!webhookUrl) {
      return NextResponse.json(
        { ok: false, error: 'No webhook URL provided.' },
        { status: 400 }
      );
    }

    const validation = validateSafeExternalHttpsUrl(webhookUrl);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.reason },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const upstream = await fetch(validation.url.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: chatId || undefined,
          text: message,
          source: 'AVENQUIS',
          sent_at: new Date().toISOString(),
        }),
        signal: controller.signal,
      });

      const responseText = await upstream.text().catch(() => '');
      return NextResponse.json({
        ok: upstream.ok,
        status: upstream.status,
        detail:
          responseText.slice(0, 300) ||
          (upstream.ok ? 'Delivered' : 'Webhook returned an error'),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to reach Telegram endpoint.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
