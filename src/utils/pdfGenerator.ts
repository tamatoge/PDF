import { PDFDocument } from 'pdf-lib';
import { PageItem, DownloadProgress, QualityMode, ScribdFont } from '../types';
import { ensureScribdStylesInjected, renderHybridPageToJpeg } from './scribdHtmlRenderer';

export interface GeneratePdfOptions {
  pages: PageItem[];
  title: string;
  docType?: 'image' | 'hybrid' | 'slideshare';
  fonts?: ScribdFont[];
  fontCssUrls?: string[];
  startPage?: number;
  endPage?: number;
  qualityMode?: QualityMode;
  onProgress?: (progress: DownloadProgress) => void;
  signal?: AbortSignal;
}

/**
 * Fetch image array buffer with automatic fallback to local server proxy
 * and SlideShare resolution fallback (-2048 -> -1024 -> -638)
 */
async function fetchImageBytes(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const candidates = [url];
  if (url.includes('slidesharecdn.com') && url.includes('-2048.jpg')) {
    candidates.push(url.replace('-2048.jpg', '-1024.jpg'));
    candidates.push(url.replace('-2048.jpg', '-638.jpg'));
  }

  for (const candidate of candidates) {
    const proxyUrl = `/api/scribd/proxy-image?url=${encodeURIComponent(candidate)}`;
    const proxyRes = await fetch(proxyUrl, { signal });
    if (proxyRes.ok) {
      return await proxyRes.arrayBuffer();
    }
  }

  throw new Error(`画像の取得に失敗しました (${url})`);
}

function isPngBuffer(buf: Uint8Array): boolean {
  return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
}

/**
 * Client-side browser high-DPI contrast and sharpness enhancement
 */
async function enhanceImage(
  imageBytes: ArrayBuffer,
  qualityMode: QualityMode,
  isLargeBatch: boolean = false
): Promise<{ bytes: Uint8Array; isPng: boolean }> {
  const rawUint8 = new Uint8Array(imageBytes);
  const rawIsPng = isPngBuffer(rawUint8);

  if (qualityMode === 'original' || qualityMode === 'standard') {
    return { bytes: rawUint8, isPng: rawIsPng };
  }

  return new Promise(resolve => {
    const blob = new Blob([imageBytes], { type: rawIsPng ? 'image/png' : 'image/jpeg' });
    const imgUrl = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      try {
        const baseScale = qualityMode === 'super' ? (isLargeBatch ? 1.5 : 2) : 1.5;
        const maxScale = img.naturalWidth >= 1600 ? 1.15 : baseScale;
        const targetWidth = Math.round(img.naturalWidth * maxScale);
        const targetHeight = Math.round(img.naturalHeight * maxScale);

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: !isLargeBatch });

        if (!ctx) {
          URL.revokeObjectURL(imgUrl);
          return resolve({ bytes: rawUint8, isPng: rawIsPng });
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.filter =
          qualityMode === 'super'
            ? 'contrast(124%) brightness(103%) saturate(108%)'
            : 'contrast(118%) brightness(102%) saturate(106%)';
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        if (qualityMode === 'super' && !isLargeBatch) {
          const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;

            if (lum > 224) {
              data[i] = 255;
              data[i + 1] = 255;
              data[i + 2] = 255;
            } else if (lum < 90) {
              data[i] = Math.max(0, r * 0.72);
              data[i + 1] = Math.max(0, g * 0.72);
              data[i + 2] = Math.max(0, b * 0.72);
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }

        canvas.toBlob(
          async enhancedBlob => {
            URL.revokeObjectURL(imgUrl);
            if (!enhancedBlob) {
              return resolve({ bytes: rawUint8, isPng: rawIsPng });
            }
            const buf = await enhancedBlob.arrayBuffer();
            resolve({ bytes: new Uint8Array(buf), isPng: false });
          },
          'image/jpeg',
          isLargeBatch ? 0.88 : 0.94
        );
      } catch {
        URL.revokeObjectURL(imgUrl);
        resolve({ bytes: rawUint8, isPng: rawIsPng });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      resolve({ bytes: rawUint8, isPng: rawIsPng });
    };

    img.src = imgUrl;
  });
}

