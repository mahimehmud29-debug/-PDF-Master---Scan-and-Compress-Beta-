import React, { useEffect, useRef, useState } from 'react';
import { PenTool, Eraser, Download, Save, RotateCcw, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ActiveDocumentPayload, SignaturePlacement, StoredDocument } from '../types/pdf';
import { applySignaturesToPdf, destroyPdfProxy, loadPdfProxy } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { downloadBytes, stripPdfExt } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';
import { PdfPageCanvas } from './PdfPageCanvas';

interface SignToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'edited', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const INK_COLORS = ['#0F172A', '#1D4ED8', '#DC2626'];

export function SignTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onBack,
  onSaveDocument,
  onToast,
}: SignToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [proxy, setProxy] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [sigMode, setSigMode] = useState<'draw' | 'type'>('draw');
  const [typedName, setTypedName] = useState('');
  const [inkColor, setInkColor] = useState('#0F172A');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [placement, setPlacement] = useState<{ xRatio: number; yRatio: number; widthRatio: number }>({
    xRatio: 0.55,
    yRatio: 0.72,
    widthRatio: 0.28,
  });
  const [placements, setPlacements] = useState<SignaturePlacement[]>([]);
  const [saving, setSaving] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  const padRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const draggingSigRef = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => {
    if (initialDoc) {
      setSource(initialDoc);
      setPlacements([]);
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
        setPageNumber(p.numPages); // Default to last page (common for signatures)
      })
      .catch(() => onToast('Unable to open PDF.', 'error'));

    return () => {
      active = false;
      destroyPdfProxy(created);
    };
  }, [source]);

  const clearPad = () => {
    const canvas = padRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSignatureDataUrl(null);
  };

  const getPadCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = padRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPtRef.current = getPadCoords(e);
  };

  const onPadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !padRef.current || !lastPtRef.current) return;
    const ctx = padRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getPadCoords(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const onPadUp = () => {
    if (!drawingRef.current || !padRef.current) return;
    drawingRef.current = false;
    lastPtRef.current = null;
    setSignatureDataUrl(padRef.current.toDataURL('image/png'));
  };

  const generateTypedSignature = (name: string, color: string) => {
    setTypedName(name);
    if (!name.trim()) {
      setSignatureDataUrl(null);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    ctx.font = 'italic 68px Georgia, "Times New Roman", serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(name.trim(), canvas.width / 2, canvas.height / 2);
    setSignatureDataUrl(canvas.toDataURL('image/png'));
  };

  const handleSigPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pageContainerRef.current) return;
    e.stopPropagation();
    const rect = pageContainerRef.current.getBoundingClientRect();
    draggingSigRef.current = {
      dx: (e.clientX - rect.left) / rect.width - placement.xRatio,
      dy: (e.clientY - rect.top) / rect.height - placement.yRatio,
    };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSigRef.current || !pageContainerRef.current) return;
    const rect = pageContainerRef.current.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - draggingSigRef.current.dx;
    const ny = (e.clientY - rect.top) / rect.height - draggingSigRef.current.dy;
    setPlacement((prev) => ({
      ...prev,
      xRatio: Math.max(0, Math.min(1 - prev.widthRatio, nx)),
      yRatio: Math.max(0, Math.min(0.92, ny)),
    }));
  };

  const handleSigPointerUp = () => {
    draggingSigRef.current = null;
  };

  const stampCurrentPage = () => {
    if (!signatureDataUrl) {
      onToast('Draw or type your signature first.', 'info');
      return;
    }
    setPlacements((prev) => [
      ...prev,
      {
        pageNumber,
        xRatio: placement.xRatio,
        yRatio: placement.yRatio,
        widthRatio: placement.widthRatio,
        dataUrl: signatureDataUrl,
      },
    ]);
    onToast(`Signature pinned to page ${pageNumber}`, 'success');
  };

  const handleExport = async (shouldDownload: boolean) => {
    if (!source) return;
    const activePlacements =
      placements.length > 0
        ? placements
        : signatureDataUrl
          ? [{ pageNumber, ...placement, dataUrl: signatureDataUrl }]
          : [];

    if (activePlacements.length === 0) {
      onToast('Create a signature before exporting.', 'info');
      return;
    }

    setSaving(true);
    try {
      const outBytes = await applySignaturesToPdf(source.bytes, activePlacements);
      const outName = `${stripPdfExt(source.name)}-signed.pdf`;
      await onSaveDocument(outName, outBytes, 'edited', proxy?.numPages || 1);
      if (shouldDownload) downloadBytes(outBytes, outName);
      onToast(shouldDownload ? `Downloaded ${outName}` : `Saved ${outName}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not sign PDF', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ToolHeader
        title="Sign PDF"
        description="Draw or type your e-signature, drag it onto any page, and export the signed PDF."
        onBack={onBack}
        actions={
          source && (
            <button
              type="button"
              onClick={() => {
                setSource(null);
                setPlacements([]);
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
          title="Select a PDF to sign"
          subtitle="Open any contract, form, or approval sheet to add your signature directly inside the browser."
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
          {/* Interactive Page Preview */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Drag signature onto the exact line you want
              </p>
              {proxy && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageNumber <= 1}
                    onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-mono tabular-nums px-2 text-slate-700 dark:text-slate-300">
                    {pageNumber} / {proxy.numPages}
                  </span>
                  <button
                    type="button"
                    disabled={pageNumber >= proxy.numPages}
                    onClick={() => setPageNumber((p) => Math.min(proxy.numPages, p + 1))}
                    aria-label="Next page"
                    className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="bg-slate-100 dark:bg-slate-950 rounded-xl p-4 flex items-center justify-center overflow-hidden">
              {proxy ? (
                <div
                  ref={pageContainerRef}
                  className="relative inline-block select-none touch-none rounded shadow-sm overflow-hidden"
                >
                  <PdfPageCanvas proxy={proxy} pageNumber={pageNumber} scale={0.85} />

                  {/* Already pinned signatures on this page */}
                  {placements
                    .filter((p) => p.pageNumber === pageNumber)
                    .map((p, idx) => (
                      <img
                        key={idx}
                        src={p.dataUrl}
                        alt="Placed signature"
                        className="absolute pointer-events-none"
                        style={{
                          left: `${p.xRatio * 100}%`,
                          top: `${p.yRatio * 100}%`,
                          width: `${p.widthRatio * 100}%`,
                        }}
                      />
                    ))}

                  {/* Active draggable signature preview */}
                  {signatureDataUrl && (
                    <div
                      onPointerDown={handleSigPointerDown}
                      onPointerMove={handleSigPointerMove}
                      onPointerUp={handleSigPointerUp}
                      className="absolute cursor-move border border-dashed border-red-500 bg-white/40 rounded px-1 py-0.5 touch-none"
                      style={{
                        left: `${placement.xRatio * 100}%`,
                        top: `${placement.yRatio * 100}%`,
                        width: `${placement.widthRatio * 100}%`,
                      }}
                    >
                      <img
                        src={signatureDataUrl}
                        alt="Signature preview"
                        draggable={false}
                        className="w-full h-auto pointer-events-none"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-20 text-sm text-slate-400">Loading PDF…</div>
              )}
            </div>
          </div>

          {/* Signature Pad Sidebar */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setSigMode('draw');
                  setSignatureDataUrl(null);
                }}
                className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  sigMode === 'draw'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Draw Signature
              </button>
              <button
                type="button"
                onClick={() => {
                  setSigMode('type');
                  generateTypedSignature(typedName || 'Your Name', inkColor);
                }}
                className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  sigMode === 'type'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Type Signature
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Ink</span>
                {INK_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      setInkColor(hex);
                      if (sigMode === 'type' && typedName) generateTypedSignature(typedName, hex);
                    }}
                    style={{ backgroundColor: hex }}
                    aria-label={`Ink color ${hex}`}
                    className={`w-6 h-6 rounded-full cursor-pointer ${
                      inkColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white' : ''
                    }`}
                  />
                ))}
              </div>

              {sigMode === 'draw' && (
                <button
                  type="button"
                  onClick={clearPad}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Clear
                </button>
              )}
            </div>

            {sigMode === 'draw' ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white overflow-hidden">
                <canvas
                  ref={padRef}
                  width={520}
                  height={180}
                  onPointerDown={onPadDown}
                  onPointerMove={onPadMove}
                  onPointerUp={onPadUp}
                  onPointerLeave={onPadUp}
                  className="w-full h-36 cursor-crosshair touch-none block"
                />
                <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-400">
                  Sign above using mouse or finger
                </div>
              </div>
            ) : (
              <input
                type="text"
                value={typedName}
                onChange={(e) => generateTypedSignature(e.target.value, inkColor)}
                placeholder="Type your full name"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-base text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
              />
            )}

            <label className="block text-xs text-slate-600 dark:text-slate-400">
              <span className="flex justify-between mb-1">
                <span>Signature Size</span>
                <span className="font-mono tabular-nums">{Math.round(placement.widthRatio * 100)}%</span>
              </span>
              <input
                type="range"
                min={14}
                max={50}
                value={Math.round(placement.widthRatio * 100)}
                onChange={(e) =>
                  setPlacement((p) => ({ ...p, widthRatio: Number(e.target.value) / 100 }))
                }
                className="w-full accent-red-600"
              />
            </label>

            {placements.length > 0 && (
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span>{placements.length} pinned signature{placements.length === 1 ? '' : 's'}</span>
                <button
                  type="button"
                  onClick={() => setPlacements([])}
                  className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear pinned
                </button>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={stampCurrentPage}
                disabled={!signatureDataUrl}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <PenTool className="w-4 h-4" />
                Pin Signature on Page {pageNumber}
              </button>

              <button
                type="button"
                disabled={saving || (!signatureDataUrl && placements.length === 0)}
                onClick={() => handleExport(true)}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {saving ? 'Signing…' : 'Sign & Download PDF'}
              </button>

              <button
                type="button"
                disabled={saving || (!signatureDataUrl && placements.length === 0)}
                onClick={() => handleExport(false)}
                className="w-full min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Signed Copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
