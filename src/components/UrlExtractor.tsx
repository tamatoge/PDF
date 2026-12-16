import React, { useState } from 'react';
import {
  Link2,
  Search,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  FileText,
  Clock,
  Trash2,
  ArrowUpRight
} from 'lucide-react';
import { ScribdDocument, DocumentHistoryItem } from '../types';

interface UrlExtractorProps {
  currentDoc: ScribdDocument;
  history: DocumentHistoryItem[];
  onExtractUrl: (url: string) => Promise<void>;
  onResetToBlueChart: () => void;
  onClearHistory: () => void;
  isLoading: boolean;
  error: string | null;
  successMessage: string | null;
}

export const UrlExtractor: React.FC<UrlExtractorProps> = ({
  currentDoc,
  history,
  onExtractUrl,
  onResetToBlueChart,
  onClearHistory,
  isLoading,
  error,
  successMessage
}) => {
  const [inputUrl, setInputUrl] = useState<string>('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputUrl.trim() || isLoading) return;
    await onExtractUrl(inputUrl.trim());
  };

  const handleLoadFromHistory = async (url: string) => {
    setInputUrl(url);
    await onExtractUrl(url);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Intro Header */}
      <div className="space-y-2">
        <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
          <Link2 className="w-3.5 h-3.5" />
          <span>マルチURL解析・PDF変換</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          好きなURLを解析してPDFダウンロード
        </h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          ScribdのあらゆるURL形式（スキャン画像型・テキスト＋フォント型どちらも対応）や、SlideShareのプレゼン資料URLを入力すると、自動で全ページを抽出して高画質PDFに変換します。
        </p>
      </div>

      {/* Input Form Card */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm space-y-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              ドキュメントURL または Scribd ID
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={inputUrl}
                onChange={e => setInputUrl(e.target.value)}
                placeholder="https://www.scribd.com/document/... または https://www.slideshare.net/..."
                className="flex-1 px-4 py-3 rounded-2xl border border-slate-300 bg-slate-50/50 text-slate-900 font-medium text-sm focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              />
              <button
                type="submit"
                disabled={isLoading || !inputUrl.trim()}
                className="inline-flex items-center justify-center space-x-2 px-6 py-3 rounded-2xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 active:scale-98 transition shadow-sm shadow-blue-500/20 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>解析中...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>解析して読み込む</span>
                  </>
                )}
              </button>
            </div>

            <div className="text-[11px] text-slate-500 space-y-1 pt-1">
              <p className="font-semibold text-slate-600">対応しているURL例:</p>
              <ul className="list-disc list-inside space-y-0.5 pl-1">
                <li>Scribd通常URL: https://www.scribd.com/document/123456789/... (ja.scribd.com, /doc/, /embeds/ 等も可)</li>
                <li>ScribdドキュメントIDのみ: 870168382</li>
                <li>SlideShareプレゼンURL: https://www.slideshare.net/slideshow/...</li>
              </ul>
            </div>
          </div>
        </form>

        {/* Status Messages */}
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">読み込みエラー</p>
              <p className="mt-0.5 text-rose-700">{error}</p>
            </div>
          </div>
        )}

        {successMessage && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm flex items-start space-x-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">読み込みに成功しました！</p>
              <p className="mt-0.5 text-emerald-700">{successMessage}</p>
            </div>
          </div>
        )}
      </div>

      {/* Currently Loaded Document Summary Card */}
      <div className="bg-slate-50 rounded-2xl p-5 sm:p-6 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
              現在開いているドキュメント
            </span>
            <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {currentDoc.title}
            </h4>
            <p className="text-xs text-slate-500">
              {currentDoc.source} ・ 全{currentDoc.totalPages}ページ ・ ID: {currentDoc.id}
            </p>
          </div>
        </div>

        {currentDoc.id !== '870168382' && (
          <button
            onClick={onResetToBlueChart}
            disabled={isLoading}
            className="shrink-0 inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            <span>数学Ⅲ+C 青チャートに戻す</span>
          </button>
        )}
      </div>

      {/* Recently Loaded History */}
      {history.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border border-slate-200 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Clock className="w-4 h-4 text-slate-500" />
              <h3 className="text-sm font-bold text-slate-900">最近読み込んだURL履歴</h3>
            </div>
            <button
              onClick={onClearHistory}
              className="inline-flex items-center space-x-1 text-xs text-slate-400 hover:text-rose-600 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>履歴をクリア</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {history.map(item => (
              <div
                key={`${item.id}-${item.url}`}
                className="py-3 flex items-center justify-between gap-3 group"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center space-x-2">
                    <span className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                      {item.title}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 shrink-0">
                      {item.source} / {item.totalPages}P
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.url}</p>
                </div>

                <button
                  onClick={() => handleLoadFromHistory(item.url)}
                  disabled={isLoading || currentDoc.id === item.id}
                  className="shrink-0 inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white disabled:opacity-40 transition cursor-pointer"
                >
                  <span>{currentDoc.id === item.id ? '表示中' : '読み込む'}</span>
                  {currentDoc.id !== item.id && <ArrowUpRight className="w-3.5 h-3.5" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Explanatory notes */}
      <div className="p-5 rounded-2xl bg-slate-100/80 border border-slate-200/60 text-slate-600 text-xs space-y-2">
        <h5 className="font-bold text-slate-800">自動形式判別について</h5>
        <p>
          Scribdには「スキャン画像のみで構成された資料」と「テキスト＋Webフォント＋図版で構成された資料」の2種類があります。どちらの形式も自動で判別し、テキスト型資料ではScribd専用のWOFF2フォントと背景図版を合成して正確に再現・PDF出力します。
        </p>
      </div>
    </div>
  );
};
