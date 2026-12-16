import React, { useState, useRef, useCallback } from 'react';
import { Header } from './components/Header';
import { DownloadHub } from './components/DownloadHub';
import { DocumentViewer } from './components/DocumentViewer';
import { UrlExtractor } from './components/UrlExtractor';
import { DownloadProgressModal } from './components/DownloadProgressModal';
import { ThumbnailDrawer } from './components/ThumbnailDrawer';
import { ScribdDocument, DownloadProgress, QualityMode, DocumentHistoryItem } from './types';
import defaultDocData from './data/blueChartDoc.json';
import { generateAndDownloadPdf, prepareServerPdfDownload } from './utils/pdfGenerator';
import { printHybridPagesToVectorPdf } from './utils/scribdHtmlRenderer';

const HISTORY_STORAGE_KEY = 'doc_extractor_history_v1';

export default function App() {
  const [currentTab, setCurrentTab] = useState<'download' | 'viewer' | 'extractor'>('download');
  const [document, setDocument] = useState<ScribdDocument>({
    ...(defaultDocData as unknown as ScribdDocument),
    docType: 'image'
  });
  const [viewerPage, setViewerPage] = useState<number>(1);
  const [isThumbnailDrawerOpen, setIsThumbnailDrawerOpen] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
  const [qualityMode, setQualityMode] = useState<QualityMode>('super');

  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [extractSuccess, setExtractSuccess] = useState<string | null>(null);

  const [history, setHistory] = useState<DocumentHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  const saveToHistory = useCallback((doc: ScribdDocument) => {
    setHistory(prev => {
      const entry: DocumentHistoryItem = {
        id: doc.id,
        title: doc.title,
        url: doc.originalUrl,
        totalPages: doc.totalPages,
        source: doc.source,
        docType: doc.docType,
        loadedAt: new Date().toISOString()
      };
      const filtered = prev.filter(item => item.id !== doc.id);
      const updated = [entry, ...filtered].slice(0, 10);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage quota errors
      }
      return updated;
    });
  }, []);

  const handleExtractUrl = useCallback(
    async (rawUrl: string) => {
      if (!rawUrl.trim()) return;
      setIsExtracting(true);
      setExtractError(null);
      setExtractSuccess(null);

      try {
        const res = await fetch('/api/scribd/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: rawUrl.trim() })
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'ドキュメントの解析に失敗しました。');
        }

        const loadedDoc: ScribdDocument = data;
        setDocument(loadedDoc);
        setViewerPage(1);
        saveToHistory(loadedDoc);
        setExtractSuccess(
          `「${loadedDoc.title}」（全${loadedDoc.totalPages}ページ）を読み込みました！`
        );
        setCurrentTab('download');
      } catch (err: any) {
        setExtractError(err.message || '通信エラーが発生しました。');
      } finally {
        setIsExtracting(false);
      }
    },
    [saveToHistory]
  );

  const handleResetToBlueChart = useCallback(() => {
    setDocument({
      ...(defaultDocData as unknown as ScribdDocument),
      docType: 'image'
    });
    setViewerPage(1);
    setExtractError(null);
    setExtractSuccess(null);
    setCurrentTab('download');
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleOpenViewer = (page?: number) => {
    if (page) setViewerPage(page);
    setCurrentTab('viewer');
  };

  const revokeActiveBlobUrl = useCallback((progress: DownloadProgress | null) => {
    if (progress?.downloadUrl && progress.downloadUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(progress.downloadUrl);
      } catch {
        // ignore
      }
    }
  }, []);

  const handleCloseProgressModal = useCallback(() => {
    setDownloadProgress(prev => {
      revokeActiveBlobUrl(prev);
      return null;
    });
  }, [revokeActiveBlobUrl]);

  const handleDownloadRange = async (startPage: number, endPage: number, label?: string) => {
    if (downloadProgress?.status === 'downloading' || downloadProgress?.status === 'compiling') {
      return;
    }

    revokeActiveBlobUrl(downloadProgress);
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    try {
      await generateAndDownloadPdf({
        pages: document.pages,
        title: `${document.title}${label ? `_${label}` : ''}`,
        docType: document.docType,
        fonts: document.fonts,
        fontCssUrls: document.fontCssUrls,
        startPage,
        endPage,
        qualityMode,
        signal: abortController.signal,
        onProgress: progress => {
          setDownloadProgress(progress);
        }
      });
    } catch (err: any) {
      if (err.message === 'キャンセルされました' || abortController.signal.aborted) {
        setDownloadProgress(null);
      } else {
        setDownloadProgress({
          status: 'error',
          currentPage: 0,
          totalPages: 0,
          percent: 0,
          message: 'PDF生成中にエラーが発生しました',
          error: err.message || '不明なエラー'
        });
      }
    }
  };

  const handleDirectServerDownload = async (startPage: number, endPage: number, label?: string) => {
    if (downloadProgress?.status === 'downloading' || downloadProgress?.status === 'compiling') {
      return;
    }
    revokeActiveBlobUrl(downloadProgress);
    const total = endPage - startPage + 1;
    try {
      setDownloadProgress({
        status: 'compiling',
        currentPage: total,
        totalPages: total,
        percent: 50,
        message: 'サーバー側で非圧縮PDFを準備しています...'
      });
      const { downloadUrl, viewUrl, filename, fileSizeBytes } = await prepareServerPdfDownload(
        document.pages,
        `${document.title}${label ? `_${label}` : ''}`,
        startPage,
        endPage
      );
      setDownloadProgress({
        status: 'completed',
        currentPage: total,
        totalPages: total,
        percent: 100,
        message: 'サーバーPDFの準備が完了しました！下のボタンから保存または開くことができます。',
        serverDownloadUrl: downloadUrl,
        serverViewUrl: viewUrl,
        filename,
        fileSizeBytes
      });
    } catch (err: any) {
      setDownloadProgress({
        status: 'error',
        currentPage: 0,
        totalPages: 0,
        percent: 0,
        message: 'サーバーPDF準備エラー',
        error: err.message || '不明なエラー'
      });
    }
  };

  const handlePrintVectorPdf = async (startPage: number, endPage: number) => {
    if (downloadProgress?.status === 'downloading' || downloadProgress?.status === 'compiling') {
      return;
    }
    try {
      setDownloadProgress({
        status: 'downloading',
        currentPage: 0,
        totalPages: endPage - startPage + 1,
        percent: 5,
        message: 'ベクター印刷用ページとWebフォントを準備中...'
      });
      await printHybridPagesToVectorPdf(document, startPage, endPage, (curr, total) => {
        const pct = Math.min(95, Math.round((curr / total) * 90));
        setDownloadProgress({
          status: 'downloading',
          currentPage: curr,
          totalPages: total,
          percent: pct,
          message: `ページ読み込み中: ${curr} / ${total}`
        });
      });
      setDownloadProgress(null);
    } catch (err: any) {
      setDownloadProgress({
        status: 'error',
        currentPage: 0,
        totalPages: 0,
        percent: 0,
        message: '印刷データの準備に失敗しました',
        error: err.message || '不明なエラー'
      });
    }
  };

  const handleCancelDownload = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setDownloadProgress(null);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      <Header
        currentTab={currentTab}
        onTabChange={tab => {
          setExtractError(null);
          setCurrentTab(tab);
        }}
        document={document}
        onQuickDownloadAll={() =>
          handleDownloadRange(1, document.totalPages, `全${document.totalPages}ページ一括`)
        }
        onQuickExtractUrl={handleExtractUrl}
        isDownloading={
          downloadProgress?.status === 'downloading' || downloadProgress?.status === 'compiling'
        }
        isExtracting={isExtracting}
        extractError={currentTab !== 'extractor' ? extractError : null}
      />

      <main className="flex-1">
        {currentTab === 'download' && (
          <DownloadHub
            document={document}
            qualityMode={qualityMode}
            onQualityModeChange={setQualityMode}
            onDownloadRange={handleDownloadRange}
            onDirectServerDownload={handleDirectServerDownload}
            onPrintVectorPdf={handlePrintVectorPdf}
            onOpenViewer={handleOpenViewer}
            onGoToExtractor={() => setCurrentTab('extractor')}
            isDownloading={
              downloadProgress?.status === 'downloading' || downloadProgress?.status === 'compiling'
            }
          />
        )}

        {currentTab === 'viewer' && (
          <DocumentViewer
            document={document}
            initialPage={viewerPage}
            onDownloadRange={handleDownloadRange}
            onOpenThumbnailDrawer={() => setIsThumbnailDrawerOpen(true)}
          />
        )}

        {currentTab === 'extractor' && (
          <UrlExtractor
            currentDoc={document}
            history={history}
            onExtractUrl={handleExtractUrl}
            onResetToBlueChart={handleResetToBlueChart}
            onClearHistory={handleClearHistory}
            isLoading={isExtracting}
            error={extractError}
            successMessage={extractSuccess}
          />
        )}
      </main>

      <DownloadProgressModal
        progress={downloadProgress}
        onCancel={handleCancelDownload}
        onClose={handleCloseProgressModal}
      />

      <ThumbnailDrawer
        isOpen={isThumbnailDrawerOpen}
        onClose={() => setIsThumbnailDrawerOpen(false)}
        document={document}
        currentPage={viewerPage}
        onSelectPage={page => {
          setViewerPage(page);
          if (currentTab !== 'viewer') setCurrentTab('viewer');
        }}
      />
    </div>
  );
}
