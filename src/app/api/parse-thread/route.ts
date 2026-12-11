import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function isThreadsHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^www\./, '');
  return host === 'threads.net' || host === 'threads.com';
}

function isImageHost(hostname: string) {
  const host = hostname.toLowerCase();
  return [
    'threads.net',
    'threads.com',
    'instagram.com',
    'cdninstagram.com',
    'fbcdn.net',
  ].some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function validateThreadsUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !isThreadsHost(url.hostname)) {
    throw new Error('Vui lòng dùng liên kết HTTPS từ threads.net hoặc threads.com.');
  }

  url.hash = '';
  return url;
}

async function readLimitedBody(response: Response, maxBytes: number) {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error('Phản hồi từ nguồn dữ liệu vượt quá giới hạn cho phép.');
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const body = new Uint8Array(await response.arrayBuffer());
    if (body.byteLength > maxBytes) {
      throw new Error('Phản hồi từ nguồn dữ liệu vượt quá giới hạn cho phép.');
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
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new Error('Phản hồi từ nguồn dữ liệu vượt quá giới hạn cho phép.');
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

async function fetchWithApprovedRedirects(
  initialUrl: URL,
  allowedHost: (hostname: string) => boolean,
  init: RequestInit
) {
  let url = initialUrl;

  for (let redirectCount = 0; redirectCount <= 1; redirectCount += 1) {
    const response = await fetch(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status < 300 || response.status >= 400) {
      return response;
    }

    if (redirectCount === 1) {
      await response.body?.cancel();
      throw new Error('Nguồn dữ liệu chuyển hướng quá nhiều lần.');
    }

    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location) {
      throw new Error('Nguồn dữ liệu trả về chuyển hướng không hợp lệ.');
    }

    url = new URL(location, url);
    if (url.protocol !== 'https:' || !allowedHost(url.hostname)) {
      throw new Error('Nguồn dữ liệu chuyển hướng đến máy chủ không được hỗ trợ.');
    }
  }

  throw new Error('Không thể tải dữ liệu từ nguồn.');
}

function decodeHtmlEntities(value: string) {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(?:0*39|x0*27);/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (match, hex: string) => {
      const codePoint = Number.parseInt(hex, 16);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    })
    .replace(/&#(\d+);/g, (match, decimal: string) => {
      const codePoint = Number.parseInt(decimal, 10);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
    });
}

function extractMetaTag(html: string, key: string) {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = new Map<string, string>();
    const attributePattern =
      /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

    for (const attribute of match[0].matchAll(attributePattern)) {
      attributes.set(
        attribute[1].toLowerCase(),
        attribute[2] ?? attribute[3] ?? attribute[4] ?? ''
      );
    }

    if (
      attributes.get('property')?.toLowerCase() === key ||
      attributes.get('name')?.toLowerCase() === key
    ) {
      return decodeHtmlEntities(attributes.get('content') ?? '');
    }
  }

  return '';
}

async function getThreadsMetadata(url: URL) {
  const response = await fetchWithApprovedRedirects(url, isThreadsHost, {
    headers: {
      'User-Agent':
        'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      Accept: 'text/html',
    },
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Threads returned HTTP ${response.status}.`);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('text/html')) {
    await response.body?.cancel();
    throw new Error('Threads did not return an HTML page.');
  }

  const html = new TextDecoder().decode(await readLimitedBody(response, MAX_HTML_BYTES));
  const title = extractMetaTag(html, 'og:title');
  const description =
    extractMetaTag(html, 'og:description') || extractMetaTag(html, 'twitter:description');
  const image =
    extractMetaTag(html, 'og:image') ||
    extractMetaTag(html, 'og:image:secure_url') ||
    extractMetaTag(html, 'twitter:image');

  return { title, description, image, avatar: '' };
}

async function getMicrolinkMetadata(url: URL) {
  const endpoint = new URL('https://api.microlink.io/');
  endpoint.searchParams.set('url', url.toString());

  const response = await fetch(endpoint, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Microlink returned HTTP ${response.status}.`);
  }

  const json = JSON.parse(
    new TextDecoder().decode(await readLimitedBody(response, 1024 * 1024))
  ) as {
    data?: {
      title?: unknown;
      description?: unknown;
      image?: { url?: unknown };
      logo?: { url?: unknown };
    };
  };
  const data = json.data;

  return {
    title: typeof data?.title === 'string' ? data.title : '',
    description: typeof data?.description === 'string' ? data.description : '',
    image: typeof data?.image?.url === 'string' ? data.image.url : '',
    avatar: typeof data?.logo?.url === 'string' ? data.logo.url : '',
  };
}

