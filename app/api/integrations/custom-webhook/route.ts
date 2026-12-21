import { NextRequest, NextResponse } from 'next/server';
import { validateSafeExternalHttpsUrl } from '@/lib/url-safety';

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH']);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      endpointUrl?: string;
      method?: string;
      payload?: string;
    };

    const endpointUrl =
      typeof body.endpointUrl === 'string' ? body.endpointUrl.trim() : '';
    const method =
      typeof body.method === 'string' ? body.method.trim().toUpperCase() : 'POST';

    if (!endpointUrl) {
      return NextResponse.json(
        { ok: false, error: 'Endpoint URL is required.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_METHODS.has(method)) {
      return NextResponse.json(
        { ok: false, error: 'Unsupported HTTP method.' },
        { status: 400 }
      );
    }

    const validation = validateSafeExternalHttpsUrl(endpointUrl);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.reason },
        { status: 400 }
      );
    }

    const headers: Record<string, string> = {
      Accept: 'application/json, text/plain, */*',
    };

    const authHeader = req.headers.get('Authorization')?.trim();
    if (authHeader) {
      headers.Authorization = authHeader;
    }

    let requestBody: string | undefined;
    if (method !== 'GET' && typeof body.payload === 'string' && body.payload.trim()) {
      try {
        const parsedJson = JSON.parse(body.payload);
        requestBody = JSON.stringify(parsedJson);
        headers['Content-Type'] = 'application/json';
      } catch {
        return NextResponse.json(
          { ok: false, error: 'Request payload must be valid JSON.' },
          { status: 400 }
        );
      }
    }

    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const upstream = await fetch(validation.url.toString(), {
        method,
        headers,
        body: requestBody,
        redirect: 'manual',
        signal: controller.signal,
      });

      const responseText = await upstream.text().catch(() => '');
      return NextResponse.json({
        ok: upstream.ok,
        status: upstream.status,
        durationMs: Date.now() - startedAt,
        body: responseText.slice(0, 1500),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to reach REST endpoint.';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
