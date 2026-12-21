import { NextRequest, NextResponse } from 'next/server';
import { validateSafeExternalHttpsUrl } from '@/lib/url-safety';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mode?: 'webhook' | 'cloud-api';
      webhookUrl?: string;
      phoneNumberId?: string;
      recipientPhone?: string;
      message?: string;
    };

    const mode = body.mode === 'cloud-api' ? 'cloud-api' : 'webhook';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const recipientPhone =
      typeof body.recipientPhone === 'string' ? body.recipientPhone.trim() : '';
    const webhookUrl =
      typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
    const phoneNumberId =
      typeof body.phoneNumberId === 'string' ? body.phoneNumberId.trim() : '';

    if (!message) {
      return NextResponse.json(
        { ok: false, error: 'Message content is required.' },
        { status: 400 }
      );
    }

    let targetUrl: string;
    let payload: Record<string, unknown>;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (mode === 'cloud-api') {
      if (!/^\d{6,24}$/.test(phoneNumberId)) {
        return NextResponse.json(
          { ok: false, error: 'Valid WhatsApp Phone Number ID is required.' },
          { status: 400 }
        );
      }
      const rawDigits = recipientPhone.replace(/[^\d]/g, '');
      const normalizedDigits =
        rawDigits.startsWith('01') && rawDigits.length === 11
          ? `88${rawDigits}`
          : rawDigits;
      if (!normalizedDigits) {
        return NextResponse.json(
          { ok: false, error: 'Recipient WhatsApp phone number is required.' },
          { status: 400 }
        );
      }
      const bearerHeader = req.headers.get('Authorization')?.trim() || '';
      if (!bearerHeader.startsWith('Bearer ')) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'WhatsApp Cloud API session token is required (or use Webhook / built-in Desktop WhatsApp Web).',
          },
          { status: 401 }
        );
      }
      headers.Authorization = bearerHeader;
      targetUrl = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
      payload = {
        messaging_product: 'whatsapp',
        to: normalizedDigits,
        type: 'text',
        text: { body: message },
      };
    } else {
      if (!webhookUrl) {
        return NextResponse.json(
          { ok: false, error: 'WhatsApp webhook URL is required.' },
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
      targetUrl = validation.url.toString();
      payload = {
        channel: 'whatsapp',
        to: recipientPhone || undefined,
        message,
        source: 'AVENQUIS',
        sent_at: new Date().toISOString(),
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        redirect: 'manual',
        signal: controller.signal,
      });

      const responseText = await upstream.text().catch(() => '');
      return NextResponse.json({
        ok: upstream.ok,
        status: upstream.status,
        detail:
          responseText.slice(0, 400) ||
          (upstream.ok ? 'Delivered' : 'WhatsApp endpoint returned an error'),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to send WhatsApp update.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
