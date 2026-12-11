import { z } from 'zod';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const requestSchema = z.object({
  url: z.string().trim().min(1).max(2_000),
  mainPostText: z.string().max(5_000).default(''),
});

function isThreadsHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return host === 'threads.net' || host === 'threads.com';
}

function validateThreadsUrl(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    !isThreadsHost(url.hostname) ||
    url.port ||
    url.username ||
    url.password ||
    !/^\/@[a-zA-Z0-9._]+\/post\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)
  ) {
    throw new Error('Vui lòng dùng liên kết bài viết HTTPS hợp lệ từ threads.net hoặc threads.com.');
  }

  url.search = '';
  url.hash = '';
  return url;
}

async function readLimitedBody(response: Response) {
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES) {
    await response.body?.cancel();
    throw new Error('Trang Threads vượt quá giới hạn kích thước cho phép.');
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.byteLength > MAX_HTML_BYTES) {
      throw new Error('Trang Threads vượt quá giới hạn kích thước cho phép.');
    }
    return body;
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_HTML_BYTES) {
        await reader.cancel();
        throw new Error('Trang Threads vượt quá giới hạn kích thước cho phép.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function fetchThreadsHtml(initialUrl: URL) {
  let url = initialUrl;

  for (let redirectCount = 0; redirectCount <= 1; redirectCount += 1) {
    const response = await fetch(url, {
      headers: {
        Accept: 'text/html',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
        'User-Agent': 'Mozilla/5.0 (compatible; ThreadsVideoStudio/1.0)',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status < 300 || response.status >= 400) {
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Threads returned HTTP ${response.status}.`);
      }

      if (!(response.headers.get('content-type') ?? '').toLowerCase().includes('text/html')) {
        await response.body?.cancel();
        throw new Error('Threads did not return an HTML page.');
      }

      return new TextDecoder().decode(await readLimitedBody(response));
    }

    const location = response.headers.get('location');
    await response.body?.cancel();
    if (redirectCount === 1 || !location) {
      throw new Error('Threads returned an invalid or excessive redirect.');
    }

    url = new URL(location, url);
    if (
      url.protocol !== 'https:' ||
      !isThreadsHost(url.hostname) ||
      url.port ||
      url.username ||
      url.password
    ) {
      throw new Error('Threads redirected to an unsupported host.');
    }
  }

  throw new Error('Could not fetch the Threads post.');
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:0*39|x0*27);/gi, "'");
}

function normalizeText(value: string) {
  return value.replace(/\s+/g, ' ').trim().toLocaleLowerCase();
}

function extractThreadComments(html: string, mainPostText: string) {
  const comments: string[] = [];
  const seen = new Set([normalizeText(mainPostText)]);
  const captionPattern = /"caption"\s*:\s*\{\s*"text"\s*:\s*"((?:\\.|[^"\\]){6,1200})"/g;
  const interfaceText = /^(threads|replies|reply|like|log in|sign up)$/i;

  for (const match of html.matchAll(captionPattern)) {
    let text: string;
    try {
      text = decodeHtmlEntities(JSON.parse(`"${match[1]}"`)).replace(/\s+/g, ' ').trim();
    } catch {
      continue;
    }

    const normalized = normalizeText(text);
    if (
      text.length < 6 ||
      text.length > 500 ||
      text.startsWith('http') ||
      interfaceText.test(text) ||
      seen.has(normalized)
    ) {
      continue;
    }

    seen.add(normalized);
    comments.push(text);
    if (comments.length >= 16) break;
  }

  return comments;
}

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length')) > 10_000) {
    return NextResponse.json({ error: 'Yêu cầu gửi lên quá lớn.' }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Vui lòng gửi liên kết Threads hợp lệ.' }, { status: 400 });
  }

  let threadUrl: URL;
  try {
    threadUrl = validateThreadsUrl(parsed.data.url);
  } catch {
    return NextResponse.json(
      { error: 'Vui lòng dùng liên kết bài viết HTTPS hợp lệ từ threads.net hoặc threads.com.' },
      { status: 400 }
    );
  }

  try {
    const html = await fetchThreadsHtml(threadUrl);
    return NextResponse.json({
      comments: extractThreadComments(html, parsed.data.mainPostText),
    });
  } catch (error) {
    console.error('Could not extract public Threads comments:', error);
    return NextResponse.json(
      { error: 'Không thể đọc bình luận công khai từ bài viết này. Bạn có thể dán bình luận thủ công.' },
      { status: 502 }
    );
  }
}
