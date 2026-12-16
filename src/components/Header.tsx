import React, { useState } from 'react';
import {
  Download,
  BookOpen,
  Link2,
  FileText,
  CheckCircle2,
  Loader2,
  ArrowRight,
  AlertCircle
} from 'lucide-react';
import { ScribdDocument } from '../types';

interface HeaderProps {
  currentTab: 'download' | 'viewer' | 'extractor';
  onTabChange: (tab: 'download' | 'viewer' | 'extractor') => void;
  document: ScribdDocument;
  onQuickDownloadAll: () => void;
  onQuickExtractUrl: (url: string) => Promise<void>;
  isDownloading: boolean;
  isExtracting: boolean;
  extractError?: string | null;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onTabChange,
  document,
  onQuickDownloadAll,
  onQuickExtractUrl,
  isDownloading,
  isExtracting,
  extractError
}) => {
  const [quickUrl, setQuickUrl] = useState<string>('');

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickUrl.trim() || isExtracting) return;
    await onQuickExtractUrl(quickUrl.trim());
    setQuickUrl('');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Brand & Document Name */}
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-linear-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                  {document.title}
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 shrink-0">
                  <CheckCircle2 className="w-3 h-3 mr-1 text-blue-600" />
                  {document.totalPages} ページ
                </span>
              </div>
              <p className="text-xs text-slate-500 truncate hidden sm:block">
                {document.source || 'Scribd'} Doc #{document.id}
                {document.docType === 'hybrid'
                  ? ' ・ テキスト＋図版ハイブリッド形式'
                  : document.docType === 'slideshare'
                  ? ' ・ SlideShareプレゼン形式'
                  : ' ・ 高画質スキャン形式'}
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center space-x-1 sm:space-x-2 shrink-0">
            <nav className="flex space-x-1 bg-slate-100 p-1 rounded-xl text-xs sm:text-sm font-medium">
              <button
                onClick={() => onTabChange('download')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  currentTab === 'download'
                    ? 'bg-white text-blue-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Download className="w-4 h-4" />
                <span className="hidden xs:inline">PDFダウンロード</span>
                <span className="xs:hidden">DL</span>
              </button>

              <button
                onClick={() => onTabChange('viewer')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  currentTab === 'viewer'
                    ? 'bg-white text-blue-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span className="hidden xs:inline">オンライン閲覧</span>
                <span className="xs:hidden">閲覧</span>
              </button>

              <button
                onClick={() => onTabChange('extractor')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  currentTab === 'extractor'
                    ? 'bg-white text-blue-700 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                <Link2 className="w-4 h-4" />
                <span className="hidden xs:inline">URL読込・履歴</span>
                <span className="xs:hidden">URL</span>
              </button>
            </nav>

            {/* Quick Download Button */}
            <button
              onClick={onQuickDownloadAll}
              disabled={isDownloading}
              className="hidden md:inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 active:scale-98 transition shadow-xs shadow-blue-500/25 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>全{document.totalPages}Pを一括DL</span>
            </button>
          </div>
        </div>

        {/* Always-accessible Quick URL Switcher Bar */}
        {currentTab !== 'viewer' && (
          <div className="pb-2.5 pt-0.5">
            <form onSubmit={handleQuickSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickUrl}
                  onChange={e => setQuickUrl(e.target.value)}
                  placeholder="別のScribd URL・ID、またはSlideShare URLを貼り付けてすぐ読み込み（例: https://www.scribd.com/document/...）"
                  className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-800 transition"
                />
              </div>
              <button
                type="submit"
                disabled={!quickUrl.trim() || isExtracting}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 transition shrink-0 cursor-pointer"
              >
                {isExtracting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>解析中...</span>
                  </>
                ) : (
                  <>
                    <span>読み込む</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </form>
            {extractError && (
              <div className="mt-1.5 flex items-center space-x-1.5 text-xs text-rose-600 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{extractError}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
