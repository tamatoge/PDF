import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  BookOpen,
  Columns,
  ListFilter,
  Bookmark,
  BookmarkCheck,
  LayoutGrid,
  FileDown,
  Image as ImageIcon,
  Sliders,
  Sparkles
} from 'lucide-react';
import { ScribdDocument, ViewMode, ImageEnhancementOptions } from '../types';
import { HybridPagePreview } from './HybridPagePreview';
import { renderHybridPageToJpeg } from '../utils/scribdHtmlRenderer';

interface DocumentViewerProps {
  document: ScribdDocument;
  initialPage?: number;
  onDownloadRange: (startPage: number, endPage: number, label?: string) => void;
  onOpenThumbnailDrawer: () => void;
}

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  document,
  initialPage = 1,
  onDownloadRange,
  onOpenThumbnailDrawer
}) => {
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [viewMode, setViewMode] = useState<ViewMode>('single');
  const [zoom, setZoom] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [pageInput, setPageInput] = useState<string>(String(initialPage));
  const [showFilterPanel, setShowFilterPanel] = useState<boolean>(false);

  const [filters, setFilters] = useState<ImageEnhancementOptions>({
    contrast: 120,
    brightness: 102,
    sharpness: true,
    monochrome: false
  });

  const [bookmarks, setBookmarks] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem(`bookmarks_${document.id}`);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`bookmarks_${document.id}`);
      setBookmarks(saved ? JSON.parse(saved) : []);
    } catch {
      setBookmarks([]);
    }
  }, [document.id]);

  const viewerContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialPage && initialPage >= 1 && initialPage <= document.totalPages) {
      setCurrentPage(initialPage);
      setPageInput(String(initialPage));
    } else {
      setCurrentPage(1);
      setPageInput('1');
    }
  }, [initialPage, document.totalPages, document.id]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const goToNextPage = useCallback(() => {
    const step = viewMode === 'spread' ? 2 : 1;
    setCurrentPage(prev => Math.min(document.totalPages, prev + step));
  }, [viewMode, document.totalPages]);

  const goToPrevPage = useCallback(() => {
    const step = viewMode === 'spread' ? 2 : 1;
    setCurrentPage(prev => Math.max(1, prev - step));
  }, [viewMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === 'l') {
        goToNextPage();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'h') {
        goToPrevPage();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-') {
        handleZoomOut();
      } else if (e.key === 'f') {
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goToNextPage, goToPrevPage]);

  const handlePageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseInt(pageInput, 10);
    if (!isNaN(target) && target >= 1 && target <= document.totalPages) {
      setCurrentPage(target);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleZoomIn = () => setZoom(prev => Math.min(250, prev + 25));
  const handleZoomOut = () => setZoom(prev => Math.max(50, prev - 25));
  const handleZoomReset = () => setZoom(100);

  const toggleBookmark = (page: number) => {
    const updated = bookmarks.includes(page)
      ? bookmarks.filter(p => p !== page)
      : [...bookmarks, page].sort((a, b) => a - b);
    setBookmarks(updated);
    try {
      localStorage.setItem(`bookmarks_${document.id}`, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const toggleFullscreen = () => {
    if (!viewerContainerRef.current) return;
    if (!isFullscreen) {
      if (viewerContainerRef.current.requestFullscreen) {
        viewerContainerRef.current.requestFullscreen();
      }
      setIsFullscreen(true);
    } else {
      if (window.document.exitFullscreen) {
        window.document.exitFullscreen();
      }
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handler = () => {
      setIsFullscreen(!!window.document.fullscreenElement);
    };
    window.document.addEventListener('fullscreenchange', handler);
    return () => window.document.removeEventListener('fullscreenchange', handler);
  }, []);

  const currentPageData = document.pages.find(p => p.pageNum === currentPage);
  const nextPageData =
    viewMode === 'spread' && currentPage + 1 <= document.totalPages
      ? document.pages.find(p => p.pageNum === currentPage + 1)
      : null;

  const isCurrentBookmarked = bookmarks.includes(currentPage);
  const isHybrid = document.docType === 'hybrid';

  const downloadCurrentPageJpg = async () => {
    if (!currentPageData) return;
    const safeName = document.title.replace(/[\/\\:*?"<>|]/g, '_');

    if (isHybrid && (currentPageData.htmlContent || currentPageData.jsonpUrl)) {
      try {
        const bytes = await renderHybridPageToJpeg(
          currentPageData,
          document.fonts,
          'super',
          undefined,
          document.fontCssUrls
        );
        const blob = new Blob([bytes as unknown as BlobPart], { type: 'image/jpeg' });
        const url = URL.createObjectURL(blob);
        const a = window.document.createElement('a');
        a.href = url;
        a.download = `${safeName}_p${currentPage}.jpg`;
        window.document.body.appendChild(a);
        a.click();
        window.document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        return;
      } catch {
        // fallback to imageUrl
      }
    }

    if (currentPageData.imageUrl) {
      const jpgFilename = `${safeName}_p${currentPage}.jpg`;
      const a = window.document.createElement('a');
      a.href = `/api/scribd/proxy-image?url=${encodeURIComponent(currentPageData.imageUrl)}&download=1&filename=${encodeURIComponent(jpgFilename)}`;
      a.download = jpgFilename;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
    }
  };

  const filterStyle: React.CSSProperties = {
    filter: `contrast(${filters.contrast}%) brightness(${filters.brightness}%)${
      filters.monochrome ? ' grayscale(100%)' : ''
    }`,
    imageRendering: filters.sharpness ? 'crisp-edges' : 'auto'
  };

  return (
    <div
      ref={viewerContainerRef}
      className={`flex flex-col bg-slate-900 text-slate-100 ${
        isFullscreen ? 'h-screen w-screen fixed inset-0 z-50' : 'h-[calc(100vh-4rem)] rounded-none'
      }`}
    >
      {/* Top Controls Toolbar */}
      <div className="bg-slate-950/90 backdrop-blur-md border-b border-slate-800 px-3 sm:px-6 py-2 flex items-center justify-between gap-2 shrink-0">
        {/* Left: View Mode & Thumbnails Drawer */}
        <div className="flex items-center space-x-1 sm:space-x-2">
          <button
            onClick={onOpenThumbnailDrawer}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
            title="全ページ一覧"
          >
            <LayoutGrid className="w-4 h-4 text-blue-400" />
            <span className="hidden sm:inline">一覧 ({document.totalPages}P)</span>
          </button>

          <div className="h-4 w-px bg-slate-800 hidden sm:block" />

          {/* View Mode Toggle */}
          <div className="flex bg-slate-900 rounded-lg p-0.5 border border-slate-800">
            <button
              onClick={() => setViewMode('single')}
              className={`p-1.5 rounded-md text-xs transition cursor-pointer ${
                viewMode === 'single'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="単ページ表示"
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('spread')}
              className={`p-1.5 rounded-md text-xs transition cursor-pointer ${
                viewMode === 'spread'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="見開き2ページ表示"
            >
              <Columns className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('scroll')}
              className={`p-1.5 rounded-md text-xs transition cursor-pointer ${
                viewMode === 'scroll'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="連続スクロール表示"
            >
              <ListFilter className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => setShowFilterPanel(prev => !prev)}
            className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              showFilterPanel
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-emerald-400 hover:bg-slate-700'
            }`}
            title="文字クッキリ・画質補正設定"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden md:inline">画質くっきり補正</span>
          </button>
        </div>

        {/* Center: Page Navigation & Jump */}
        <div className="flex items-center space-x-1.5 sm:space-x-3">
          <button
            onClick={goToPrevPage}
            disabled={currentPage <= 1}
            className="p-1.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 transition cursor-pointer"
            title="前のページ (← / H)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <form onSubmit={handlePageSubmit} className="flex items-center space-x-1">
            <input
              type="text"
              value={pageInput}
              onChange={e => setPageInput(e.target.value)}
              className="w-12 sm:w-14 text-center py-1 rounded-md bg-slate-800 border border-slate-700 text-white text-xs sm:text-sm font-bold focus:border-blue-500 focus:outline-none"
            />
            <span className="text-xs sm:text-sm text-slate-400 font-medium">
              / {document.totalPages}
            </span>
          </form>

          <button
            onClick={goToNextPage}
            disabled={currentPage >= document.totalPages}
            className="p-1.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:hover:bg-slate-800 transition cursor-pointer"
            title="次のページ (→ / L)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => toggleBookmark(currentPage)}
            className={`p-1.5 sm:p-2 rounded-lg transition cursor-pointer ${
              isCurrentBookmarked
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                : 'bg-slate-800 text-slate-400 hover:text-slate-200'
            }`}
            title={isCurrentBookmarked ? 'ブックマーク解除' : 'このページをブックマーク'}
          >
            {isCurrentBookmarked ? (
              <BookmarkCheck className="w-4 h-4" />
            ) : (
              <Bookmark className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Right: Zoom & Current Page Exports */}
        <div className="flex items-center space-x-1 sm:space-x-2">
          <div className="hidden md:flex items-center space-x-1 bg-slate-900 rounded-lg p-0.5 border border-slate-800">
            <button
              onClick={handleZoomOut}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer"
              title="縮小 (-)"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleZoomReset}
              className="px-1.5 py-0.5 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
              title="等倍に戻す"
            >
              {zoom}%
            </button>
            <button
              onClick={handleZoomIn}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer"
              title="拡大 (+)"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            onClick={() => onDownloadRange(currentPage, currentPage, `ページ ${currentPage}`)}
            className="hidden lg:inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer"
            title="現在のページをPDFとして保存"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>この頁をPDF</span>
          </button>

          <button
            onClick={downloadCurrentPageJpg}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition cursor-pointer"
            title="このページをJPG画像で保存"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            onClick={toggleFullscreen}
            className="p-1.5 sm:p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
            title={isFullscreen ? '全画面終了 (Esc)' : '全画面表示 (F)'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Floating Clarity Filters Tuning Panel */}
      {showFilterPanel && (
        <div className="bg-slate-900/95 border-b border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs z-30 shadow-xl backdrop-blur-md">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-white flex items-center">
              <Sliders className="w-3.5 h-3.5 mr-1 text-emerald-400" />
              画質・文字クッキリ調整:
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center space-x-2">
              <span className="text-slate-400">文字の濃さ (コントラスト):</span>
              <input
                type="range"
                min={100}
                max={160}
                value={filters.contrast}
                onChange={e => setFilters(f => ({ ...f, contrast: parseInt(e.target.value) }))}
                className="w-24 accent-emerald-500 h-1 bg-slate-700 rounded-lg cursor-pointer"
              />
              <span className="font-mono text-white w-8">{filters.contrast}%</span>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-slate-400">白地の明るさ:</span>
              <input
                type="range"
                min={90}
                max={120}
                value={filters.brightness}
                onChange={e => setFilters(f => ({ ...f, brightness: parseInt(e.target.value) }))}
                className="w-24 accent-emerald-500 h-1 bg-slate-700 rounded-lg cursor-pointer"
              />
              <span className="font-mono text-white w-8">{filters.brightness}%</span>
            </div>

            <label className="flex items-center space-x-1.5 cursor-pointer text-slate-300 hover:text-white">
              <input
                type="checkbox"
                checked={filters.sharpness}
                onChange={e => setFilters(f => ({ ...f, sharpness: e.target.checked }))}
                className="rounded text-emerald-500 focus:ring-0"
              />
              <span>輪郭シャープ化</span>
            </label>

            <label className="flex items-center space-x-1.5 cursor-pointer text-slate-300 hover:text-white">
              <input
                type="checkbox"
                checked={filters.monochrome}
                onChange={e => setFilters(f => ({ ...f, monochrome: e.target.checked }))}
                className="rounded text-emerald-500 focus:ring-0"
              />
              <span>純白黒スキャン化</span>
            </label>

            <button
              onClick={() =>
                setFilters({ contrast: 100, brightness: 100, sharpness: false, monochrome: false })
              }
              className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer"
            >
              初期値に戻す
            </button>
          </div>
        </div>
      )}

      {/* Main View Area */}
      <div className="flex-1 overflow-auto bg-slate-950 p-2 sm:p-6 flex justify-center items-start">
        {viewMode === 'scroll' ? (
          <div className="space-y-6 max-w-4xl w-full flex flex-col items-center">
            {document.pages.map(page => (
              <div
                key={page.pageNum}
                id={`page-${page.pageNum}`}
                className="bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-800/80 transition"
                style={{
                  width: `${Math.min(95, zoom)}%`,
                  maxWidth: '900px'
                }}
              >
                <div className="bg-slate-800/90 text-slate-300 text-[11px] px-3 py-1 flex justify-between font-mono">
                  <span>第 {page.pageNum} ページ</span>
                  <span>
                    {page.width} × {page.height}
                  </span>
                </div>
                {isHybrid && (page.htmlContent || page.jsonpUrl) ? (
                  <HybridPagePreview
                    page={page}
                    fonts={document.fonts}
                    fontCssUrls={document.fontCssUrls}
                    maxWidth={880}
                    filterStyle={filterStyle}
                  />
                ) : (
                  <img
                    src={page.imageUrl}
                    alt={`Page ${page.pageNum}`}
                    loading="lazy"
                    style={filterStyle}
                    className="w-full h-auto object-contain block"
                  />
                )}
              </div>
            ))}
          </div>
        ) : viewMode === 'spread' ? (
          <div
            className="flex items-center justify-center gap-3 transition-transform duration-200"
            style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
          >
            {currentPageData && (
              <div className="bg-white rounded-xl shadow-2xl overflow-hidden max-w-[48vw] border border-slate-800 relative">
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[11px] font-mono z-10 backdrop-blur-xs">
                  p.{currentPageData.pageNum}
                </div>
                {isHybrid && (currentPageData.htmlContent || currentPageData.jsonpUrl) ? (
                  <HybridPagePreview
                    page={currentPageData}
                    fonts={document.fonts}
                    fontCssUrls={document.fontCssUrls}
                    maxWidth={560}
                    maxHeight={Math.round(window.innerHeight * 0.8)}
                    filterStyle={filterStyle}
                  />
                ) : (
                  <img
                    src={currentPageData.imageUrl}
                    alt={`Page ${currentPageData.pageNum}`}
                    style={filterStyle}
                    className="w-full h-auto max-h-[82vh] object-contain block"
                  />
                )}
              </div>
            )}

            {nextPageData ? (
              <div className="bg-white rounded-xl shadow-2xl overflow-hidden max-w-[48vw] border border-slate-800 relative">
                <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[11px] font-mono z-10 backdrop-blur-xs">
                  p.{nextPageData.pageNum}
                </div>
                {isHybrid && (nextPageData.htmlContent || nextPageData.jsonpUrl) ? (
                  <HybridPagePreview
                    page={nextPageData}
                    fonts={document.fonts}
                    fontCssUrls={document.fontCssUrls}
                    maxWidth={560}
                    maxHeight={Math.round(window.innerHeight * 0.8)}
                    filterStyle={filterStyle}
                  />
                ) : (
                  <img
                    src={nextPageData.imageUrl}
                    alt={`Page ${nextPageData.pageNum}`}
                    style={filterStyle}
                    className="w-full h-auto max-h-[82vh] object-contain block"
                  />
                )}
              </div>
            ) : (
              <div className="w-[45vw] h-[75vh] border border-dashed border-slate-800 rounded-xl flex items-center justify-center text-slate-600 text-xs font-semibold">
                末尾ページ（単一ページ）
              </div>
            )}
          </div>
        ) : (
          <div
            className="transition-transform duration-200 flex flex-col items-center"
            style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
          >
            {currentPageData ? (
              <div className="bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-800 max-w-[90vw] sm:max-w-2xl lg:max-w-3xl relative">
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-mono font-bold z-10 backdrop-blur-xs flex items-center space-x-1.5">
                  <span>p.{currentPageData.pageNum}</span>
                  {isCurrentBookmarked && <span className="text-amber-400">★</span>}
                </div>
                {isHybrid && (currentPageData.htmlContent || currentPageData.jsonpUrl) ? (
                  <HybridPagePreview
                    page={currentPageData}
                    fonts={document.fonts}
                    fontCssUrls={document.fontCssUrls}
                    maxWidth={760}
                    maxHeight={Math.round(window.innerHeight * 0.82)}
                    filterStyle={filterStyle}
                  />
                ) : (
                  <img
                    src={currentPageData.imageUrl}
                    alt={`Page ${currentPageData.pageNum}`}
                    style={filterStyle}
                    className="w-full h-auto max-h-[82vh] object-contain block"
                  />
                )}
              </div>
            ) : (
              <div className="text-slate-500 text-sm">ページデータが見つかりません</div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Slider & Navigation Bar */}
      <div className="bg-slate-950 border-t border-slate-800/80 px-4 sm:px-8 py-2 shrink-0 flex items-center space-x-4">
        <span className="text-xs text-slate-500 font-mono hidden sm:inline">1</span>
        <input
          type="range"
          min={1}
          max={document.totalPages}
          value={currentPage}
          onChange={e => setCurrentPage(parseInt(e.target.value, 10))}
          className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
        />
        <span className="text-xs text-slate-500 font-mono hidden sm:inline">{document.totalPages}</span>
        <span className="text-xs font-bold text-blue-400 shrink-0 font-mono">
          p.{currentPage} / {document.totalPages}
        </span>
      </div>
    </div>
  );
};