async function imageUrlToBase64(value: string) {
  if (!value) return null;

  const imageUrl = new URL(value);
  if (imageUrl.protocol !== 'https:' || !isImageHost(imageUrl.hostname)) {
    throw new Error('Ảnh được liên kết từ máy chủ không được hỗ trợ.');
  }

  const response = await fetchWithApprovedRedirects(imageUrl, isImageHost, {
    headers: { Accept: 'image/jpeg,image/png,image/webp,image/gif' },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Image host returned HTTP ${response.status}.`);
  }

  const contentType = (response.headers.get('content-type') ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    await response.body?.cancel();
    throw new Error('Ảnh phải có định dạng JPEG, PNG, WebP hoặc GIF.');
  }

  const bytes = await readLimitedBody(response, MAX_IMAGE_BYTES);
  return `data:${contentType};base64,${Buffer.from(bytes).toString('base64')}`;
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

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  const { url: rawUrl } = payload as { url?: unknown };
  if (typeof rawUrl !== 'string' || rawUrl.length > 2_000) {
    return NextResponse.json(
      { error: 'Vui lòng dán liên kết Threads hợp lệ.' },
      { status: 400 }
    );
  }

  let threadsUrl: URL;
  try {
    threadsUrl = validateThreadsUrl(rawUrl.trim());
  } catch {
    return NextResponse.json(
      { error: 'Vui lòng dùng liên kết HTTPS từ threads.net hoặc threads.com.' },
      { status: 400 }
    );
  }

  let metadata = { title: '', description: '', image: '', avatar: '' };
  try {
    metadata = await getThreadsMetadata(threadsUrl);
  } catch (error) {
    console.warn('Could not read Threads metadata directly:', error);
  }

  if (!metadata.description) {
    try {
      const fallback = await getMicrolinkMetadata(threadsUrl);
      metadata = {
        title: metadata.title || fallback.title,
        description: metadata.description || fallback.description,
        image: metadata.image || fallback.image,
        avatar: metadata.avatar || fallback.avatar,
      };
    } catch (error) {
      console.warn('Microlink metadata fallback failed:', error);
    }
  }

  const content = (metadata.description || metadata.title).trim();
  if (!content) {
    return NextResponse.json(
      {
        error:
          'Không đọc được nội dung. Bài viết có thể ở chế độ riêng tư hoặc bị chặn; bạn có thể nhập nội dung thủ công.',
      },
      { status: 422 }
    );
  }
  if (content.length > 5_000) {
    return NextResponse.json(
      { error: 'Bài viết quá dài để tạo giọng đọc. Hãy rút gọn nội dung còn tối đa 5.000 ký tự.' },
      { status: 413 }
    );
  }

  const titleMatch = metadata.title.match(/^(.+?)\s*\(@([a-zA-Z0-9._]+)\)/);
  const usernameMatch = threadsUrl.pathname.match(/\/@([a-zA-Z0-9._]+)/);
  const username = titleMatch?.[2] ?? usernameMatch?.[1] ?? 'threads.user';
  const authorName = (titleMatch?.[1]?.trim() ?? username).slice(0, 100);

  const [imageResult, avatarResult] = await Promise.allSettled([
    imageUrlToBase64(metadata.image),
    imageUrlToBase64(metadata.avatar),
  ]);
  const imageBase64 = imageResult.status === 'fulfilled' ? imageResult.value : null;
  const avatarBase64 = avatarResult.status === 'fulfilled' ? avatarResult.value : null;
  const imageWarning = [imageResult, avatarResult].some(
    (result) => result.status === 'rejected'
  );

  return NextResponse.json({
    authorName,
    username: username.slice(0, 40),
    content,
    imageBase64,
    avatarBase64,
    imageWarning,
  });
}
