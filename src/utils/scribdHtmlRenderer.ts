import { toJpeg } from 'html-to-image';
import { PageItem, ScribdDocument, ScribdFont, QualityMode } from '../types';

const pageHtmlCache = new Map<string, string>();
const fontCssCache = new Map<string, string>();
const fontEmbedCssCache = new Map<string, string>();

const SCRIBD_BASE_CSS = `
.scribd-render-root .newpage { white-space: nowrap; position: relative; top: 0; left: 0; text-rendering: auto; color: #000; background: #fff; overflow: hidden; }
.scribd-render-root .image_layer { width: 0; height: 0; position: absolute; top: 0; left: 0; }
.scribd-render-root .image_layer .absimg { position: absolute; pointer-events: none; border: none; left: 0; }
.scribd-render-root .link_layer, .scribd-render-root .text_layer { width: 0; height: 0; position: absolute; top: 0; left: 0; }
.scribd-render-root .text_layer { transform: scale(.2); transform-origin: top left; }
.scribd-render-root .text_layer div, .scribd-render-root .text_layer span { white-space: nowrap; padding: 0; margin: 0; border: none; line-height: 1; }
.scribd-render-root .text_layer span { height: 1px; }
.scribd-render-root .text_layer span.a, .scribd-render-root .text_layer span.g { position: absolute; border: none; left: 0; }
.scribd-render-root .text_layer span.w { white-space: nowrap; padding: 0; margin: 0; border: none; height: 1px; line-height: 1; display: inline-block; }
.scribd-render-root .text_layer a.ll { position: absolute; display: block; color: inherit; text-decoration: none; }
.scribd-render-root .text_layer span.l { margin: 0; white-space: nowrap; padding: 0; border: none; height: 1px; line-height: 1; display: inline; }
${Array.from({ length: 12 }, (_, i) => i + 1)
  .map(
    n =>
      `.scribd-render-root .text_layer span.l${n}{white-space:nowrap;padding:0;border:none;height:1px;line-height:1;display:inline;margin:0 0 0 -${n}px}`
  )
  .join('\n')}
${Array.from({ length: 12 }, (_, i) => i + 1)
  .map(
    n =>
      `.scribd-render-root .text_layer span.w${n}{width:${n}px;white-space:nowrap;padding:0;margin:0;border:none;height:1px;line-height:1;display:inline-block}`
  )
  .join('\n')}
`;

export async function fetchFontCssUrls(fontCssUrls: string[] = []): Promise<string> {
  if (!fontCssUrls.length) return '';
  const chunks = await Promise.all(
    fontCssUrls.map(async url => {
      const cached = fontCssCache.get(url);
      if (cached !== undefined) return cached;
      try {
        const res = await fetch(url);
        if (!res.ok) return '';
        const text = await res.text();
        fontCssCache.set(url, text);
        return text;
      } catch {
        return '';
      }
    })
  );
  return chunks.join('\n');
}

export function buildFontCssText(fonts: ScribdFont[] = [], extraCss: string = ''): string {
  const fontFaces = fonts
    .filter(f => f.url)
    .map(
      f => `@font-face {
  font-family: '${f.family}';
  src: url('${f.url}') format('woff2');
  font-weight: ${f.weight || 'normal'};
  font-style: ${f.style || 'normal'};
  font-display: swap;
}`
    )
    .join('\n');

  const familyRules = fonts
    .map(
      f =>
        `.scribd-render-root div.${f.family} span { font-family: '${f.family}', ${f.fallback}; font-weight: ${f.weight}; font-style: ${f.style}; }`
    )
    .join('\n');

  return `${SCRIBD_BASE_CSS}\n${extraCss}\n${fontFaces}\n${familyRules}`;
}

export async function ensureScribdStylesInjected(
  fonts: ScribdFont[] = [],
  fontCssUrls: string[] = []
): Promise<void> {
  const extraCss = await fetchFontCssUrls(fontCssUrls);
  const styleId = 'scribd-dynamic-fonts-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = buildFontCssText(fonts, extraCss);
}

