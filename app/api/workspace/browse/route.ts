import { NextRequest, NextResponse } from 'next/server';
import { validateSafeExternalHttpsUrl } from '@/lib/url-safety';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  copy: '©',
  reg: '®',
  trade: '™',
  middot: '·',
  bull: '•',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  laquo: '«',
  raquo: '»',
};

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

interface PageLinkItem {
  label: string;
  url: string;
}

function extractReadablePage(
  html: string,
  baseUrl: string
): { title: string; text: string; links: PageLinkItem[] } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].trim()) : '';

  const links: PageLinkItem[] = [];
  const seenUrls = new Set<string>();
  const linkRegex = /<a[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(html)) !== null && links.length < 18) {
    const rawHref = decodeHtmlEntities(linkMatch[1].trim());
    const label = stripTags(linkMatch[2]);
    if (!label || label.length < 3 || label.length > 90) continue;
    if (rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:')) {
      continue;
    }
    try {
      const resolved = new URL(rawHref, baseUrl);
      if (resolved.protocol !== 'https:' && resolved.protocol !== 'http:') {
        continue;
      }
      const normalized = resolved.toString();
      if (seenUrls.has(normalized)) continue;
      seenUrls.add(normalized);
      links.push({ label, url: normalized });
    } catch {
      // Skip invalid URLs
    }
  }

  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const cleaned = decodeHtmlEntities(withoutScripts)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();

  return {
    title,
    text: cleaned.slice(0, 6000),
    links,
  };
}

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

function extractDuckDuckGoResults(html: string): SearchResultItem[] {
  const results: SearchResultItem[] = [];
  const linkRegex =
    /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex =
    /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;

  const links: { rawUrl: string; title: string; index: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null && links.length < 10) {
    let resolvedUrl = decodeHtmlEntities(match[1]);
    if (resolvedUrl.startsWith('//')) {
      resolvedUrl = `https:${resolvedUrl}`;
    }
    try {
      const parsed = new URL(resolvedUrl);
      const uddg = parsed.searchParams.get('uddg');
      if (uddg) resolvedUrl = decodeURIComponent(uddg);
    } catch {
      // Keep raw URL if unparseable
    }
    if (resolvedUrl.startsWith('https://') || resolvedUrl.startsWith('http://')) {
      links.push({
        rawUrl: resolvedUrl,
        title: stripTags(match[2]),
        index: match.index,
      });
    }
  }

  const snippets: { text: string; index: number }[] = [];
  while ((match = snippetRegex.exec(html)) !== null && snippets.length < 20) {
    const raw = match[1] || match[2] || '';
    const clean = stripTags(raw);
    if (clean) snippets.push({ text: clean, index: match.index });
  }

  for (let i = 0; i < links.length; i += 1) {
    const curr = links[i];
    const nextIdx = links[i + 1]?.index ?? html.length;
    const matchedSnippet = snippets.find(
      (s) => s.index > curr.index && s.index < nextIdx
    );
    results.push({
      title: curr.title || curr.rawUrl,
      url: curr.rawUrl,
      snippet: matchedSnippet?.text || '',
    });
  }

  return results;
}

function extractBingRssResults(xml: string): SearchResultItem[] {
  const results: SearchResultItem[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(xml)) !== null && results.length < 10) {
    const block = match[1];
    const title = stripTags(block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '');
    const url = decodeHtmlEntities(
      (block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '').trim()
    );
    const snippet = stripTags(
      block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] || ''
    );
    if (title && (url.startsWith('https://') || url.startsWith('http://'))) {
      results.push({ title, url, snippet });
    }
  }
  return results;
}

