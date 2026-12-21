import { useEffect, useState } from 'react';
import { Download, RotateCcw, FileImage } from 'lucide-react';
import { ActiveDocumentPayload, StoredDocument } from '../types/pdf';
import { convertPdfToImages, getPdfPageCount } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { downloadDataUrl, stripPdfExt } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';

interface PdfToImagesToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onBack: () => void;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function PdfToImagesTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onBack,
  onToast,
}: PdfToImagesToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [pageCount, setPageCount] = useState(0);
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [scale, setScale] = useState(1.6);
  const [converting, setConverting] = useState(false);
  const [outputs, setOutputs] = useState<Array<{ pageNumber: number; dataUrl: string; width: number; height: number }>>([]);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (initialDoc) {
      setSource(initialDoc);
      setOutputs([]);
    }
  }, [initialDoc]);

  useEffect(() => {
    if (!source) {
      setPageCount(0);
      return;
    }
    getPdfPageCount(source.bytes).then(setPageCount).catch(() => {});
  }, [source]);

  const handleConvert = async () => {
    if (!source) return;
    setConverting(true);
    try {
      const results = await convertPdfToImages(source.bytes, format, scale);
      setOutputs(results);
      onToast(`Converted ${results.length} ${results.length === 1 ? 'page' : 'pages'} to ${format.toUpperCase()}`, 'success');
    } catch {
      onToast('Failed to convert PDF pages.', 'error');
    } finally {
      setConverting(false);
    }
  };

  const downloadAll = () => {
    if (!source) return;
    const base = stripPdfExt(source.name);
    outputs.forEach((img) => {
      downloadDataUrl(img.dataUrl, `${base}-page-${img.pageNumber}.${format === 'png' ? 'png' : 'jpg'}`);
    });
  };

  return (
    <div>
      <ToolHeader
        title="PDF to Images"
        description="Render PDF pages into crisp PNG or JPG image files for easy sharing."
        onBack={onBack}
        actions={
          source && (
            <button
              type="button"
              onClick={() => {
                setSource(null);
                setOutputs([]);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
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
          title="Select a PDF to convert"
          subtitle="Turn every page of your PDF document into high-resolution PNG or JPG images."
          buttonLabel="Choose PDF"
          onFilesSelected={async (files) => {
            if (!files[0]) return;
            const bytes = await fileToUint8Array(files[0]);
            setSource({ name: files[0].name, bytes });
            setOutputs([]);
          }}
          sampleLoading={sampleLoading}
          onTrySample={async () => {
            setSampleLoading(true);
            try {
              setSource(await onTrySample());
              setOutputs([]);
            } finally {
              setSampleLoading(false);
            }
          }}
          recentDocs={recentDocs}
          onPickRecent={async (doc) => {
            const payload = await onPickRecent(doc);
            if (payload) {
              setSource(payload);
              setOutputs([]);
            }
          }}
        />
      ) : (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{source.name}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {pageCount} {pageCount === 1 ? 'page' : 'pages'} ready to export
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {(['png', 'jpeg'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setFormat(fmt)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium uppercase cursor-pointer ${
                      format === fmt
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                  </button>
                ))}
              </div>

              <select
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value={1.0}>Standard (1x)</option>
                <option value={1.6}>High (1.6x)</option>
                <option value={2.2}>Ultra Crisp (2.2x)</option>
              </select>

              <button
                type="button"
                disabled={converting}
                onClick={handleConvert}
                className="min-h-[40px] px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <FileImage className="w-4 h-4" />
                {converting ? 'Converting…' : 'Convert Pages'}
              </button>

              {outputs.length > 0 && (
                <button
                  type="button"
                  onClick={downloadAll}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download All ({outputs.length})
                </button>
              )}
            </div>
          </div>

          {outputs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {outputs.map((img) => (
                <div
                  key={img.pageNumber}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-col"
                >
                  <div className="aspect-[3/4] rounded-xl bg-slate-100 dark:bg-slate-950 overflow-hidden mb-3">
                    <img
                      src={img.dataUrl}
                      alt={`Converted page ${img.pageNumber}`}
                      className="w-full h-full object-contain bg-white"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      Page {img.pageNumber} · {img.width}×{img.height}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrl(
                          img.dataUrl,
                          `${stripPdfExt(source.name)}-page-${img.pageNumber}.${format === 'png' ? 'png' : 'jpg'}`
                        )
                      }
                      aria-label={`Download page ${img.pageNumber}`}
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
