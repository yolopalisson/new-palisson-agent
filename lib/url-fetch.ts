import dns from 'node:dns/promises';
import net from 'node:net';

const MAX_BYTES = 250_000;
const MAX_CHARS = 30_000;
const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;

export type FetchUrlResult = {
  url: string;
  finalUrl: string;
  title: string | null;
  text: string;
  truncated: boolean;
};

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      const v4 = lower.slice(7);
      if (net.isIPv4(v4)) return isPrivateIp(v4);
    }
    return false;
  }
  return true;
}

async function assertSafeUrl(url: URL) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed.');
  }
  const host = url.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('This URL host is not allowed.');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Private IP addresses are not allowed.');
    return;
  }
  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error('Could not resolve URL host.');
  }
  for (const a of addresses) {
    if (isPrivateIp(a.address)) {
      throw new Error('This URL resolves to a private address.');
    }
  }
}

async function readLimitedText(
  res: Response,
  maxBytes: number
): Promise<{ text: string; truncated: boolean }> {
  const reader = res.body?.getReader();
  if (!reader) {
    const t = await res.text();
    return { text: t.slice(0, maxBytes), truncated: t.length > maxBytes };
  }
  const chunks: Uint8Array[] = [];
  let stored = 0;
  let truncated = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    if (stored + value.byteLength > maxBytes) {
      const room = maxBytes - stored;
      if (room > 0) {
        chunks.push(value.slice(0, room));
        stored += room;
      }
      truncated = true;
      try {
        await reader.cancel();
      } catch {
        // ignore
      }
      break;
    }
    chunks.push(value);
    stored += value.byteLength;
  }

  const merged = new Uint8Array(stored);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return { text: new TextDecoder().decode(merged), truncated };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&#(\d+);/g, (_, n) => {
      try {
        return String.fromCodePoint(Number(n));
      } catch {
        return ' ';
      }
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
      try {
        return String.fromCodePoint(parseInt(h, 16));
      } catch {
        return ' ';
      }
    });
}

function normalizeWhitespace(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((l) => l.trim())
    .join('\n')
    .trim();
}

function extractReadableFromHtml(html: string): { title: string | null; text: string } {
  let doc = html;
  const titleMatch = doc.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? normalizeWhitespace(decodeEntities(titleMatch[1])).slice(0, 200)
    : null;

  doc = doc
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const mainMatch = doc.match(/<(main|article)[^>]*>([\s\S]*?)<\/\1>/i);
  if (mainMatch && mainMatch[2].trim().length > 200) {
    doc = mainMatch[2];
  }

  doc = doc
    .replace(
      /<\/?(p|div|section|article|header|footer|main|aside|h[1-6]|li|ul|ol|blockquote|pre|table|tr|hr|br)[^>]*>/gi,
      '\n'
    )
    .replace(/<[^>]+>/g, ' ');

  doc = decodeEntities(doc);
  return { title, text: doc };
}

export async function fetchReadableUrl(input: string): Promise<FetchUrlResult> {
  let current: URL;
  try {
    current = new URL(input);
  } catch {
    throw new Error('Invalid URL.');
  }

  let redirects = 0;

  while (true) {
    await assertSafeUrl(current);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': 'PalissonAgent/1.0 (+brief-import)',
          accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        },
      });
    } catch (e: any) {
      clearTimeout(timer);
      if (e?.name === 'AbortError') throw new Error('URL request timed out.');
      throw new Error('Failed to fetch URL.');
    }
    clearTimeout(timer);

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) throw new Error('Redirect without a location header.');
      if (++redirects > MAX_REDIRECTS) throw new Error('Too many redirects.');
      try {
        current = new URL(loc, current);
      } catch {
        throw new Error('Invalid redirect URL.');
      }
      continue;
    }

    if (!res.ok) throw new Error(`URL returned HTTP ${res.status}.`);

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('text/plain') &&
      !contentType.includes('text/markdown')
    ) {
      throw new Error('URL did not return readable HTML or text.');
    }

    const { text: rawText, truncated } = await readLimitedText(res, MAX_BYTES);
    const isHtml =
      contentType.includes('html') || /<html|<body|<p\b|<div\b/i.test(rawText);

    const parsed = isHtml
      ? extractReadableFromHtml(rawText)
      : { title: null, text: rawText };

    const cleaned = normalizeWhitespace(parsed.text);
    if (!cleaned) throw new Error('No readable content found at that URL.');

    return {
      url: input,
      finalUrl: current.toString(),
      title: parsed.title,
      text: cleaned.slice(0, MAX_CHARS),
      truncated: truncated || cleaned.length > MAX_CHARS,
    };
  }
}