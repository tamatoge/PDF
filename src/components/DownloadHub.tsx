import React, { useState, useEffect, useMemo } from 'react';
import {
  Download,
  BookOpen,
  Layers,
  Sparkles,
  Sliders,
  Info,
  ExternalLink,
  ChevronRight,
  Zap,
  ShieldCheck,
  Printer,
  Link2
} from 'lucide-react';
import { ScribdDocument, ChapterPreset, QualityMode } from '../types';
import { BLUE_CHART_CHAPTERS } from '../data/chapters';
import { HybridPagePreview } from './HybridPagePreview';

interface DownloadHubProps {
  document: ScribdDocument;
  qualityMode: QualityMode;
  onQualityModeChange: (mode: QualityMode) => void;
  onDownloadRange: (startPage: number, endPage: number, label?: string) => void;
  onDirectServerDownload?: (startPage: number, endPage: number, label?: string) => void;
  onPrintVectorPdf?: (startPage: number, endPage: number) => void;
  onOpenViewer: (page?: number) => void;
  onGoToExtractor: () => void;
  isDownloading: boolean;
}

export const DownloadHub: React.FC<DownloadHubProps> = ({
  document,
  qualityMode,
  onQualityModeChange,
  onDownloadRange,
  onDirectServerDownload,
  onPrintVectorPdf,
  onOpenViewer,
  onGoToExtractor,
  isDownloading
}) => {
  const [customStart, setCustomStart] = useState<number>(1);
  const [customEnd, setCustomEnd] = useState<number>(Math.min(50, document.totalPages));

  useEffect(() => {
    setCustomStart(1);
    setCustomEnd(Math.min(50, document.totalPages));
  }, [document.id, document.totalPages]);

  const handleCustomDownload = (e: React.FormEvent) => {
    e.preventDefault();
    const start = Math.max(1, Math.min(customStart, document.totalPages));
    const end = Math.max(start, Math.min(customEnd, document.totalPages));
    onDownloadRange(start, end, `抜粋 (p.${start}-p.${end})`);
  };

  const setQuickRange = (start: number, end: number) => {
    setCustomStart(start);
    setCustomEnd(Math.min(end, document.totalPages));
  };

  const isBlueChart = document.id === '870168382';
  const isHybrid = document.docType === 'hybrid';
  const isSlideShare = document.docType === 'slideshare' || document.source === 'SlideShare';
  const coverPage = document.pages[0];

  // Build chapter presets for Blue Chart or automatic chunk presets for other large documents
  const presets: ChapterPreset[] = useMemo(() => {
    if (isBlueChart) return BLUE_CHART_CHAPTERS;

    if (document.totalPages <= 35) return [];

    const chunkSize = document.totalPages > 150 ? 50 : 30;
    const chunks: ChapterPreset[] = [];
    for (let start = 1; start <= document.totalPages; start += chunkSize) {
      const end = Math.min(document.totalPages, start + chunkSize - 1);
      const partNum = chunks.length + 1;
      chunks.push({
        id: `part-${partNum}`,
        title: `パート ${partNum}`,
        subtitle: `p.${start} 〜 p.${end} (${end - start + 1}ページ)`,
        startPage: start,
        endPage: end,
        badge: `p.${start} - p.${end} (${end - start + 1}頁)`,
        description: `${document.title} の ${start} ページから ${end} ページまでを分割してPDF保存します。`
      });
    }
    return chunks;
  }, [isBlueChart, document.totalPages, document.title]);

  // Dynamic quick chips
  const quickChips = useMemo(() => {
    const total = document.totalPages;
    if (isBlueChart) {
      return [
        { label: 'p.1〜20 (基本公式)', start: 1, end: 20 },
        { label: 'p.51〜80 (極限)', start: 51, end: 80 },
        { label: 'p.101〜140 (微分)', start: 101, end: 140 },
        { label: 'p.201〜240 (積分)', start: 201, end: 240 },
        { label: 'p.301〜325 (複素数平面)', start: 301, end: 325 }
      ];
    }
    const mid = Math.ceil(total / 2);
    const chips = [{ label: `全ページ (1〜${total})`, start: 1, end: total }];
    if (total > 10) chips.push({ label: '最初の10頁 (1〜10)', start: 1, end: 10 });
    if (total > 20) {
      chips.push({ label: `前半 (1〜${mid})`, start: 1, end: mid });
      chips.push({ label: `後半 (${mid + 1}〜${total})`, start: mid + 1, end: total });
    }
    return chips;
  }, [isBlueChart, document.totalPages]);

  const samplePageDim = coverPage ? `${coverPage.width}×${coverPage.height}` : '904×640';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Hero Showcase Card */}
      <div className="bg-linear-to-br from-slate-900 via-blue-950 to-indigo-950 rounded-3xl p-6 sm:p-10 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
          {/* Cover Preview */}
          <div className="lg:col-span-4 flex justify-center">
            <div className="relative group cursor-pointer" onClick={() => onOpenViewer(1)}>
              {coverPage ? (
                <div className="relative rounded-2xl overflow-hidden shadow-2xl border-2 border-white/20 transform transition duration-300 group-hover:scale-102 group-hover:shadow-blue-500/20 max-w-[240px] sm:max-w-[280px] bg-white">
                  {isHybrid && coverPage.htmlContent ? (
                    <HybridPagePreview
                      page={coverPage}
                      fonts={document.fonts}
                      fontCssUrls={document.fontCssUrls}
                      maxWidth={260}
                      className="pointer-events-none"
                    />
                  ) : (
                    <img
                      src={coverPage.imageUrl}
                      alt={document.title}
                      className="w-full h-auto object-cover"
                      loading="eager"
                    />
                  )}
                  <div className="absolute inset-0 bg-linear-to-t from-slate-950/80 via-transparent to-transparent flex items-end p-4">
                    <span className="inline-flex items-center text-xs font-semibold text-white/90 bg-slate-900/60 backdrop-blur-md px-2.5 py-1 rounded-lg">
                      <BookOpen className="w-3.5 h-3.5 mr-1" />
                      クリックして1頁目から閲覧
                    </span>
                  </div>
                </div>
              ) : (
                <div className="w-48 h-64 bg-slate-800 rounded-2xl flex items-center justify-center text-slate-500">
                  表紙読込中
                </div>
              )}
            </div>
          </div>

          {/* Details & Main Download CTA */}
          <div className="lg:col-span-8 space-y-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                  <span>
                    {isSlideShare
                      ? 'SlideShare 2048px高解像度抽出完了'
                      : isHybrid
                      ? 'テキスト＋図版ハイブリッド形式（Webフォント完全再現）'
                      : '超高精細2倍クッキリ補正・原本非圧縮スキャン対応'}
                  </span>
                </div>
                <button
                  onClick={onGoToExtractor}
                  className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-white/10 hover:bg-white/20 text-blue-200 border border-white/15 transition cursor-pointer"
                >
                  <Link2 className="w-3 h-3" />
                  <span>別のURLを開く</span>
                </button>
              </div>

              <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-white break-words">
                {document.title}
              </h2>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                {isHybrid
                  ? `${document.source}から全${document.totalPages}ページのテキストレイヤー・専用フォント・埋め込み図版を完全抽出しました。高精細PDFとしての直接ダウンロードはもちろん、文字選択可能なベクターPDF印刷にも対応しています。`
                  : `${document.source}上に公開されている全${document.totalPages}ページを非圧縮の最高解像度で取得し、輪郭強調・ノイズ除去を施した高品質PDFファイルとしてダウンロードできます。`}
              </p>
            </div>

            {/* Quality Mode Selector */}
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-white flex items-center space-x-1.5">
                  <Zap className="w-4 h-4 text-amber-400" />
                  <span>PDF出力の画質モード設定</span>
                </span>
                <span className="text-[11px] text-blue-200">
                  {qualityMode === 'super' && '★推奨：文字や数式・図表が最も鮮明'}
                  {qualityMode === 'enhanced' && 'コントラスト強化・背景ホワイトニング'}
                  {qualityMode === 'original' && '原本そのまま（非圧縮100%）'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onQualityModeChange('super')}
                  className={`px-3 py-2.5 rounded-xl text-left border transition cursor-pointer ${
                    qualityMode === 'super'
                      ? 'bg-blue-600 text-white border-blue-400 shadow-md ring-2 ring-blue-400/40'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>超高精細 2X</span>
                    {qualityMode === 'super' && <ShieldCheck className="w-3.5 h-3.5 text-white" />}
                  </div>
                  <p className="text-[10px] text-white/80 mt-0.5 line-clamp-1">
                    {isHybrid ? '2倍解像度フォント描画' : '文字クッキリ補正'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onQualityModeChange('enhanced')}
                  className={`px-3 py-2.5 rounded-xl text-left border transition cursor-pointer ${
                    qualityMode === 'enhanced'
                      ? 'bg-blue-600 text-white border-blue-400 shadow-md ring-2 ring-blue-400/40'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>くっきり鮮明</span>
                    {qualityMode === 'enhanced' && <ShieldCheck className="w-3.5 h-3.5 text-white" />}
                  </div>
                  <p className="text-[10px] text-white/80 mt-0.5 line-clamp-1">
                    {isHybrid ? '1.5倍バランス描画' : 'コントラスト＆白地補正'}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onQualityModeChange('original')}
                  className={`px-3 py-2.5 rounded-xl text-left border transition cursor-pointer ${
                    qualityMode === 'original'
                      ? 'bg-blue-600 text-white border-blue-400 shadow-md ring-2 ring-blue-400/40'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center justify-between">
                    <span>原本 100%</span>
                    {qualityMode === 'original' && <ShieldCheck className="w-3.5 h-3.5 text-white" />}
                  </div>
                  <p className="text-[10px] text-white/80 mt-0.5 line-clamp-1">非圧縮そのまま</p>
                </button>
              </div>
            </div>

            {/* Quick Specs Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-1">
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <span className="block text-[11px] text-slate-400 font-medium">総ページ数</span>
                <span className="text-lg font-bold text-white">{document.totalPages} ページ</span>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <span className="block text-[11px] text-slate-400 font-medium">画像解像度</span>
                <span className="text-base sm:text-lg font-bold text-emerald-300">
                  {qualityMode === 'super' ? '2X 超解像' : samplePageDim}
                </span>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <span className="block text-[11px] text-slate-400 font-medium">ドキュメント形式</span>
                <span className="text-base sm:text-lg font-bold text-white">
                  {isHybrid ? 'HTML+フォント' : isSlideShare ? 'SlideShare' : '非圧縮(Q100)'}
                </span>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <span className="block text-[11px] text-slate-400 font-medium">原本URL</span>
                <a
                  href={document.originalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 truncate block flex items-center mt-1"
                >
                  {document.source}で開く <ExternalLink className="w-3 h-3 ml-1 shrink-0" />
                </a>
              </div>
            </div>

            {/* Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 flex-wrap">
              <button
                onClick={() => onDownloadRange(1, document.totalPages, `全${document.totalPages}ページ一括`)}
                disabled={isDownloading}
                className="flex-1 inline-flex items-center justify-center space-x-2.5 px-6 py-4 rounded-2xl text-base font-bold text-white bg-blue-600 hover:bg-blue-500 active:scale-98 transition shadow-lg shadow-blue-600/30 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Download className="w-5 h-5" />
                <span>全{document.totalPages}ページを高画質PDFダウンロード</span>
              </button>

              {isHybrid && onPrintVectorPdf ? (
                <button
                  onClick={() => onPrintVectorPdf(1, document.totalPages)}
                  disabled={isDownloading}
                  className="inline-flex items-center justify-center space-x-2 px-5 py-4 rounded-2xl text-sm sm:text-base font-bold text-emerald-100 bg-emerald-600/80 hover:bg-emerald-600 active:scale-98 transition border border-emerald-400/30 cursor-pointer"
                  title="ブラウザの印刷機能を使って文字検索可能なベクターPDFとして保存します"
                >
                  <Printer className="w-5 h-5" />
                  <span>ベクターPDF保存</span>
                </button>
              ) : (
                onDirectServerDownload && (
                  <button
                    onClick={() =>
                      onDirectServerDownload(1, document.totalPages, `全${document.totalPages}ページ一括`)
                    }
                    disabled={isDownloading}
                    className="inline-flex items-center justify-center space-x-2 px-5 py-4 rounded-2xl text-sm sm:text-base font-bold text-emerald-100 bg-emerald-600/80 hover:bg-emerald-600 active:scale-98 transition border border-emerald-400/30 disabled:opacity-50 cursor-pointer"
                    title="ブラウザメモリを使わずにサーバー側から直接非圧縮PDFをダウンロードします"
                  >
                    <Zap className="w-5 h-5" />
                    <span>高速サーバー直接DL</span>
                  </button>
                )
              )}

              <button
                onClick={() => onOpenViewer(1)}
                className="inline-flex items-center justify-center space-x-2 px-6 py-4 rounded-2xl text-base font-semibold text-slate-200 bg-white/10 hover:bg-white/15 active:scale-98 transition border border-white/10 cursor-pointer"
              >
                <BookOpen className="w-5 h-5" />
                <span>リーダーで読む</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Chapter / Part Presets Section */}
      {presets.length > 0 && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <div className="flex items-center space-x-2">
                <Layers className="w-5 h-5 text-blue-600" />
                <h3 className="text-xl font-bold text-slate-900">
                  {isBlueChart ? '単元別・章別 分割ダウンロード（推奨）' : 'パート別 分割ダウンロード（推奨）'}
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                ページ数の多い資料も、パートごとに分割して素早くPDF化できます。
              </p>
            </div>
            <span className="text-xs font-medium text-slate-400 shrink-0">全{presets.length}分割</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {presets.map((chapter: ChapterPreset) => (
              <div
                key={chapter.id}
                className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-blue-400 hover:shadow-md transition-all flex flex-col justify-between group"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200/60">
                      {chapter.badge}
                    </span>
                    <button
                      onClick={() => onOpenViewer(chapter.startPage)}
                      className="text-xs text-slate-400 hover:text-blue-600 transition flex items-center font-medium cursor-pointer"
                    >
                      プレビュー <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                    </button>
                  </div>

                  <div>
                    <h4 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition">
                      {chapter.title}
                    </h4>
                    <p className="text-xs font-medium text-slate-500 mt-1 line-clamp-2">
                      {chapter.subtitle}
                    </p>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    {chapter.description}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-400">
                    <span className="text-emerald-600 font-semibold">高精細PDF生成</span>
                  </div>

                  <button
                    onClick={() => onDownloadRange(chapter.startPage, chapter.endPage, chapter.title)}
                    disabled={isDownloading}
                    className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:scale-98 transition shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>この範囲を保存</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Custom Range Download Form */}
      <div className="bg-slate-50 border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">カスタム範囲ダウンロード</h3>
              <p className="text-xs text-slate-500">
                お好みの開始ページと終了ページを指定して、自分だけの抜粋PDFを作成できます。
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 font-medium mr-1">クイック指定:</span>
            {quickChips.map(chip => (
              <button
                key={chip.label}
                type="button"
                onClick={() => setQuickRange(chip.start, chip.end)}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 transition cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCustomDownload} className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-4 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              開始ページ (1 〜 {document.totalPages})
            </label>
            <div className="relative">
              <input
                type="number"
                min={1}
                max={document.totalPages}
                value={customStart}
                onChange={e => setCustomStart(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
              />
              <span className="absolute right-3.5 top-2.5 text-xs text-slate-400 font-medium">頁</span>
            </div>
          </div>

          <div className="sm:col-span-4 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              終了ページ ({customStart} 〜 {document.totalPages})
            </label>
            <div className="relative">
              <input
                type="number"
                min={customStart}
                max={document.totalPages}
                value={customEnd}
                onChange={e =>
                  setCustomEnd(
                    Math.max(customStart, Math.min(document.totalPages, parseInt(e.target.value) || customStart))
                  )
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-sm"
              />
              <span className="absolute right-3.5 top-2.5 text-xs text-slate-400 font-medium">頁</span>
            </div>
          </div>

          <div className="sm:col-span-4">
            <button
              type="submit"
              disabled={isDownloading || customStart > customEnd}
              className="w-full inline-flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 active:scale-98 transition shadow-xs disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                {customEnd >= customStart
                  ? `${customEnd - customStart + 1} ページをPDFダウンロード`
                  : 'ページ範囲が無効'}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Guide & Quality Enhancement Details */}
      <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-5 text-blue-900 text-xs sm:text-sm space-y-2">
        <div className="flex items-center space-x-2 font-bold text-blue-900">
          <Info className="w-4 h-4 text-blue-600 shrink-0" />
          <span>対応ドキュメントと高画質化のポイント</span>
        </div>
        <ul className="list-disc list-inside space-y-1 text-blue-800 text-xs sm:text-sm pl-1">
          <li>
            <strong>画像型・テキスト型・SlideShareすべて対応：</strong> Scribdのスキャン資料だけでなく、Webフォント＋テキストレイヤーで構成された資料やSlideShareのプレゼン資料も自動で形式判別してPDF化します。
          </li>
          <li>
            <strong>原本非圧縮＆2X超解像：</strong> CDNによる画質劣化をバイパスし、原本最高解像度で取得したうえで輪郭強調・ノイズ除去を行います。
          </li>
          <li>
            <strong>別URLへの即時切り替え：</strong> 画面上部のURL入力欄に任意のScribdまたはSlideShareのURLを貼り付けるだけで、別の資料をすぐに閲覧・PDFダウンロードできます。
          </li>
        </ul>
      </div>
    </div>
  );
};