async function runMultiSearch(
  rawQuery: string,
  signal: AbortSignal
): Promise<{ status: number; results: SearchResultItem[] }> {
  const headers = {
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };

  // 1. DuckDuckGo HTML
  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(rawQuery)}`;
    const res = await fetch(ddgUrl, { method: 'GET', headers, signal });
    const html = await res.text().catch(() => '');
    const ddgResults = extractDuckDuckGoResults(html);
    if (ddgResults.length > 0) {
      return { status: res.status, results: ddgResults };
    }
  } catch {
    // Try fallback engine
  }

  // 2. Bing RSS fallback
  try {
    const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(rawQuery)}&format=rss`;
    const res = await fetch(bingUrl, { method: 'GET', headers, signal });
    const xml = await res.text().catch(() => '');
    const bingResults = extractBingRssResults(xml);
    if (bingResults.length > 0) {
      return { status: res.status, results: bingResults };
    }
  } catch {
    // Try Wikipedia fallback
  }

  // 3. Wikipedia Search API fallback
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=6&srsearch=${encodeURIComponent(rawQuery)}`;
    const res = await fetch(wikiUrl, { method: 'GET', headers, signal });
    if (res.ok) {
      const data = (await res.json()) as {
        query?: { search?: { title?: string; snippet?: string }[] };
      };
      const wikiResults: SearchResultItem[] = (data.query?.search ?? [])
        .filter((item) => item.title)
        .map((item) => {
          const title = String(item.title);
          return {
            title: `${title} — Wikipedia`,
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`,
            snippet: stripTags(item.snippet || ''),
          };
        });
      if (wikiResults.length > 0) {
        return { status: res.status, results: wikiResults };
      }
    }
  } catch {
    // Fall through to empty
  }

  return { status: 200, results: [] };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { url?: string; query?: string };
    const rawQuery = typeof body.query === 'string' ? body.query.trim() : '';

    if (rawQuery) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const startedAt = Date.now();
      try {
        const { status, results } = await runMultiSearch(
          rawQuery,
          controller.signal
        );
        return NextResponse.json({
          ok: true,
          status,
          durationMs: Date.now() - startedAt,
          query: rawQuery,
          googleSearchUrl: `https://www.google.com/search?q=${encodeURIComponent(rawQuery)}`,
          results,
        });
      } finally {
        clearTimeout(timer);
      }
    }

    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (!rawUrl) {
      return NextResponse.json(
        { ok: false, error: 'URL or search query is required.' },
        { status: 400 }
      );
    }

    const check = validateSafeExternalHttpsUrl(rawUrl);
    if (!check.ok) {
      return NextResponse.json(
        { ok: false, error: check.reason },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const startedAt = Date.now();

    try {
      let currentUrl = check.url.toString();
      let upstream: Response | null = null;

      for (let hop = 0; hop <= 3; hop += 1) {
        upstream = await fetch(currentUrl, {
          method: 'GET',
          headers: {
            Accept:
              'text/html,application/xhtml+xml,application/json,text/plain;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          },
          redirect: 'manual',
          signal: controller.signal,
        });

        if (
          upstream.status >= 300 &&
          upstream.status < 400 &&
          upstream.headers.get('location')
        ) {
          const nextRaw = new URL(
            upstream.headers.get('location') as string,
            currentUrl
          ).toString();
          const nextCheck = validateSafeExternalHttpsUrl(nextRaw);
          if (!nextCheck.ok) {
            return NextResponse.json(
              {
                ok: false,
                status: upstream.status,
                durationMs: Date.now() - startedAt,
                error: `Blocked redirect: ${nextCheck.reason}`,
              },
              { status: 400 }
            );
          }
          currentUrl = nextCheck.url.toString();
          continue;
        }
        break;
      }

      if (!upstream) {
        throw new Error('No response from target server.');
      }

      const contentType = upstream.headers.get('content-type') || '';
      const rawBody = await upstream.text().catch(() => '');
      const durationMs = Date.now() - startedAt;
      const finalHost = new URL(currentUrl).hostname;

      if (!upstream.ok) {
        return NextResponse.json({
          ok: false,
          status: upstream.status,
          durationMs,
          finalUrl: currentUrl,
          title: finalHost,
          preview: '',
          links: [],
          error: `${finalHost} returned HTTP ${upstream.status}. Interactive portals or firewall-protected sites work best when opened directly in Chrome.`,
        });
      }

      if (contentType.includes('text/html')) {
        const parsed = extractReadablePage(rawBody, currentUrl);
        return NextResponse.json({
          ok: true,
          status: upstream.status,
          durationMs,
          finalUrl: currentUrl,
          contentType,
          title: parsed.title || finalHost,
          preview:
            parsed.text ||
            `Loaded ${finalHost} (HTTP ${upstream.status}).`,
          links: parsed.links,
        });
      }

      return NextResponse.json({
        ok: true,
        status: upstream.status,
        durationMs,
        finalUrl: currentUrl,
        contentType,
        title: finalHost,
        preview: rawBody.slice(0, 6000) || `HTTP ${upstream.status}`,
        links: [],
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to fetch URL.',
      },
      { status: 502 }
    );
  }
}
