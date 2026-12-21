import { useEffect, useState } from 'react';
import { Scissors, Download, Save, RotateCcw, Check } from 'lucide-react';
import { ActiveDocumentPayload, StoredDocument } from '../types/pdf';
import { destroyPdfProxy, extractPdfPages, loadPdfProxy, renderPageThumbnailDataUrl } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { downloadBytes, parsePageRanges, stripPdfExt } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';

interface SplitToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'edited', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function SplitTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onBack,
  onSaveDocument,
  onToast,
}: SplitToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [thumbnails, setThumbnails] = useState<Array<{ pageNumber: number; dataUrl: string }>>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [rangeText, setRangeText] = useState('');
  const [mode, setMode] = useState<'extract' | 'separate'>('extract');
  const [exporting, setExporting] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (initialDoc) setSource(initialDoc);
  }, [initialDoc]);

  useEffect(() => {
    let active = true;
    if (!source) {
      setThumbnails([]);
      setSelected(new Set());
      setRangeText('');
      return;
    }

    (async () => {
      setLoadingThumbs(true);
      try {
        const proxy = await loadPdfProxy(source.bytes);
        const list: Array<{ pageNumber: number; dataUrl: string }> = [];
        for (let i = 1; i <= proxy.numPages; i++) {
          if (!active) break;
          const dataUrl = await renderPageThumbnailDataUrl(proxy, i, 220);
          list.push({ pageNumber: i, dataUrl });
        }
        destroyPdfProxy(proxy);
        if (active) {
          setThumbnails(list);
          setSelected(new Set([1]));
          setRangeText('1');
        }
      } catch {
        onToast('Could not read pages from this PDF.', 'error');
      } finally {
        if (active) setLoadingThumbs(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [source]);

  const togglePage = (pageNum: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) next.delete(pageNum);
      else next.add(pageNum);
      const sorted = Array.from(next).sort((a, b) => a - b);
      setRangeText(sorted.join(', '));
      return next;
    });
  };

  const applyRangeText = (val: string) => {
    setRangeText(val);
    const parsed = parsePageRanges(val, thumbnails.length);
    setSelected(new Set(parsed));
  };

  const handleFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    try {
      const bytes = await fileToUint8Array(file);
      setSource({ name: file.name, bytes });
    } catch {
      onToast('Could not read selected file.', 'error');
    }
  };

  const handleExport = async (shouldDownload: boolean) => {
    if (!source || selected.size === 0) return;
    const pages = Array.from(selected).sort((a, b) => a - b);
    setExporting(true);
    try {
      if (mode === 'extract') {
        const bytes = await extractPdfPages(source.bytes, pages);
        const outName = `${stripPdfExt(source.name)}-extracted.pdf`;
        await onSaveDocument(outName, bytes, 'edited', pages.length);
        if (shouldDownload) downloadBytes(bytes, outName);
        onToast(`Extracted ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`, 'success');
      } else {
        for (const p of pages) {
          const bytes = await extractPdfPages(source.bytes, [p]);
          const outName = `${stripPdfExt(source.name)}-page-${p}.pdf`;
          await onSaveDocument(outName, bytes, 'edited', 1);
          if (shouldDownload) downloadBytes(bytes, outName);
        }
        onToast(`Split into ${pages.length} individual PDFs`, 'success');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Split failed', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <ToolHeader
        title="Split & Extract Pages"
        description="Select pages visually or enter page ranges to extract a smaller PDF or split into separate files."
        onBack={onBack}
        actions={
          source && (
            <button
              type="button"
              onClick={() => setSource(null)}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Change File
            </button>
          )
        }
      />

      {!source ? (
        <DropZone
          accept="application/pdf,.pdf"
          title="Select a PDF to split"
          subtitle="Pick any multi-page PDF to extract specific pages or split every page into its own document."
          buttonLabel="Choose PDF"
          onFilesSelected={handleFile}
          sampleLoading={sampleLoading}
          onTrySample={async () => {
            setSampleLoading(true);
            try {
              const sample = await onTrySample();
              setSource(sample);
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                {source.name} · <span className="font-mono tabular-nums text-slate-500">{selected.size} selected</span>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const all = new Set(thumbnails.map((t) => t.pageNumber));
                    setSelected(all);
                    setRangeText(thumbnails.length ? `1-${thumbnails.length}` : '');
                  }}
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(new Set());
                    setRangeText('');
                  }}
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            {loadingThumbs ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
                Rendering page thumbnails…
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {thumbnails.map((thumb) => {
                  const isSel = selected.has(thumb.pageNumber);
                  return (
                    <button
                      key={thumb.pageNumber}
                      type="button"
                      onClick={() => togglePage(thumb.pageNumber)}
                      className={`relative rounded-xl border p-2 bg-white dark:bg-slate-900 transition-colors cursor-pointer ${
                        isSel
                          ? 'border-red-600 ring-1 ring-red-600'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 mb-2">
                        <img
                          src={thumb.dataUrl}
                          alt={`Page ${thumb.pageNumber}`}
                          className="w-full h-full object-contain bg-white"
                        />
                      </div>
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          Page {thumb.pageNumber}
                        </span>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                            isSel
                              ? 'bg-red-600 border-red-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isSel && <Check className="w-3 h-3" />}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Page Range (e.g. 1-3, 5)
              <input
                type="text"
                value={rangeText}
                onChange={(e) => applyRangeText(e.target.value)}
                placeholder="1-2, 4"
                className="mt-1.5 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
              />
            </label>

            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">Output Mode</p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setMode('extract')}
                  className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    mode === 'extract'
                      ? 'border-red-600 bg-red-50/60 dark:bg-red-950/25'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-white">Extract into 1 PDF</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Combines selected pages into a single new document.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('separate')}
                  className={`w-full rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    mode === 'separate'
                      ? 'border-red-600 bg-red-50/60 dark:bg-red-950/25'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-white">Separate PDF per page</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Exports each selected page as its own file.
                  </p>
                </button>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={exporting || selected.size === 0}
                onClick={() => handleExport(true)}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Scissors className="w-4 h-4" />
                {exporting
                  ? 'Exporting…'
                  : mode === 'extract'
                    ? `Extract & Download (${selected.size})`
                    : `Split into ${selected.size} PDFs`}
              </button>
              <button
                type="button"
                disabled={exporting || selected.size === 0}
                onClick={() => handleExport(false)}
                className="w-full min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save to My Files
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