export async function fetchPageHtml(page: PageItem, signal?: AbortSignal): Promise<string> {
  if (page.htmlContent) return page.htmlContent;
  if (!page.jsonpUrl) return '';

  const cached = pageHtmlCache.get(page.jsonpUrl);
  if (cached) return cached;

  const res = await fetch(`/api/scribd/page-html?url=${encodeURIComponent(page.jsonpUrl)}`, { signal });
  if (!res.ok) {
    throw new Error(`ページHTMLの読み込みに失敗しました (HTTP ${res.status})`);
  }
  const data = await res.json();
  const html = data.html || '';
  pageHtmlCache.set(page.jsonpUrl, html);
  return html;
}

async function waitForImagesInContainer(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map(
      img =>
        new Promise<void>(resolve => {
          if (img.complete) return resolve();
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 8000);
        })
    )
  );
}

async function arrayBufferToBase64(buf: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Build a pre-inlined fontEmbedCSS string once per document so html-to-image
 * does not re-crawl document.styleSheets or fail if a single woff2 URL 404s.
 */
async function getPreInlinedFontEmbedCss(
  fonts: ScribdFont[] = [],
  fontCssUrls: string[] = []
): Promise<string> {
  const cacheKey = `${fonts.map(f => `${f.id}:${f.url}`).join('|')}__${fontCssUrls.join('|')}`;
  const cached = fontEmbedCssCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const extraCss = await fetchFontCssUrls(fontCssUrls);

  const inlinedFaces = await Promise.all(
    fonts
      .filter(f => f.url)
      .map(async f => {
        try {
          const res = await fetch(f.url);
          if (!res.ok) return '';
          const buf = await res.arrayBuffer();
          const b64 = await arrayBufferToBase64(buf);
          return `@font-face {
  font-family: '${f.family}';
  src: url('data:font/woff2;base64,${b64}') format('woff2');
  font-weight: ${f.weight || 'normal'};
  font-style: ${f.style || 'normal'};
}`;
        } catch {
          return '';
        }
      })
  );

  const familyRules = fonts
    .map(
      f =>
        `.scribd-render-root div.${f.family} span { font-family: '${f.family}', ${f.fallback}; font-weight: ${f.weight}; font-style: ${f.style}; }`
    )
    .join('\n');

  const combined = `${SCRIBD_BASE_CSS}\n${extraCss}\n${inlinedFaces.filter(Boolean).join('\n')}\n${familyRules}`;
  fontEmbedCssCache.set(cacheKey, combined);
  return combined;
}

/**
 * Render a hybrid HTML+Font+Image Scribd page into a high-resolution JPEG buffer
 */
export async function renderHybridPageToJpeg(
  page: PageItem,
  fonts: ScribdFont[] = [],
  qualityMode: QualityMode = 'super',
  signal?: AbortSignal,
  fontCssUrls: string[] = []
): Promise<Uint8Array> {
  await ensureScribdStylesInjected(fonts, fontCssUrls);
  const [html, fontEmbedCSS] = await Promise.all([
    fetchPageHtml(page, signal),
    getPreInlinedFontEmbedCss(fonts, fontCssUrls)
  ]);
  if (!html) {
    throw new Error(`ページ ${page.pageNum} のHTMLコンテンツが空です`);
  }

  // Wait for fonts to finish loading
  try {
    await document.fonts.ready;
  } catch {
    // ignore
  }

  const host = document.createElement('div');
  host.className = 'scribd-render-root';
  host.style.position = 'fixed';
  host.style.left = '0';
  host.style.top = '0';
  host.style.opacity = '0';
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-9999';
  host.style.width = `${page.width || 902}px`;
  host.style.height = `${page.height || 1274}px`;
  host.style.background = '#ffffff';
  host.style.overflow = 'hidden';
  host.innerHTML = html;

  document.body.appendChild(host);

  try {
    await waitForImagesInContainer(host);
    // Allow layout & webfont paint to settle
    await new Promise(r => setTimeout(r, 60));

    const targetEl = (host.querySelector('.newpage') as HTMLElement) || host;
    const pixelRatio = qualityMode === 'super' ? 2 : qualityMode === 'enhanced' ? 1.5 : 1.25;

    const baseOpts = {
      quality: 0.92,
      pixelRatio,
      backgroundColor: '#ffffff',
      width: page.width || 902,
      height: page.height || 1274,
      includeQueryParams: true,
      cacheBust: false,
      imagePlaceholder:
        'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      style: {
        opacity: '1'
      }
    };

    let dataUrl = '';
    try {
      dataUrl = await toJpeg(targetEl, {
        ...baseOpts,
        fontEmbedCSS
      });
    } catch {
      // Fallback: retry without embedded fonts if SVG serialization trips on a font face
      dataUrl = await toJpeg(targetEl, {
        ...baseOpts,
        skipFonts: true
      });
    }

    if (!dataUrl || !dataUrl.includes(',') || dataUrl === 'data:,') {
      throw new Error(`ページ ${page.pageNum} の画像データ生成が空でした`);
    }

    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

/**
 * Native browser Vector PDF Print (preserves selectable text & vector glyphs) via hidden iframe
 */
export async function printHybridPagesToVectorPdf(
  doc: ScribdDocument,
  startPage: number,
  endPage: number,
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const selected = doc.pages.filter(p => p.pageNum >= startPage && p.pageNum <= endPage);
  if (selected.length === 0) return;

  const htmlPages: string[] = [];
  for (let i = 0; i < selected.length; i++) {
    const p = selected[i];
    onProgress?.(i + 1, selected.length);
    if (doc.docType === 'hybrid' && (p.htmlContent || p.jsonpUrl)) {
      const h = await fetchPageHtml(p);
      htmlPages.push(`<div class="print-page" style="width:${p.width}px;height:${p.height}px;">${h}</div>`);
    } else {
      const proxiedImg = `/api/scribd/proxy-image?url=${encodeURIComponent(p.imageUrl)}`;
      htmlPages.push(
        `<div class="print-page" style="width:${p.width}px;height:${p.height}px;"><img src="${proxiedImg}" style="width:100%;height:100%;object-fit:contain;display:block;" /></div>`
      );
    }
  }

  const firstPage = selected[0];
  const extraCss = await fetchFontCssUrls(doc.fontCssUrls || []);
  const css = buildFontCssText(doc.fonts || [], extraCss);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    throw new Error('印刷用フレームを初期化できませんでした');
  }

  iframeDoc.open();
  iframeDoc.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${doc.title} (p.${startPage}-${endPage})</title>
<style>
  @page {
    size: ${firstPage.width}px ${firstPage.height}px;
    margin: 0;
  }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
  }
  .print-page {
    page-break-after: always;
    break-after: page;
    position: relative;
    overflow: hidden;
    background: #fff;
  }
  .print-page:last-child {
    page-break-after: auto;
    break-after: auto;
  }
  ${css}
</style>
</head>
<body class="scribd-render-root">
  ${htmlPages.join('\n')}
</body>
</html>`);
  iframeDoc.close();

  await new Promise<void>(resolve => {
    const waitAll = async () => {
      try {
        if (iframeDoc.fonts) await iframeDoc.fonts.ready;
      } catch {
        // ignore
      }
      const imgs = Array.from(iframeDoc.querySelectorAll('img'));
      await Promise.all(
        imgs.map(
          img =>
            new Promise<void>(r => {
              if (img.complete) return r();
              img.addEventListener('load', () => r(), { once: true });
              img.addEventListener('error', () => r(), { once: true });
              setTimeout(() => r(), 8000);
            })
        )
      );
      setTimeout(resolve, 250);
    };
    if (iframeDoc.readyState === 'complete') {
      waitAll();
    } else {
      iframe.onload = () => waitAll();
    }
  });

  iframe.contentWindow?.focus();
  iframe.contentWindow?.print();

  setTimeout(() => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  }, 60000);
}
