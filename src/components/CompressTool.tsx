import { useEffect, useState } from 'react';
import { Minimize2, Download, Save, RotateCcw, CheckCircle2, FileText } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ActiveDocumentPayload, StoredDocument } from '../types/pdf';
import { compressPdf, CompressResult, destroyPdfProxy, loadPdfProxy } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { downloadBytes, formatBytes, stripPdfExt } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';
import { PdfPageCanvas } from './PdfPageCanvas';

type PresetId = 'balanced' | 'high' | 'extreme' | 'custom';

const PRESETS: Record<Exclude<PresetId, 'custom'>, { label: string; desc: string; scale: number; quality: number; grayscale: boolean }> = {
  high: {
    label: 'High Quality',
    desc: 'Light compression, crisp detail for printing',
    scale: 1.5,
    quality: 0.78,
    grayscale: false,
  },
  balanced: {
    label: 'Recommended',
    desc: 'Balanced size & sharp screen readability',
    scale: 1.2,
    quality: 0.56,
    grayscale: false,
  },
  extreme: {
    label: 'Maximum Shrink',
    desc: 'Smallest file size for email & WhatsApp',
    scale: 0.9,
    quality: 0.36,
    grayscale: true,
  },
};

interface CompressToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onBack: () => void;
  onSaveDocument: (
    name: string,
    bytes: Uint8Array,
    category: 'compressed',
    pageCount: number,
    originalSizeBytes?: number
  ) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function CompressTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onBack,
  onSaveDocument,
  onToast,
}: CompressToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [proxy, setProxy] = useState<PDFDocumentProxy | null>(null);
  const [preset, setPreset] = useState<PresetId>('balanced');
  const [scale, setScale] = useState(PRESETS.balanced.scale);
  const [quality, setQuality] = useState(PRESETS.balanced.quality);
  const [grayscale, setGrayscale] = useState(PRESETS.balanced.grayscale);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [result, setResult] = useState<CompressResult | null>(null);
  const [resultProxy, setResultProxy] = useState<PDFDocumentProxy | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (initialDoc) {
      setSource(initialDoc);
      setResult(null);
    }
  }, [initialDoc]);

  useEffect(() => {
    let active = true;
    let created: PDFDocumentProxy | null = null;
    if (!source) {
      setProxy(null);
      return;
    }
    loadPdfProxy(source.bytes)
      .then((p) => {
        if (!active) {
          destroyPdfProxy(p);
          return;
        }
        created = p;
        setProxy(p);
      })
      .catch(() => onToast('Could not open this PDF file.', 'error'));

    return () => {
      active = false;
      destroyPdfProxy(created);
    };
  }, [source]);

  useEffect(() => {
    let active = true;
    let created: PDFDocumentProxy | null = null;
    if (!result) {
      setResultProxy(null);
      return;
    }
    loadPdfProxy(result.bytes)
      .then((p) => {
        if (!active) {
          destroyPdfProxy(p);
          return;
        }
        created = p;
        setResultProxy(p);
      })
      .catch(() => {});

    return () => {
      active = false;
      destroyPdfProxy(created);
    };
  }, [result]);

  const applyPreset = (id: Exclude<PresetId, 'custom'>) => {
    setPreset(id);
    setScale(PRESETS[id].scale);
    setQuality(PRESETS[id].quality);
    setGrayscale(PRESETS[id].grayscale);
    setResult(null);
  };

  const handleFile = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    try {
      const bytes = await fileToUint8Array(file);
      setSource({ name: file.name, bytes });
      setResult(null);
    } catch {
      onToast('Unable to read the selected PDF.', 'error');
    }
  };

  const handleCompress = async () => {
    if (!source) return;
    setRunning(true);
    setProgress({ current: 0, total: proxy?.numPages || 1 });
    try {
      const res = await compressPdf(
        source.bytes,
        { scale, quality, grayscale },
        (current, total) => setProgress({ current, total })
      );
      setResult(res);
      if (res.savedPercent > 0) {
        onToast(`Reduced file size by ${res.savedPercent}%`, 'success');
      } else {
        onToast('Document is already compact — optimized structure applied.', 'info');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Compression failed', 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async (shouldDownload: boolean) => {
    if (!source || !result) return;
    const outName = `${stripPdfExt(source.name)}-compressed.pdf`;
    try {
      await onSaveDocument(outName, result.bytes, 'compressed', result.pageCount, result.originalSize);
      if (shouldDownload) downloadBytes(result.bytes, outName);
      onToast(shouldDownload ? `Downloaded ${outName}` : `Saved ${outName} to My Files`, 'success');
    } catch {
      onToast('Failed to save compressed PDF.', 'error');
    }
  };

  return (
    <div>
      <ToolHeader
        title="Compress PDF"
        description="Shrink oversized PDF files locally while balancing visual sharpness and file size."
        onBack={onBack}
        actions={
          source && (
            <button
              type="button"
              onClick={() => {
                setSource(null);
                setResult(null);
              }}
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
          title="Select a PDF to compress"
          subtitle="Pick any large PDF report, scan, or brochure. All compression executes privately inside your browser."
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
            if (payload) {
              setSource(payload);
              setResult(null);
            }
          }}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Preview Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {source.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {proxy ? `${proxy.numPages} ${proxy.numPages === 1 ? 'page' : 'pages'} · ` : ''}
                  Original size: {formatBytes(source.bytes.byteLength)}
                </p>
              </div>
            </div>

            {result && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-5">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {result.savedPercent > 0
                          ? `Reduced by ${result.savedPercent}%`
                          : 'Optimization complete'}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums mt-0.5">
                        {formatBytes(result.originalSize)} → {formatBytes(result.compressedSize)}
                        {result.usedStructuralFallback ? ' · Structural stream optimization used' : ''}
                      </p>
                    </div>
                  </div>
                  <p className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {result.savedPercent > 0 ? `-${result.savedPercent}%` : formatBytes(result.compressedSize)}
                  </p>
                </div>

                <div className="mt-4 h-2.5 rounded-full bg-emerald-200/70 dark:bg-emerald-900/50 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500 rounded-full transition-all"
                    style={{
                      width: `${Math.max(8, Math.min(100, (result.compressedSize / Math.max(result.originalSize, 1)) * 100))}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                  Bar shows remaining file size relative to original document.
                </p>
              </div>
            )}

            {/* Visual Page Preview */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                {resultProxy ? 'Compressed Page 1 Preview' : 'Original Page 1 Preview'}
              </p>
              <div className="bg-slate-100 dark:bg-slate-950 rounded-xl p-4 flex items-center justify-center min-h-[300px]">
                {resultProxy ? (
                  <PdfPageCanvas proxy={resultProxy} pageNumber={1} scale={0.75} className="rounded shadow-sm" />
                ) : proxy ? (
                  <PdfPageCanvas proxy={proxy} pageNumber={1} scale={0.75} className="rounded shadow-sm" />
                ) : (
                  <div className="text-sm text-slate-400">Loading preview…</div>
                )}
              </div>
            </div>
          </div>

          {/* Controls Column */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Compression Level
              </h2>
              <div className="space-y-2">
                {(Object.keys(PRESETS) as Array<Exclude<PresetId, 'custom'>>).map((id) => {
                  const p = PRESETS[id];
                  const active = preset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => applyPreset(id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-red-600 bg-red-50/60 dark:bg-red-950/25'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {p.label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {Math.round(p.quality * 100)}% quality
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{p.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                <span className="flex justify-between mb-1.5">
                  <span>Image Quality</span>
                  <span className="font-mono tabular-nums text-slate-500">{Math.round(quality * 100)}%</span>
                </span>
                <input
                  type="range"
                  min={25}
                  max={90}
                  value={Math.round(quality * 100)}
                  onChange={(e) => {
                    setPreset('custom');
                    setQuality(Number(e.target.value) / 100);
                    setResult(null);
                  }}
                  className="w-full accent-red-600"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                <span className="flex justify-between mb-1.5">
                  <span>Resolution Scale</span>
                  <span className="font-mono tabular-nums text-slate-500">{scale.toFixed(2)}x</span>
                </span>
                <input
                  type="range"
                  min={75}
                  max={180}
                  step={5}
                  value={Math.round(scale * 100)}
                  onChange={(e) => {
                    setPreset('custom');
                    setScale(Number(e.target.value) / 100);
                    setResult(null);
                  }}
                  className="w-full accent-red-600"
                />
              </label>

              <label className="flex items-center gap-3 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={grayscale}
                  onChange={(e) => {
                    setPreset('custom');
                    setGrayscale(e.target.checked);
                    setResult(null);
                  }}
                  className="w-4 h-4 accent-red-600 rounded"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">
                  Convert to grayscale for extra savings
                </span>
              </label>
            </div>

            {running && (
              <div className="space-y-2 pt-2">
                <div className="flex justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>Compressing pages…</span>
                  <span>
                    {progress.current} / {progress.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-red-600 transition-all"
                    style={{
                      width: `${progress.total ? (progress.current / progress.total) * 100 : 10}%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={running}
                onClick={handleCompress}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Minimize2 className="w-4 h-4" />
                {running ? 'Compressing…' : result ? 'Compress Again' : 'Compress PDF'}
              </button>

              {result && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    className="min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSave(false)}
                    className="min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    Save File
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
