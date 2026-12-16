import React from 'react';
import { DownloadProgress } from '../types';
import { Loader2, CheckCircle2, AlertCircle, X, FileDown, ExternalLink } from 'lucide-react';

interface DownloadProgressModalProps {
  progress: DownloadProgress | null;
  onCancel: () => void;
  onClose: () => void;
}

export const DownloadProgressModal: React.FC<DownloadProgressModalProps> = ({
  progress,
  onCancel,
  onClose
}) => {
  if (!progress || progress.status === 'idle') return null;

  const isCompleted = progress.status === 'completed';
  const isError = progress.status === 'error';
  const inProgress = progress.status === 'downloading' || progress.status === 'compiling';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 relative">
        {/* Close button if finished or error */}
        {(isCompleted || isError) && (
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="text-center">
          {/* Status Icon */}
          <div className="mx-auto flex items-center justify-center w-14 h-14 rounded-2xl mb-4">
            {inProgress && (
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center ring-8 ring-blue-50/50">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>
            )}
            {isCompleted && (
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center ring-8 ring-emerald-50/50">
                <CheckCircle2 className="w-7 h-7" />
              </div>
            )}
            {isError && (
              <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center ring-8 ring-rose-50/50">
                <AlertCircle className="w-7 h-7" />
              </div>
            )}
          </div>

          <h3 className="text-lg font-bold text-slate-900 mb-1">
            {inProgress && 'PDFファイルを生成中'}
            {isCompleted && 'PDFダウンロードが完了しました'}
            {isError && '生成中にエラーが発生しました'}
          </h3>

          <p className="text-xs sm:text-sm text-slate-600 mb-5 min-h-[20px]">
            {progress.message || (isError ? progress.error : '')}
          </p>

          {/* Progress Bar */}
          {inProgress && (
            <div className="space-y-2 mb-6">
              <div className="flex justify-between text-xs font-semibold text-slate-700">
                <span>進捗率</span>
                <span>{progress.percent}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden p-0.5">
                <div
                  className="bg-linear-to-r from-blue-500 to-indigo-600 h-2 rounded-full transition-all duration-300 ease-out"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>
                  処理中: {progress.currentPage} / {progress.totalPages} ページ
                </span>
                <span>{progress.status === 'compiling' ? 'PDF保存中' : '高画質スキャン取得中'}</span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col items-center gap-3">
            {inProgress && (
              <button
                onClick={onCancel}
                className="px-5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                キャンセル
              </button>
            )}

            {isCompleted && (progress.serverDownloadUrl || progress.downloadUrl) && (
              <div className="w-full space-y-2.5">
                {progress.serverDownloadUrl && (
                  <a
                    href={progress.serverDownloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center space-x-2 px-5 py-3 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-98 rounded-xl shadow-md shadow-emerald-600/20 transition"
                  >
                    <FileDown className="w-4 h-4 shrink-0" />
                    <span>
                      PDFをダウンロード（別タブ保存）
                      {progress.fileSizeBytes
                        ? ` ・ ${(progress.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB`
                        : ''}
                    </span>
                  </a>
                )}

                {progress.serverViewUrl && (
                  <a
                    href={progress.serverViewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center space-x-2 px-5 py-2.5 text-xs sm:text-sm font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl transition"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>ブラウザでPDFを開く（閲覧して保存）</span>
                  </a>
                )}

                {progress.downloadUrl && (
                  <a
                    href={progress.downloadUrl}
                    download={progress.filename || 'document.pdf'}
                    className="w-full inline-flex items-center justify-center space-x-1.5 px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                  >
                    <FileDown className="w-3.5 h-3.5 shrink-0" />
                    <span>この画面から直接保存する</span>
                  </a>
                )}

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  埋め込み画面内で自動保存がブロックされる場合は、上の緑の「別タブ保存」または「ブラウザでPDFを開く」を押してください。
                </p>
              </div>
            )}

            {isCompleted && (
              <button
                onClick={onClose}
                className="inline-flex items-center space-x-1.5 px-6 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                <span>閉じる</span>
              </button>
            )}

            {isError && (
              <div className="space-y-2 w-full">
                {progress.error && (
                  <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 break-words">
                    {progress.error}
                  </p>
                )}
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 rounded-xl transition border border-slate-200 cursor-pointer"
                >
                  閉じる
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
