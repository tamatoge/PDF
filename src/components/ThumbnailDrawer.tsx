import React from 'react';
import { X, FileText } from 'lucide-react';
import { ScribdDocument } from '../types';

interface ThumbnailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  document: ScribdDocument;
  currentPage: number;
  onSelectPage: (page: number) => void;
}

export const ThumbnailDrawer: React.FC<ThumbnailDrawerProps> = ({
  isOpen,
  onClose,
  document,
  currentPage,
  onSelectPage
}) => {
  if (!isOpen) return null;

  const isHybrid = document.docType === 'hybrid';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md sm:max-w-lg bg-slate-900 h-full shadow-2xl border-l border-slate-800 flex flex-col text-white">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm sm:text-base text-white">全ページ一覧</h3>
            <p className="text-xs text-slate-400">全{document.totalPages}ページ（クリックして即座にジャンプ）</p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thumbnail Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {document.pages.map(page => {
              const isSelected = page.pageNum === currentPage;
              const showImg = Boolean(page.imageUrl) && !isHybrid;

              return (
                <button
                  key={page.pageNum}
                  onClick={() => {
                    onSelectPage(page.pageNum);
                    onClose();
                  }}
                  className={`flex flex-col text-left rounded-xl overflow-hidden border transition group relative cursor-pointer ${
                    isSelected
                      ? 'border-blue-500 ring-2 ring-blue-500/50 bg-blue-950/40'
                      : 'border-slate-800 hover:border-slate-600 bg-slate-950/50'
                  }`}
                >
                  <div className="relative aspect-3/4 w-full bg-slate-800 flex items-center justify-center overflow-hidden">
                    {showImg ? (
                      <img
                        src={page.imageUrl}
                        alt={`Page ${page.pageNum}`}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-500 p-3 text-center">
                        <FileText className="w-7 h-7 mb-1.5 text-slate-600 group-hover:text-blue-400 transition" />
                        <span className="text-xs font-bold text-slate-400">Page {page.pageNum}</span>
                      </div>
                    )}
                    <div className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-slate-950/80 text-[10px] font-mono font-bold text-white backdrop-blur-xs">
                      p.{page.pageNum}
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 text-xs text-slate-400 group-hover:text-slate-200 font-medium truncate flex items-center justify-between">
                    <span>{page.pageNum} 頁</span>
                    <span className="text-[10px] text-slate-500">{page.width}x{page.height}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
