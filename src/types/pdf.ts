export type AppView =
  | 'home'
  | 'tools'
  | 'files'
  | 'scan'
  | 'img2pdf'
  | 'compress'
  | 'merge'
  | 'split'
  | 'organize'
  | 'watermark'
  | 'sign'
  | 'viewer'
  | 'pdf2img'
  | 'metadata';

export type DocumentCategory = 'scanned' | 'compressed' | 'merged' | 'edited' | 'imported';

export interface StoredDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  pageCount: number;
  sizeBytes: number;
  originalSizeBytes?: number;
  createdAt: number;
  updatedAt: number;
}

export interface StorageStats {
  totalFiles: number;
  totalPages: number;
  totalSizeBytes: number;
  totalBytesSaved: number;
}

export type ScanFilter = 'original' | 'magic' | 'grayscale' | 'bw';

export interface ScannedPage {
  id: string;
  originalDataUrl: string;
  processedDataUrl: string;
  filter: ScanFilter;
  brightness: number; // -50 to 50
  contrast: number;   // -50 to 50
  rotation: number;   // 0, 90, 180, 270
  crop: {
    x: number; // 0..1
    y: number; // 0..1
    w: number; // 0..1
    h: number; // 0..1
  };
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface ActiveDocumentPayload {
  name: string;
  bytes: Uint8Array;
  category?: DocumentCategory;
  id?: string;
}

export interface SignaturePlacement {
  pageNumber: number; // 1-indexed
  xRatio: number;     // 0..1 from left
  yRatio: number;     // 0..1 from top
  widthRatio: number; // 0..1 of page width
  dataUrl: string;
}
