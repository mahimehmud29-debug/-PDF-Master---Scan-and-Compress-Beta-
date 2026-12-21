import { useEffect, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Minimize2,
  PenTool,
  Printer,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ActiveDocumentPayload, AppView, StoredDocument } from '../types/pdf';
import { destroyPdfProxy, loadPdfProxy, renderPageThumbnailDataUrl } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { cloneBytes, downloadBytes, formatBytes } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';
import { PdfPageCanvas } from './PdfPageCanvas';

interface ViewerToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onSendToTool: (doc: ActiveDocumentPayload, tool: AppView) => void;
  onBack: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ViewerTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onSendToTool,
  onBack,
  onToast,
}: ViewerToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [proxy, setProxy] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [rotation, setRotation] = useState(0);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (initialDoc) {
      setSource(initialDoc);
      setPageNumber(1);
      setRotation(0);
    }
  }, [initialDoc]);

  useEffect(() => {
    let active = true;
    let created: PDFDocumentProxy | null = null;
    if (!source) {
      setProxy(null);
      setThumbs([]);
      return;
    }

    loadPdfProxy(source.bytes)
      .then(async (p) => {
        if (!active) {
          destroyPdfProxy(p);
          return;
        }
        created = p;
        setProxy(p);
        setPageNumber(1);

        const maxThumbs = Math.min(p.numPages, 24);
        const list: string[] = [];
        for (let i = 1; i <= maxThumbs; i++) {
          if (!active) break;
          list.push(await renderPageThumbnailDataUrl(p, i, 120));
        }
        if (active) setThumbs(list);
      })
      .catch(() => onToast('Unable to open this PDF.', 'error'));

    return () => {
      active = false;
      destroyPdfProxy(created);
    };
  }, [source]);

  const handlePrint = () => {
    if (!source) return;
    const copy = cloneBytes(source.bytes);
    const blob = new Blob([copy.buffer as ArrayBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      iframe.contentWindow?.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
        URL.revokeObjectURL(url);
      }, 60_000);
    };
  };

  return (
    <div>
      <ToolHeader
        title="PDF Reader"
        description="Read, zoom, jump between pages, rotate, print, or jump straight to editing."
        onBack={onBack}
        actions={
          source && (
            <>
              <button
                type="button"
                onClick={() => onSendToTool(source, 'compress')}
                className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Compress
              </button>
              <button
                type="button"
                onClick={() => onSendToTool(source, 'sign')}
                className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" />
                Sign
              </button>
              <button
                type="button"
                onClick={() => downloadBytes(source.bytes, source.name)}
                className="min-h-[38px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </>
          )
        }
      />

      {!source ? (
        <DropZone
          accept="application/pdf,.pdf"
          title="Open a PDF to read"
          subtitle="Fast mobile and desktop PDF viewer with smooth page navigation, zoom controls, and print support."
          buttonLabel="Choose PDF"
          onFilesSelected={async (files) => {
            if (!files[0]) return;
            const bytes = await fileToUint8Array(files[0]);
            setSource({ name: files[0].name, bytes });
          }}
          sampleLoading={sampleLoading}
          onTrySample={async () => {
            setSampleLoading(true);
            try {
              setSource(await onTrySample());
            } finally {
              setSampleLoading(false);
            }
          }}
          recentDocs={recentDocs}
          onPickRecent={async (doc) => {
            const payload = await onPickRecent(doc);
            if (payload) setSource(payload);
          }}
        />
      ) : (
        <div className="space-y-4">
          {/* Reader Control Bar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSource(null)}
                aria-label="Open another file"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate max-w-[200px] sm:max-w-[280px]">
                  {source.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatBytes(source.bytes.byteLength)}
                </p>
              </div>
            </div>

            {proxy && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pageNumber <= 1}
                  onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={proxy.numPages}
                  value={pageNumber}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (!Number.isNaN(n)) setPageNumber(Math.max(1, Math.min(proxy.numPages, n)));
                  }}
                  className="w-12 h-8 text-center font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white tabular-nums"
                />
                <span className="text-xs text-slate-500 font-mono tabular-nums">/ {proxy.numPages}</span>
                <button
                  type="button"
                  disabled={pageNumber >= proxy.numPages}
                  onClick={() => setPageNumber((p) => Math.min(proxy.numPages, p + 1))}
                  aria-label="Next page"
                  className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
                aria-label="Zoom out"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono tabular-nums w-11 text-center text-slate-600 dark:text-slate-400">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.15).toFixed(2))))}
                aria-label="Zoom in"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                aria-label="Rotate view"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handlePrint}
                aria-label="Print PDF"
                className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {thumbs.length > 1 && (
              <aside className="hidden lg:flex lg:col-span-2 flex-col gap-2.5 max-h-[680px] overflow-y-auto pr-1">
                {thumbs.map((url, idx) => {
                  const num = idx + 1;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPageNumber(num)}
                      className={`rounded-xl border p-1.5 bg-white dark:bg-slate-900 transition-colors cursor-pointer ${
                        pageNumber === num
                          ? 'border-red-600'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <img src={url} alt={`Page ${num}`} className="w-full h-auto rounded bg-white" />
                      <span className="block text-[10px] font-mono text-slate-500 mt-1 tabular-nums">
                        {num}
                      </span>
                    </button>
                  );
                })}
              </aside>
            )}

            <div
              className={`${
                thumbs.length > 1 ? 'lg:col-span-10' : 'lg:col-span-12'
              } rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-200/70 dark:bg-slate-950 p-4 sm:p-6 overflow-auto min-h-[480px] max-h-[760px] flex justify-center`}
            >
              {proxy ? (
                <div className="inline-block shadow-md rounded overflow-hidden bg-white self-start">
                  <PdfPageCanvas proxy={proxy} pageNumber={pageNumber} scale={scale} rotation={rotation} />
                </div>
              ) : (
                <div className="py-24 text-sm text-slate-500">Rendering document…</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
