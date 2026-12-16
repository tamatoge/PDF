import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import https from 'https';
import http from 'http';
import zlib from 'zlib';
import { PDFDocument } from 'pdf-lib';
import fs from 'fs';
import os from 'os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Helper to fetch content via HTTPS with specific User-Agent and redirect handling
function fetchUrl(url: string, userAgent: string = 'WhatsApp/2.21.12.21', depth: number = 0): Promise<string> {
  if (depth > 5) return Promise.reject(new Error('Too many redirects'));
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'http:' ? http : https;
    const req = mod.get(url, {
      headers: {
        'User-Agent': userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
        'Accept-Encoding': 'gzip, deflate'
      }
    }, res => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const nextUrl = new URL(res.headers.location, url).toString();
        return fetchUrl(nextUrl, userAgent, depth + 1).then(resolve).catch(reject);
      }
      const chunks: Buffer[] = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        const enc = res.headers['content-encoding'];
        try {
          if (enc === 'gzip' || (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b)) {
            return resolve(zlib.gunzipSync(buf).toString('utf8'));
          }
          if (enc === 'deflate') {
            return resolve(zlib.inflateSync(buf).toString('utf8'));
          }
        } catch {
          // Fallback to raw utf8
        }
        resolve(buf.toString('utf8'));
      });
    });
    req.on('error', reject);
    req.setTimeout(20000, () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });
  });
}

// Helper to fetch binary buffer (with gzip decompression support for jsonp)
function fetchBinary(url: string, depth: number = 0): Promise<{ buffer: Buffer; contentType: string }> {
  if (depth > 5) return Promise.reject(new Error('Too many redirects'));
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const mod = parsed.protocol === 'http:' ? http : https;
    const req = mod.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    }, res => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const nextUrl = new URL(res.headers.location, url).toString();
        return fetchBinary(nextUrl, depth + 1).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`Failed to fetch asset: HTTP ${res.statusCode}`));
      }
      const chunks: Buffer[] = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        const enc = res.headers['content-encoding'];
        let finalBuf = raw;
        try {
          if (enc === 'gzip' || (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b)) {
            finalBuf = zlib.gunzipSync(raw);
          } else if (enc === 'deflate') {
            finalBuf = zlib.inflateSync(raw);
          }
        } catch {
          finalBuf = raw;
        }
        resolve({
          buffer: finalBuf,
          contentType: (res.headers['content-type'] as string) || 'application/octet-stream'
        });
      });
    });
    req.on('error', reject);
    req.setTimeout(20000, () => {
      req.destroy();
      reject(new Error('Asset fetch timeout'));
    });
  });
}

function isAllowedAssetHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    return (
      host.endsWith('scribdassets.com') ||
      host.endsWith('scribd.com') ||
      host.endsWith('slidesharecdn.com') ||
      host.endsWith('slideshare.net')
    );
  } catch {
    return false;
  }
}

function normalizeImageUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  let fixed = rawUrl.trim().replace(/^http:\/\/html\.scribd\.com/i, 'https://html.scribdassets.com');
  if (fixed.startsWith('//')) fixed = 'https:' + fixed;
  if (fixed.includes('scribdassets.com') && !fixed.includes('quality=')) {
    fixed = fixed.includes('?') ? `${fixed}&quality=100` : `${fixed}?quality=100`;
  }
  return fixed;
}

