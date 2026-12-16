export interface ScribdFont {
  id: number;
  shortstyle: string;
  family: string;
  fallback: string;
  weight: string;
  style: string;
  url: string;
}

export interface PageItem {
  pageNum: number;
  width: number;
  height: number;
  imageUrl: string;
  jsonpUrl?: string;
  htmlContent?: string;
  hasTextLayer?: boolean;
}

export interface ScribdDocument {
  id: string;
  title: string;
  originalTitle?: string;
  pageCount: number;
  totalPages: number;
  originalUrl: string;
  source: 'Scribd' | 'SlideShare' | string;
  docType?: 'image' | 'hybrid' | 'slideshare';
  assetPrefix?: string;
  fonts?: ScribdFont[];
  fontCssUrls?: string[];
  pages: PageItem[];
}

export interface DocumentHistoryItem {
  id: string;
  title: string;
  url: string;
  totalPages: number;
  source: string;
  docType?: string;
  loadedAt: string;
}

export interface ChapterPreset {
  id: string;
  title: string;
  subtitle: string;
  startPage: number;
  endPage: number;
  badge?: string;
  description: string;
}

export type ViewMode = 'single' | 'spread' | 'scroll';
export type QualityMode = 'super' | 'enhanced' | 'original' | 'standard';

export interface ImageEnhancementOptions {
  contrast: number; // 100 is normal, 120 is high contrast
  brightness: number; // 100 is normal
  sharpness: boolean;
  monochrome: boolean; // Clean black and white scan
}

export interface DownloadProgress {
  status: 'idle' | 'downloading' | 'enhancing' | 'compiling' | 'completed' | 'error';
  currentPage: number;
  totalPages: number;
  percent: number;
  message: string;
  error?: string;
  downloadUrl?: string;
  serverDownloadUrl?: string;
  serverViewUrl?: string;
  filename?: string;
  fileSizeBytes?: number;
}