/**
 * Client-side PDF generator supporting both Image-based and Hybrid Text/HTML Scribd documents
 */
export async function generateAndDownloadPdf({
  pages,
  title,
  docType = 'image',
  fonts = [],
  fontCssUrls = [],
  startPage = 1,
  endPage,
  qualityMode = 'super',
  onProgress,
  signal
}: GeneratePdfOptions): Promise<Blob> {
  const start = Math.max(1, startPage);
  const end = Math.min(pages.length, endPage || pages.length);
  const selectedPages = pages.filter(p => p.pageNum >= start && p.pageNum <= end);

  if (selectedPages.length === 0) {
    throw new Error('指定されたページ範囲が無効です。');
  }

  const total = selectedPages.length;

  onProgress?.({
    status: 'downloading',
    currentPage: 0,
    totalPages: total,
    percent: 0,
    message: `高画質PDFの生成準備中... (全${total}ページ・${
      docType === 'hybrid'
        ? 'テキスト＋図版ハイブリッド描画'
        : qualityMode === 'super'
        ? '超高精細2倍補正'
        : qualityMode === 'enhanced'
        ? 'くっきり補正'
        : '非圧縮原本'
    })`
  });

  if (docType === 'hybrid') {
    await ensureScribdStylesInjected(fonts, fontCssUrls);
  }

  const pdfDoc = await PDFDocument.create();
  const isLargeBatch = total > 80;

  // Hybrid DOM rendering runs sequentially to keep browser responsive; image docs batch 3-4
  const batchSize = docType === 'hybrid' ? 1 : qualityMode === 'super' && !isLargeBatch ? 2 : 4;
  let lastErrorMsg = '';

  for (let i = 0; i < selectedPages.length; i += batchSize) {
    if (signal?.aborted) {
      throw new Error('キャンセルされました');
    }

    const batch = selectedPages.slice(i, i + batchSize);

    await Promise.all(
      batch.map(async (page, batchIndex) => {
        const pageIdx = i + batchIndex + 1;
        try {
          let finalBytes: Uint8Array | null = null;
          let isPng = false;

          const shouldRenderHtml =
            docType === 'hybrid' &&
            (page.hasTextLayer !== false || !page.imageUrl) &&
            (page.htmlContent || page.jsonpUrl);

          if (shouldRenderHtml) {
            try {
              finalBytes = await renderHybridPageToJpeg(page, fonts, qualityMode, signal, fontCssUrls);
            } catch (htmlErr: any) {
              if (signal?.aborted) throw htmlErr;
              console.warn(`Hybrid HTML render failed on p.${page.pageNum}, attempting image fallback:`, htmlErr.message);
              lastErrorMsg = htmlErr.message || lastErrorMsg;
              if (page.imageUrl) {
                const rawBytes = await fetchImageBytes(page.imageUrl, signal);
                const enhanced = await enhanceImage(rawBytes, qualityMode, isLargeBatch);
                finalBytes = enhanced.bytes;
                isPng = enhanced.isPng;
              } else {
                throw htmlErr;
              }
            }
          } else {
            const targetUrl =
              page.imageUrl.includes('scribdassets.com') && !page.imageUrl.includes('quality=')
                ? `${page.imageUrl.split('?')[0]}?quality=100`
                : page.imageUrl;

            const rawBytes = await fetchImageBytes(targetUrl, signal);
            const enhanced = await enhanceImage(rawBytes, qualityMode, isLargeBatch);
            finalBytes = enhanced.bytes;
            isPng = enhanced.isPng;
          }

          if (!finalBytes || finalBytes.length === 0) {
            throw new Error(`ページ ${page.pageNum} の画像データが空です`);
          }

          const embedded = isPng
            ? await pdfDoc.embedPng(finalBytes)
            : await pdfDoc.embedJpg(finalBytes);

          const pageW = page.width || embedded.width;
          const pageH = page.height || embedded.height;

          const pdfPage = pdfDoc.addPage([pageW, pageH]);
          pdfPage.drawImage(embedded, {
            x: 0,
            y: 0,
            width: pageW,
            height: pageH
          });
        } catch (pageErr: any) {
          if (signal?.aborted) throw pageErr;
          lastErrorMsg = pageErr.message || lastErrorMsg;
          console.warn(`Warning: failed to embed page ${page.pageNum}:`, pageErr.message);
        }

        const percent = Math.min(95, Math.round((pageIdx / total) * 90));
        onProgress?.({
          status: 'downloading',
          currentPage: pageIdx,
          totalPages: total,
          percent,
          message: `${
            docType === 'hybrid' ? 'テキスト・図版レンダリング中' : '高画質スキャン取得・補正中'
          }: ${page.pageNum} / ${end} (${percent}%)`
        });
      })
    );

    await new Promise(r => setTimeout(r, 15));
  }

  if (signal?.aborted) {
    throw new Error('キャンセルされました');
  }

  if (pdfDoc.getPageCount() === 0) {
    throw new Error(
      `PDFページを生成できませんでした。(${lastErrorMsg || 'ページ画像の取得または描画に失敗しました'})`
    );
  }

  onProgress?.({
    status: 'compiling',
    currentPage: total,
    totalPages: total,
    percent: 96,
    message: 'PDFファイルを構築・最適化中...'
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });

  const modeSuffix =
    docType === 'hybrid'
      ? '_高精細'
      : qualityMode === 'super'
      ? '_超高精細'
      : qualityMode === 'enhanced'
      ? '_くっきり'
      : '_原本';
  const filename = `${title.replace(/[\/\\:*?"<>|]/g, '_')}${modeSuffix}_p${start}-${end}.pdf`;
  const downloadUrl = URL.createObjectURL(blob);

  // Upload generated PDF in 8MB chunks so top-level <a target="_blank"> works even inside sandboxed iframes
  let serverDownloadUrl: string | undefined;
  let serverViewUrl: string | undefined;
  try {
    onProgress?.({
      status: 'compiling',
      currentPage: total,
      totalPages: total,
      percent: 98,
      message: '保存用リンクを準備中...'
    });
    const chunkSize = 8 * 1024 * 1024;
    let token = '';
    for (let offset = 0; offset < pdfBytes.length; offset += chunkSize) {
      if (signal?.aborted) break;
      const slice = pdfBytes.slice(offset, Math.min(offset + chunkSize, pdfBytes.length));
      const append = offset > 0 ? '1' : '0';
      const qs = new URLSearchParams({ filename, append });
      if (token) qs.set('token', token);
      const upRes = await fetch(`/api/scribd/upload-pdf-chunk?${qs.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: slice,
        signal
      });
      if (!upRes.ok) break;
      const upJson = await upRes.json();
      if (!upJson.success) break;
      token = upJson.token;
      serverDownloadUrl = upJson.downloadUrl;
      serverViewUrl = upJson.viewUrl;
    }
  } catch {
    // Non-fatal: local blob URL still works in standalone browser tabs
  }

  try {
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    // Manual save buttons in modal handle iframe / Safari cases
  }

  onProgress?.({
    status: 'completed',
    currentPage: total,
    totalPages: total,
    percent: 100,
    message: `全${pdfDoc.getPageCount()}ページのPDF生成が完了しました！下のボタンから保存または開くことができます。`,
    downloadUrl,
    serverDownloadUrl,
    serverViewUrl,
    filename,
    fileSizeBytes: blob.size
  });

  return blob;
}

/**
 * Direct server-side PDF preparation returning GET download & view URLs
 */
export async function prepareServerPdfDownload(
  pages: PageItem[],
  title: string,
  startPage: number,
  endPage: number
): Promise<{
  downloadUrl: string;
  viewUrl: string;
  filename: string;
  fileSizeBytes?: number;
}> {
  const res = await fetch('/api/scribd/prepare-download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title,
      pages,
      startPage,
      endPage
    })
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'サーバーPDFダウンロードの準備に失敗しました');
  }

  try {
    const a = document.createElement('a');
    a.href = data.downloadUrl;
    a.download = data.filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    // Manual buttons in modal handle sandboxed iframe download
  }

  return {
    downloadUrl: data.downloadUrl,
    viewUrl: data.viewUrl,
    filename: data.filename,
    fileSizeBytes: data.fileSizeBytes
  };
}
