import { useEffect, useState } from 'react';
import { Download, Save, RotateCcw, Stamp } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ActiveDocumentPayload, StoredDocument } from '../types/pdf';
import { applyWatermarkAndNumbers, destroyPdfProxy, loadPdfProxy, WatermarkOptions } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { downloadBytes, stripPdfExt } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';
import { PdfPageCanvas } from './PdfPageCanvas';

interface WatermarkToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'edited', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const COLOR_PRESETS = ['#DC2626', '#1E293B', '#0284C7', '#059669', '#6B7280'];

export function WatermarkTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onBack,
  onSaveDocument,
  onToast,
}: WatermarkToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [proxy, setProxy] = useState<PDFDocumentProxy | null>(null);
  const [saving, setSaving] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  const [opts, setOpts] = useState<WatermarkOptions>({
    enableWatermark: true,
    text: 'CONFIDENTIAL',
    opacity: 0.22,
    fontSize: 48,
    angle: -35,
    colorHex: '#DC2626',
    layout: 'center',
    enablePageNumbers: true,
    pageNumberFormat: 'pageOfTotal',
    pageNumberPosition: 'bottom-center',
    pageNumberColorHex: '#334155',
  });

  useEffect(() => {
    if (initialDoc) setSource(initialDoc);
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
      .catch(() => onToast('Unable to read PDF file.', 'error'));

    return () => {
      active = false;
      destroyPdfProxy(created);
    };
  }, [source]);

  const handleApply = async (shouldDownload: boolean) => {
    if (!source) return;
    if (!opts.enableWatermark && !opts.enablePageNumbers) {
      onToast('Enable watermark or page numbers first.', 'info');
      return;
    }
    setSaving(true);
    try {
      const outBytes = await applyWatermarkAndNumbers(source.bytes, opts);
      const outName = `${stripPdfExt(source.name)}-stamped.pdf`;
      await onSaveDocument(outName, outBytes, 'edited', proxy?.numPages || 1);
      if (shouldDownload) downloadBytes(outBytes, outName);
      onToast(shouldDownload ? `Downloaded ${outName}` : `Saved ${outName}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to apply stamp', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewPageNumLabel = proxy
    ? opts.pageNumberFormat === 'number'
      ? '1'
      : opts.pageNumberFormat === 'ofTotal'
        ? `1 / ${proxy.numPages}`
        : `Page 1 of ${proxy.numPages}`
    : 'Page 1 of 1';

  const pageNumPosClass =
    opts.pageNumberPosition === 'bottom-right'
      ? 'bottom-3 right-5'
      : opts.pageNumberPosition === 'bottom-left'
        ? 'bottom-3 left-5'
        : opts.pageNumberPosition === 'top-right'
          ? 'top-3 right-5'
          : 'bottom-3 left-1/2 -translate-x-1/2';

  return (
    <div>
      <ToolHeader
        title="Watermark & Page Numbers"
        description="Stamp custom diagonal text watermarks and automatic page numbering across every page."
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
          title="Select a PDF to watermark"
          subtitle="Add text watermarks like Confidential or Draft, and optionally number every page automatically."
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Live Preview */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
              Live Preview · Page 1
            </p>
            <div className="bg-slate-100 dark:bg-slate-950 rounded-xl p-4 flex items-center justify-center overflow-hidden">
              {proxy ? (
                <div className="relative inline-block overflow-hidden rounded shadow-sm">
                  <PdfPageCanvas proxy={proxy} pageNumber={1} scale={0.78} />

                  {opts.enableWatermark && opts.text.trim() && (
                    <div className="pointer-events-none absolute inset-0 overflow-hidden">
                      {opts.layout === 'center' ? (
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span
                            className="font-bold whitespace-nowrap select-none"
                            style={{
                              color: opts.colorHex,
                              opacity: opts.opacity,
                              fontSize: `${Math.round(opts.fontSize * 0.72)}px`,
                              transform: `rotate(${-opts.angle}deg)`,
                            }}
                          >
                            {opts.text}
                          </span>
                        </div>
                      ) : (
                        <div className="absolute -inset-12 grid grid-cols-3 gap-8 place-items-center">
                          {Array.from({ length: 12 }).map((_, i) => (
                            <span
                              key={i}
                              className="font-bold whitespace-nowrap select-none"
                              style={{
                                color: opts.colorHex,
                                opacity: opts.opacity,
                                fontSize: `${Math.round(Math.min(opts.fontSize, 36) * 0.55)}px`,
                                transform: `rotate(${-opts.angle}deg)`,
                              }}
                            >
                              {opts.text}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {opts.enablePageNumbers && (
                    <span
                      className={`pointer-events-none absolute text-[10px] font-medium whitespace-nowrap ${pageNumPosClass}`}
                      style={{ color: opts.pageNumberColorHex }}
                    >
                      {previewPageNumLabel}
                    </span>
                  )}
                </div>
              ) : (
                <div className="py-20 text-sm text-slate-400">Loading preview…</div>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            {/* Watermark Section */}
            <div className="space-y-4">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Text Watermark
                </span>
                <input
                  type="checkbox"
                  checked={opts.enableWatermark}
                  onChange={(e) => setOpts({ ...opts, enableWatermark: e.target.checked })}
                  className="w-4 h-4 accent-red-600 rounded"
                />
              </label>

              {opts.enableWatermark && (
                <div className="space-y-3.5">
                  <input
                    type="text"
                    value={opts.text}
                    onChange={(e) => setOpts({ ...opts, text: e.target.value })}
                    placeholder="e.g. CONFIDENTIAL"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    {(['center', 'tiled'] as const).map((layout) => (
                      <button
                        key={layout}
                        type="button"
                        onClick={() => setOpts({ ...opts, layout })}
                        className={`min-h-[38px] rounded-lg text-xs font-medium border capitalize cursor-pointer ${
                          opts.layout === layout
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {layout === 'center' ? 'Single Center' : 'Tiled Pattern'}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 mr-1">Color</span>
                    {COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setOpts({ ...opts, colorHex: hex })}
                        aria-label={`Color ${hex}`}
                        style={{ backgroundColor: hex }}
                        className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                          opts.colorHex === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105' : ''
                        }`}
                      />
                    ))}
                  </div>

                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    <span className="flex justify-between mb-1">
                      <span>Opacity</span>
                      <span className="font-mono tabular-nums">{Math.round(opts.opacity * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={8}
                      max={80}
                      value={Math.round(opts.opacity * 100)}
                      onChange={(e) => setOpts({ ...opts, opacity: Number(e.target.value) / 100 })}
                      className="w-full accent-red-600"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs text-slate-600 dark:text-slate-400">
                      <span className="flex justify-between mb-1">
                        <span>Size</span>
                        <span className="font-mono tabular-nums">{opts.fontSize}px</span>
                      </span>
                      <input
                        type="range"
                        min={18}
                        max={84}
                        value={opts.fontSize}
                        onChange={(e) => setOpts({ ...opts, fontSize: Number(e.target.value) })}
                        className="w-full accent-red-600"
                      />
                    </label>

                    <label className="block text-xs text-slate-600 dark:text-slate-400">
                      <span className="flex justify-between mb-1">
                        <span>Angle</span>
                        <span className="font-mono tabular-nums">{opts.angle}°</span>
                      </span>
                      <input
                        type="range"
                        min={-75}
                        max={75}
                        value={opts.angle}
                        onChange={(e) => setOpts({ ...opts, angle: Number(e.target.value) })}
                        className="w-full accent-red-600"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Page Numbers Section */}
            <div className="space-y-3.5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Page Numbers
                </span>
                <input
                  type="checkbox"
                  checked={opts.enablePageNumbers}
                  onChange={(e) => setOpts({ ...opts, enablePageNumbers: e.target.checked })}
                  className="w-4 h-4 accent-red-600 rounded"
                />
              </label>

              {opts.enablePageNumbers && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'number', label: '1' },
                        { id: 'ofTotal', label: '1 / 3' },
                        { id: 'pageOfTotal', label: 'Page 1 of 3' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setOpts({ ...opts, pageNumberFormat: f.id })}
                        className={`min-h-[36px] px-2 rounded-lg text-[11px] font-medium border whitespace-nowrap cursor-pointer ${
                          opts.pageNumberFormat === f.id
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'bottom-center', label: 'Bottom Center' },
                        { id: 'bottom-right', label: 'Bottom Right' },
                        { id: 'bottom-left', label: 'Bottom Left' },
                        { id: 'top-right', label: 'Top Right' },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setOpts({ ...opts, pageNumberPosition: pos.id })}
                        className={`min-h-[36px] px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                          opts.pageNumberPosition === pos.id
                            ? 'bg-red-600 text-white border-red-600'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleApply(true)}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Stamp className="w-4 h-4" />
                {saving ? 'Applying…' : 'Apply & Download PDF'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleApply(false)}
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
