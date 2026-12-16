import React, { useEffect, useState, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { PageItem, ScribdFont } from '../types';
import { ensureScribdStylesInjected, fetchPageHtml } from '../utils/scribdHtmlRenderer';

interface HybridPagePreviewProps {
  page: PageItem;
  fonts?: ScribdFont[];
  fontCssUrls?: string[];
  maxWidth?: number;
  maxHeight?: number;
  filterStyle?: React.CSSProperties;
  className?: string;
}

export const HybridPagePreview: React.FC<HybridPagePreviewProps> = ({
  page,
  fonts = [],
  fontCssUrls = [],
  maxWidth = 760,
  maxHeight,
  filterStyle,
  className = ''
}) => {
  const [html, setHtml] = useState<string>(page.htmlContent || '');
  const [loading, setLoading] = useState<boolean>(!page.htmlContent && Boolean(page.jsonpUrl));
  const [error, setError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(maxWidth);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void ensureScribdStylesInjected(fonts, fontCssUrls);
  }, [fonts, fontCssUrls]);

  useEffect(() => {
    let active = true;
    if (page.htmlContent) {
      setHtml(page.htmlContent);
      setLoading(false);
      setError(null);
      return;
    }

    if (!page.jsonpUrl) {
      setHtml('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    fetchPageHtml(page)
      .then(result => {
        if (active) {
          setHtml(result);
          setLoading(false);
        }
      })
      .catch(err => {
        if (active) {
          setError(err.message || '読み込みエラー');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [page]);

  useEffect(() => {
    const updateSize = () => {
      if (wrapperRef.current?.parentElement) {
        const availW = wrapperRef.current.parentElement.clientWidth - 24;
        setContainerWidth(Math.min(maxWidth, Math.max(240, availW)));
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [maxWidth]);

  const origW = page.width || 902;
  const origH = page.height || 1274;

  let scale = containerWidth / origW;
  if (maxHeight && origH * scale > maxHeight) {
    scale = maxHeight / origH;
  }

  const scaledW = Math.round(origW * scale);
  const scaledH = Math.round(origH * scale);

  if (loading) {
    return (
      <div
        ref={wrapperRef}
        className={`bg-white flex flex-col items-center justify-center text-slate-400 ${className}`}
        style={{ width: scaledW, height: scaledH }}
      >
        <Loader2 className="w-6 h-6 animate-spin text-blue-500 mb-2" />
        <span className="text-xs font-medium">ページ {page.pageNum} を読み込み中...</span>
      </div>
    );
  }

  if (error || !html) {
    if (page.imageUrl) {
      return (
        <img
          src={page.imageUrl}
          alt={`Page ${page.pageNum}`}
          style={filterStyle}
          className={`w-full h-auto object-contain block ${className}`}
        />
      );
    }
    return (
      <div
        ref={wrapperRef}
        className={`bg-white flex items-center justify-center text-slate-500 text-xs ${className}`}
        style={{ width: scaledW, height: scaledH }}
      >
        {error || 'ページ表示不可'}
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`bg-white overflow-hidden relative ${className}`}
      style={{ width: scaledW, height: scaledH }}
    >
      <div
        className="scribd-render-root origin-top-left"
        style={{
          width: origW,
          height: origH,
          transform: `scale(${scale})`,
          ...filterStyle
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
};