// Rewrite <img ... orig="..."> or <img ... src="..."> inside Scribd page HTML to proxied URLs
function rewritePageHtmlImages(html: string): string {
  return html
    .replace(/\sorig=(["'])([^"']+)\1/gi, (_m, _q, url) => {
      const normalized = normalizeImageUrl(url);
      const proxied = `/api/scribd/proxy-image?url=${encodeURIComponent(normalized)}`;
      return ` src="${proxied}" crossorigin="anonymous"`;
    })
    .replace(/\ssrc=(["'])(https?:\/\/[^"']+)\1/gi, (_m, _q, url) => {
      if (!isAllowedAssetHost(url)) return ` src="${url}"`;
      const normalized = normalizeImageUrl(url);
      const proxied = `/api/scribd/proxy-image?url=${encodeURIComponent(normalized)}`;
      return ` src="${proxied}" crossorigin="anonymous"`;
    });
}

// Extract Scribd JSONP callback payload string
function extractJsonpHtml(jsonpBody: string): string {
  const start = jsonpBody.indexOf('(["');
  const end = jsonpBody.lastIndexOf('"]);');
  if (start !== -1 && end !== -1 && end > start) {
    try {
      const arrayJson = jsonpBody.slice(start + 1, end + 2);
      const arr = JSON.parse(arrayJson);
      if (Array.isArray(arr) && typeof arr[0] === 'string') {
        return arr[0];
      }
    } catch {
      // Fallback regex
    }
  }
  const match = jsonpBody.match(/window\.page\d+_callback\(\s*(\[[\s\S]*?\])\s*\)/);
  if (match) {
    try {
      const arr = JSON.parse(match[1]);
      if (Array.isArray(arr) && typeof arr[0] === 'string') {
        return arr[0];
      }
    } catch {
      // ignore
    }
  }
  return jsonpBody;
}

type TargetParseResult =
  | { provider: 'scribd'; id: string; originalUrl: string }
  | { provider: 'slideshare'; url: string }
  | null;

function parseTargetInput(input: string): TargetParseResult {
  const clean = input.trim();
  if (!clean) return null;

  // SlideShare URL
  if (/slideshare\.net/i.test(clean)) {
    const url = clean.startsWith('http') ? clean : `https://${clean}`;
    return { provider: 'slideshare', url };
  }

  // Scribd URL patterns (www, ja, es, pt, m, etc.)
  const scribdMatch =
    clean.match(/scribd\.com\/(?:document|doc|presentation|embeds|read|mobile\/documents)\/(\d{4,12})/i) ||
    clean.match(/\/(?:document|doc|presentation|embeds|read)\/(\d{4,12})\b/i);
  if (scribdMatch) {
    return {
      provider: 'scribd',
      id: scribdMatch[1],
      originalUrl: clean.startsWith('http') ? clean : `https://www.scribd.com/document/${scribdMatch[1]}/`
    };
  }

  // Bare numeric Scribd ID
  if (/^\d{4,12}$/.test(clean)) {
    return {
      provider: 'scribd',
      id: clean,
      originalUrl: `https://www.scribd.com/document/${clean}/`
    };
  }

  // Fallback generic Scribd URL with digits in path
  if (/scribd\.com/i.test(clean)) {
    const anyDigits = clean.match(/\/(\d{5,12})\b/);
    if (anyDigits) {
      return {
        provider: 'scribd',
        id: anyDigits[1],
        originalUrl: clean.startsWith('http') ? clean : `https://${clean}`
      };
    }
  }

  return null;
}

// Extract inline outer_page_N HTML from Scribd embed HTML
function extractInlinePageHtml(embedHtml: string, pageNum: number): string | null {
  const marker = `id="outer_page_${pageNum}"`;
  const idx = embedHtml.indexOf(marker);
  if (idx === -1) return null;
  const scriptIdx = embedHtml.indexOf('<script', idx);
  if (scriptIdx === -1) return null;
  const block = embedHtml.slice(idx, scriptIdx);
  const newPageStart = block.indexOf('<div class="newpage"');
  if (newPageStart === -1) return null;
  const btlIdx = block.indexOf('<div class="b_tl"');
  const endIdx = btlIdx !== -1 ? btlIdx : block.lastIndexOf('</div>');
  if (endIdx <= newPageStart) return null;
  return block.slice(newPageStart, endIdx).trim();
}

// API: Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API: Proxy image
app.get('/api/scribd/proxy-image', async (req, res) => {
  const imageUrl = req.query.url as string;
  const asDownload = req.query.download === '1';
  const rawFilename = (req.query.filename as string) || 'page.jpg';
  if (!imageUrl || !isAllowedAssetHost(imageUrl)) {
    return res.status(400).send('Invalid or unauthorized image URL');
  }

  try {
    const { buffer, contentType } = await fetchBinary(imageUrl);
    res.setHeader('Content-Type', contentType.startsWith('image/') ? contentType : 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (asDownload) {
      const safeFilename = encodeURIComponent(rawFilename);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`);
    }
    res.send(buffer);
  } catch (err: any) {
    console.error('Proxy image error:', err.message);
    res.status(502).send('Error loading image');
  }
});

// API: Proxy font or generic asset (woff2, ttf, etc.)
app.get('/api/scribd/proxy-asset', async (req, res) => {
  const assetUrl = req.query.url as string;
  if (!assetUrl || !isAllowedAssetHost(assetUrl)) {
    return res.status(400).send('Invalid or unauthorized asset URL');
  }

  try {
    const { buffer, contentType } = await fetchBinary(assetUrl);
    let mime = contentType;
    if (assetUrl.endsWith('.woff2')) mime = 'font/woff2';
    else if (assetUrl.endsWith('.woff')) mime = 'font/woff';
    else if (assetUrl.endsWith('.ttf')) mime = 'font/ttf';
    else if (assetUrl.endsWith('.css')) mime = 'text/css; charset=utf-8';

    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(buffer);
  } catch (err: any) {
    console.error('Proxy asset error:', err.message);
    res.status(502).send('Error loading asset');
  }
});

// API: Fetch and decode a Scribd page JSONP into clean HTML
app.get('/api/scribd/page-html', async (req, res) => {
  const jsonpUrl = req.query.url as string;
  if (!jsonpUrl || !isAllowedAssetHost(jsonpUrl)) {
    return res.status(400).json({ error: 'Invalid or unauthorized page URL' });
  }

  try {
    const { buffer } = await fetchBinary(jsonpUrl);
    const rawHtml = extractJsonpHtml(buffer.toString('utf8'));
    const cleanHtml = rewritePageHtmlImages(rawHtml);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.json({ success: true, html: cleanHtml });
  } catch (err: any) {
    console.error('Page HTML error:', err.message);
    res.status(502).json({ error: 'ページHTMLの取得に失敗しました: ' + err.message });
  }
});

// Extract SlideShare presentation
async function extractSlideShare(targetUrl: string) {
  const html = await fetchUrl(targetUrl, 'WhatsApp/2.21.12.21');
  const nextDataMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  let title = 'SlideShare Presentation';
  let totalSlides = 0;
  let slideWidth = 1024;
  let slideHeight = 768;
  let docId = targetUrl.match(/(\d{5,12})(?:\/|\?|$)/)?.[1] || String(Date.now());

  if (nextDataMatch) {
    try {
      const nextData = JSON.parse(nextDataMatch[1]);
      const ss = nextData?.props?.pageProps?.slideshow;
      if (ss) {
        title = ss.title || title;
        totalSlides = ss.totalSlides || 0;
        if (ss.id) docId = String(ss.id);
        if (ss.slideDimensions?.width && ss.slideDimensions?.height) {
          slideWidth = ss.slideDimensions.width;
          slideHeight = ss.slideDimensions.height;
        }
      }
    } catch {
      // ignore JSON parse error
    }
  }

  if (title === 'SlideShare Presentation') {
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
      || html.match(/<title>([^<]+)<\/title>/i);
    if (ogTitle) {
      title = ogTitle[1].replace(/\s*\|\s*PPT.*$/i, '').replace(/\s*\|\s*SlideShare.*$/i, '').trim();
    }
  }

  // Extract slide image URLs
  const imgMatches = html.match(/https:\/\/image\.slidesharecdn\.com\/[a-zA-Z0-9\-_]+\/\d+\/[a-zA-Z0-9\-_]+-\d+-\d+\.(?:jpg|png|webp)/gi) || [];
  const slideMap = new Map<number, string>();

  for (const imgUrl of imgMatches) {
    const m = imgUrl.match(/^(https:\/\/image\.slidesharecdn\.com\/[^/]+)\/(\d+)\/(.+)-(\d+)-(\d+)\.(jpg|png|webp)$/i);
    if (m) {
      const slideNum = parseInt(m[4], 10);
      const resWidth = parseInt(m[5], 10);
      const highResUrl = `${m[1]}/75/${m[3]}-${slideNum}-2048.jpg`;
      const existing = slideMap.get(slideNum);
      if (!existing || resWidth >= 1024) {
        slideMap.set(slideNum, highResUrl);
      }
    }
  }

  // If slideMap has at least slide 1, synthesize missing indices if totalSlides is known
  const pages: Array<{ pageNum: number; width: number; height: number; imageUrl: string }> = [];
  if (slideMap.size > 0) {
    const firstEntry = slideMap.get(1) || Array.from(slideMap.values())[0];
    const templateMatch = firstEntry.match(/^(https:\/\/image\.slidesharecdn\.com\/[^/]+\/\d+\/.+)-(\d+)-(\d+)\.jpg$/i);
    const count = Math.max(totalSlides, Math.max(...Array.from(slideMap.keys())));
    for (let i = 1; i <= count; i++) {
      let url = slideMap.get(i);
      if (!url && templateMatch) {
        url = `${templateMatch[1]}-${i}-2048.jpg`;
      }
      if (url) {
        pages.push({ pageNum: i, width: slideWidth, height: slideHeight, imageUrl: url });
      }
    }
  }

  if (pages.length === 0) {
    throw new Error('SlideShareからスライド画像を抽出できませんでした。URLが公開スライドかご確認ください。');
  }

  return {
    success: true,
    id: docId,
    title,
    pageCount: pages.length,
    totalPages: pages.length,
    originalUrl: targetUrl,
    source: 'SlideShare',
    docType: 'slideshare' as const,
    pages
  };
}

// API: Extract document info & page asset URLs (Scribd & SlideShare)
app.post('/api/scribd/extract', async (req, res) => {
  const { url, documentId } = req.body;
  const rawInput = documentId ? String(documentId) : String(url || '');
  const parsed = parseTargetInput(rawInput);

  if (!parsed) {
    return res.status(400).json({
      error: '有効なScribd URL（またはドキュメントID）、もしくはSlideShare URLを入力してください。'
    });
  }

  try {
    // Handle SlideShare
    if (parsed.provider === 'slideshare') {
      const result = await extractSlideShare(parsed.url);
      return res.json(result);
    }

    const targetId = parsed.id;

    // Fast path for bundled 870168382
    const bundledPath = path.join(__dirname, 'src', 'data', 'blueChartDoc.json');
    if (targetId === '870168382' && fs.existsSync(bundledPath)) {
      const data = JSON.parse(fs.readFileSync(bundledPath, 'utf8'));
      return res.json({
        success: true,
        ...data,
        docType: 'image'
      });
    }

    // Extract live from Scribd Embed
    const embedUrl = `https://www.scribd.com/embeds/${targetId}/content`;
    const embedHtml = await fetchUrl(embedUrl, 'WhatsApp/2.21.12.21');

    // Extract assetPrefix & fontAggregatorHost
    const prefixMatch = embedHtml.match(/docManager\.assetPrefix\s*=\s*["']([^"']+)["']/);
    const assetPrefix = prefixMatch ? prefixMatch[1] : '';
    const fontHostMatch = embedHtml.match(/docManager\.fontAggregatorHosts\s*=\s*\[\s*["']([^"']+)["']/);
    const fontHost = fontHostMatch ? fontHostMatch[1] : 'https://html.scribdassets.com';

    // Check whether document uses individual WOFF2 files or aggregated ttfs.css bundles
    const hasWoffFonts = !/hasWoffFonts:\s*false/i.test(embedHtml);

    // Extract fonts via docManager.addFont(id, shortstyle, family, fallback, weight, style)
    const fontRegex = /docManager\.addFont\(\s*(\d+)\s*,\s*["']([^"']*)["']\s*,\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']\s*\)/g;
    let fonts: Array<{
      id: number;
      shortstyle: string;
      family: string;
      fallback: string;
      weight: string;
      style: string;
      url: string;
    }> = [];
    const seenFontIds = new Set<number>();
    let fMatch;
    while ((fMatch = fontRegex.exec(embedHtml)) !== null) {
      const id = parseInt(fMatch[1], 10);
      if (seenFontIds.has(id)) continue;
      seenFontIds.add(id);
      const paddedId = String(id).padStart(4, '0');
      const rawFontUrl = hasWoffFonts && assetPrefix ? `${fontHost}/${assetPrefix}/fonts/${paddedId}.woff2` : '';
      fonts.push({
        id,
        shortstyle: fMatch[2],
        family: fMatch[3],
        fallback: fMatch[4],
        weight: fMatch[5],
        style: fMatch[6],
        url: rawFontUrl ? `/api/scribd/proxy-asset?url=${encodeURIComponent(rawFontUrl)}` : ''
      });
    }

    // Build chunked ttfs.css URLs for legacy docs where hasWoffFonts is false
    let fontCssUrls: string[] = [];
    if (!hasWoffFonts && fonts.length > 0 && assetPrefix) {
      const sortedKeys = fonts.map(f => `${f.shortstyle}${f.id}`).sort();
      for (let i = 0; i < sortedKeys.length; i += 40) {
        const chunk = sortedKeys.slice(i, i + 40).join(',');
        const rawCssUrl = `${fontHost}/${assetPrefix}/${chunk}/12/ttfs.css`;
        fontCssUrls.push(`/api/scribd/proxy-asset?url=${encodeURIComponent(rawCssUrl)}`);
      }
    }

    // Pre-scan direct images inside embedHtml for pages 1-3
    const directImages: Record<number, string> = {};
    const imgMatches = embedHtml.match(/https?:\/\/[^\s\"'>]+(?:images\/\d+-[a-z0-9]+\.(?:jpg|jpeg|png))/gi) || [];
    for (const imgUrl of imgMatches) {
      const pMatch = imgUrl.match(/images\/(\d+)-/);
      if (pMatch) {
        directImages[parseInt(pMatch[1], 10)] = normalizeImageUrl(imgUrl);
      }
    }

    // Detect OCR-only invisible/PUA text overlays on scanned image PDFs (e.g. Z-Library / OCR scans)
    let inlineOcrOnlyCount = 0;
    let inlineRealTextCount = 0;
    for (const pNum of [1, 2, 3]) {
      const inline = extractInlinePageHtml(embedHtml, pNum);
      if (inline && inline.includes('text_layer')) {
        const hasPua = /[\uE000-\uF8FF]/.test(inline);
        const hasOpacityMask = /alpha\(opacity=|opacity:\s*0?\.[0-5]/i.test(inline);
        if (hasPua || hasOpacityMask) {
          inlineOcrOnlyCount++;
        } else {
          inlineRealTextCount++;
        }
      }
    }
    const isOcrOverScan =
      fonts.length <= 3 &&
      inlineOcrOnlyCount > 0 &&
      inlineRealTextCount === 0 &&
      Object.keys(directImages).length > 0;

    // Determine document type: if fonts exist OR inline real text_layer exists (and not OCR-only scan), it's hybrid
    const hasTextLayers =
      !isOcrOverScan &&
      (fonts.length > 0 || embedHtml.includes('class=text_layer') || embedHtml.includes('class="text_layer"'));
    let docType: 'image' | 'hybrid' = hasTextLayers ? 'hybrid' : 'image';

    if (isOcrOverScan) {
      fonts = [];
      fontCssUrls = [];
    }

    // Extract pages from docManager.addPage calls
    const regex = /docManager\.addPage\(\s*\{([\s\S]*?)\}\s*\);/g;
    let match;
    const pages: Array<{
      pageNum: number;
      width: number;
      height: number;
      imageUrl: string;
      jsonpUrl?: string;
      htmlContent?: string;
      hasTextLayer?: boolean;
    }> = [];

    while ((match = regex.exec(embedHtml)) !== null) {
      const block = match[1];
      const pageNumMatch = block.match(/pageNum:\s*(\d+)/);
      const widthMatch = block.match(/origWidth:\s*(\d+)/);
      const heightMatch = block.match(/origHeight:\s*(\d+)/);
      const contentUrlMatch = block.match(/contentUrl:\s*["']([^"']+)["']/);
      const pageFontsMatch = block.match(/fonts:\s*\[([^\]]*)\]/);

      const pageNum = pageNumMatch ? parseInt(pageNumMatch[1], 10) : pages.length + 1;
      const width = widthMatch ? parseInt(widthMatch[1], 10) : 902;
      const height = heightMatch ? parseInt(heightMatch[1], 10) : 638;
      const pageHasFonts = Boolean(pageFontsMatch && pageFontsMatch[1].trim().length > 0);
      const jsonpUrl = contentUrlMatch ? contentUrlMatch[1] : undefined;

      let imageUrl = directImages[pageNum] || '';
      if (!imageUrl && jsonpUrl) {
        imageUrl = normalizeImageUrl(jsonpUrl.replace('/pages/', '/images/').replace('.jsonp', '.jpg'));
      }

      // Extract inline HTML for pages 1-3 (or any inline page without contentUrl)
      let htmlContent: string | undefined;
      if (!jsonpUrl && docType === 'hybrid') {
        const inlineHtml = extractInlinePageHtml(embedHtml, pageNum);
        if (inlineHtml) {
          htmlContent = rewritePageHtmlImages(inlineHtml);
          if (!imageUrl) {
            const origImg = inlineHtml.match(/orig=["']([^"']+)["']/i) || inlineHtml.match(/src=["']([^"']+)["']/i);
            if (origImg) {
              imageUrl = normalizeImageUrl(origImg[1]);
            }
          }
        }
      } else if (!jsonpUrl && !imageUrl) {
        const inlineHtml = extractInlinePageHtml(embedHtml, pageNum);
        if (inlineHtml) {
          const origImg = inlineHtml.match(/orig=["']([^"']+)["']/i) || inlineHtml.match(/src=["']([^"']+)["']/i);
          if (origImg) {
            imageUrl = normalizeImageUrl(origImg[1]);
          }
        }
      }

      pages.push({
        pageNum,
        width,
        height,
        imageUrl,
        jsonpUrl: docType === 'hybrid' ? jsonpUrl : undefined,
        htmlContent,
        hasTextLayer:
          docType === 'hybrid' &&
          (pageHasFonts || (htmlContent ? htmlContent.includes('text_layer') : false))
      });
    }

    if (pages.length === 0) {
      return res.status(404).json({
        error: 'このドキュメントのページを抽出できませんでした。非公開・削除済み、または埋め込みが無効化されている可能性があります。'
      });
    }

    // Fetch document title from document landing page
    let title = `Scribd Document ${targetId}`;
    try {
      const docPageHtml = await fetchUrl(`https://www.scribd.com/document/${targetId}/`, 'facebookexternalhit/1.1');
      const ogTitleMatch = docPageHtml.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
      const titleMatch = docPageHtml.match(/<title>([^<]+)<\/title>/i);
      const rawTitle = ogTitleMatch?.[1] || titleMatch?.[1];
      if (rawTitle) {
        title = rawTitle
          .replace(/\s*\|\s*Scribd.*$/i, '')
          .replace(/\s*\|\s*PDF.*$/i, '')
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .trim();
      }
    } catch {
      // Ignore title fetch error
    }

    return res.json({
      success: true,
      id: targetId,
      title,
      pageCount: pages.length,
      totalPages: pages.length,
      originalUrl: parsed.originalUrl,
      source: 'Scribd',
      docType,
      assetPrefix,
      fonts,
      fontCssUrls,
      pages
    });
  } catch (err: any) {
    console.error('Extract error:', err);
    res.status(500).json({ error: 'ドキュメント情報の取得に失敗しました: ' + err.message });
  }
});

// Disk-backed store for generated PDFs (reliable in sandboxed iframes, Safari, and mobile browsers)
const PDF_CACHE_DIR = path.join(os.tmpdir(), 'scribd_pdf_cache');
if (!fs.existsSync(PDF_CACHE_DIR)) {
  fs.mkdirSync(PDF_CACHE_DIR, { recursive: true });
}

const cachedPdfFiles = new Map<
  string,
  { filePath: string; filename: string; size: number; createdAt: number }
>();

function cleanupOldCachedPdfs() {
  const now = Date.now();
  for (const [token, entry] of cachedPdfFiles.entries()) {
    if (now - entry.createdAt > 30 * 60 * 1000) {
      cachedPdfFiles.delete(token);
      try {
        if (fs.existsSync(entry.filePath)) fs.unlinkSync(entry.filePath);
      } catch {
        // ignore
      }
    }
  }
}

async function buildServerPdfBuffer(title: string, pages: any[], startPage: number, endPage: number) {
  const start = Math.max(1, parseInt(String(startPage)) || 1);
  const end = Math.min(pages.length, parseInt(String(endPage)) || pages.length);
  const selectedPages = pages.filter((p: any) => p.pageNum >= start && p.pageNum <= end);

  if (selectedPages.length === 0) {
    throw new Error('指定されたページ範囲が無効です。');
  }

  const pdfDoc = await PDFDocument.create();
  const batchSize = 6;
  for (let i = 0; i < selectedPages.length; i += batchSize) {
    const batch = selectedPages.slice(i, i + batchSize);
    const imgBuffers = await Promise.all(
      batch.map(async (page: any) => {
        const candidates = [page.imageUrl];
        if (page.imageUrl?.includes('slidesharecdn.com') && page.imageUrl.includes('-2048.jpg')) {
          candidates.push(page.imageUrl.replace('-2048.jpg', '-1024.jpg'));
          candidates.push(page.imageUrl.replace('-2048.jpg', '-638.jpg'));
        }
        for (const candidate of candidates) {
          if (!candidate || !isAllowedAssetHost(candidate)) continue;
          try {
            const { buffer } = await fetchBinary(candidate);
            if (buffer.length > 0) return buffer;
          } catch {
            // try next candidate
          }
        }
        return null;
      })
    );

    for (let j = 0; j < batch.length; j++) {
      const buf = imgBuffers[j];
      if (buf) {
        try {
          const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50;
          const embedded = isPng ? await pdfDoc.embedPng(buf) : await pdfDoc.embedJpg(buf);
          const pdfPage = pdfDoc.addPage([embedded.width, embedded.height]);
          pdfPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: embedded.width,
            height: embedded.height
          });
        } catch (embedErr) {
          console.error(`Error embedding page ${batch[j].pageNum}:`, embedErr);
        }
      }
    }
  }

  if (pdfDoc.getPageCount() === 0) {
    throw new Error('PDFにページを追加できませんでした。');
  }

  const pdfBytes = await pdfDoc.save();
  const filename = `${String(title).replace(/[\/\\:*?"<>|]/g, '_')}_p${start}-${end}.pdf`;
  return { pdfBytes, filename };
}

// Upload client-generated PDF in chunks (<16MB per request for Cloud Run limit compatibility)
app.post(
  '/api/scribd/upload-pdf-chunk',
  express.raw({ type: 'application/octet-stream', limit: '16mb' }),
  (req, res) => {
    cleanupOldCachedPdfs();
    const rawToken = (req.query.token as string) || '';
    const isAppend = req.query.append === '1';
    const rawFilename = (req.query.filename as string) || 'document.pdf';
    const safeFilename = rawFilename.replace(/[\/\\:*?"<>|]/g, '_');

    const chunk = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    if (!chunk.length) {
      return res.status(400).json({ error: 'Empty PDF chunk' });
    }

    const token =
      rawToken && /^[a-z0-9\-]+$/i.test(rawToken)
        ? rawToken
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const filePath = path.join(PDF_CACHE_DIR, `${token}.pdf`);

    try {
      if (isAppend && fs.existsSync(filePath)) {
        fs.appendFileSync(filePath, chunk);
      } else {
        fs.writeFileSync(filePath, chunk);
      }
      const stat = fs.statSync(filePath);
      cachedPdfFiles.set(token, {
        filePath,
        filename: safeFilename,
        size: stat.size,
        createdAt: Date.now()
      });
      res.json({
        success: true,
        token,
        size: stat.size,
        downloadUrl: `/api/scribd/download-pdf-file?token=${encodeURIComponent(token)}`,
        viewUrl: `/api/scribd/download-pdf-file?token=${encodeURIComponent(token)}&inline=1`
      });
    } catch (err: any) {
      console.error('Upload PDF chunk error:', err);
      res.status(500).json({ error: err.message });
    }
  }
);

app.post('/api/scribd/prepare-download', async (req, res) => {
  cleanupOldCachedPdfs();
  const { title = 'Document', pages, startPage = 1, endPage } = req.body;
  if (!Array.isArray(pages) || pages.length === 0) {
    return res.status(400).json({ error: 'ページデータが指定されていません。' });
  }

  try {
    const start = Math.max(1, parseInt(String(startPage)) || 1);
    const end = Math.min(pages.length, parseInt(String(endPage)) || pages.length);
    const { pdfBytes, filename } = await buildServerPdfBuffer(title, pages, start, end);

    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const filePath = path.join(PDF_CACHE_DIR, `${token}.pdf`);
    fs.writeFileSync(filePath, Buffer.from(pdfBytes));
    cachedPdfFiles.set(token, {
      filePath,
      filename,
      size: pdfBytes.length,
      createdAt: Date.now()
    });

    res.json({
      success: true,
      downloadUrl: `/api/scribd/download-pdf-file?token=${encodeURIComponent(token)}`,
      viewUrl: `/api/scribd/download-pdf-file?token=${encodeURIComponent(token)}&inline=1`,
      filename,
      fileSizeBytes: pdfBytes.length
    });
  } catch (err: any) {
    console.error('Prepare download error:', err);
    res.status(500).json({ error: 'サーバーPDFの生成に失敗しました: ' + err.message });
  }
});

app.get('/api/scribd/download-pdf-file', (req, res) => {
  const token = req.query.token as string;
  const isInline = req.query.inline === '1';
  const entry = token ? cachedPdfFiles.get(token) : undefined;
  if (!entry || !fs.existsSync(entry.filePath)) {
    return res
      .status(404)
      .send('PDFファイルが見つからないか有効期限切れです。アプリ画面からもう一度PDFを生成してください。');
  }

  const encodedName = encodeURIComponent(entry.filename);
  const disposition = isInline ? 'inline' : 'attachment';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${encodedName}"; filename*=UTF-8''${encodedName}`
  );
  res.setHeader('Content-Length', entry.size);
  fs.createReadStream(entry.filePath).pipe(res);
});

// API: Server-side PDF generation (for image-based docs)
app.post('/api/scribd/download-pdf', async (req, res) => {
  const { title = 'Document', pages, startPage = 1, endPage } = req.body;

  if (!Array.isArray(pages) || pages.length === 0) {
    return res.status(400).json({ error: 'ページデータが指定されていません。' });
  }

  try {
    const { pdfBytes, filename } = await buildServerPdfBuffer(
      title,
      pages,
      parseInt(String(startPage)) || 1,
      parseInt(String(endPage)) || pages.length
    );
    const safeTitle = encodeURIComponent(filename);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}"; filename*=UTF-8''${safeTitle}`);
    res.setHeader('Content-Length', pdfBytes.length);
    res.end(Buffer.from(pdfBytes));
  } catch (err: any) {
    console.error('PDF generation error:', err);
    res.status(500).json({ error: 'PDFの生成中にエラーが発生しました: ' + err.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Server startup error:', err);
  process.exit(1);
});
