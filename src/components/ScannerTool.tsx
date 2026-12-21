import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  RotateCcw,
  RotateCw,
  Trash2,
  Download,
  Save,
  ChevronLeft,
  ChevronRight,
  Crop,
  Check,
  X,
  RefreshCw,
} from 'lucide-react';
import { ScanFilter, ScannedPage } from '../types/pdf';
import { fileToDataUrl, processScanImage } from '../lib/imageFilters';
import { imagesToPdf } from '../lib/pdfEngine';
import { downloadBytes, sanitizePdfName, uid } from '../lib/format';
import { ToolHeader } from './ToolHeader';

interface ScannerToolProps {
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'scanned', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const FILTER_OPTIONS: Array<{ id: ScanFilter; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: 'magic', label: 'Magic Color' },
  { id: 'grayscale', label: 'Grayscale' },
  { id: 'bw', label: 'B&W Crisp' },
];

export function ScannerTool({ onBack, onSaveDocument, onToast }: ScannerToolProps) {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cropMode, setCropMode] = useState(false);
  const [docName, setDocName] = useState(`scan-${new Date().toISOString().slice(0, 10)}`);
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [exporting, setExporting] = useState(false);
  const [processing, setProcessing] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedPage = pages.find((p) => p.id === selectedId) ?? pages[0] ?? null;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async (mode: 'environment' | 'user' = facingMode) => {
    setCameraError(null);
    stopCamera();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera access is not available in this browser. Please upload photos instead.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setFacingMode(mode);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Could not open camera. Please check camera permissions or import from gallery.'
      );
      setCameraActive(false);
    }
  };

  const addRawDataUrl = async (rawDataUrl: string, defaultFilter: ScanFilter = 'magic') => {
    setProcessing(true);
    try {
      const processed = await processScanImage({
        dataUrl: rawDataUrl,
        filter: defaultFilter,
        brightness: 0,
        contrast: 0,
        rotation: 0,
        crop: { x: 0, y: 0, w: 1, h: 1 },
      });
      const page: ScannedPage = {
        id: uid('scan'),
        originalDataUrl: rawDataUrl,
        processedDataUrl: processed,
        filter: defaultFilter,
        brightness: 0,
        contrast: 0,
        rotation: 0,
        crop: { x: 0, y: 0, w: 1, h: 1 },
      };
      setPages((prev) => [...prev, page]);
      setSelectedId(page.id);
    } finally {
      setProcessing(false);
    }
  };

  const captureFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const raw = canvas.toDataURL('image/jpeg', 0.92);
    await addRawDataUrl(raw, 'magic');
    onToast('Page captured', 'success');
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setProcessing(true);
    try {
      for (const file of files) {
        const raw = await fileToDataUrl(file);
        await addRawDataUrl(raw, 'magic');
      }
      onToast(`Added ${files.length} ${files.length === 1 ? 'image' : 'images'}`, 'success');
    } catch {
      onToast('Could not read one or more image files.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const updateSelectedPage = async (patch: Partial<Omit<ScannedPage, 'id' | 'originalDataUrl' | 'processedDataUrl'>>) => {
    if (!selectedPage) return;
    const next = { ...selectedPage, ...patch };
    setPages((prev) => prev.map((p) => (p.id === next.id ? next : p)));

    const processed = await processScanImage({
      dataUrl: next.originalDataUrl,
      filter: next.filter,
      brightness: next.brightness,
      contrast: next.contrast,
      rotation: next.rotation,
      crop: next.crop,
    });
    setPages((prev) => prev.map((p) => (p.id === next.id ? { ...p, processedDataUrl: processed } : p)));
  };

  const movePage = (id: string, dir: -1 | 1) => {
    setPages((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const deletePage = (id: string) => {
    setPages((prev) => {
      const filtered = prev.filter((p) => p.id !== id);
      if (selectedId === id) {
        setSelectedId(filtered[0]?.id ?? null);
      }
      return filtered;
    });
  };

  const handleExportPdf = async (shouldDownload: boolean) => {
    if (pages.length === 0) return;
    setExporting(true);
    try {
      const pdfBytes = await imagesToPdf(
        pages.map((p) => p.processedDataUrl),
        { pageSize, orientation: 'auto', margin: pageSize === 'fit' ? 'none' : 'small' }
      );
      const filename = sanitizePdfName(docName);
      await onSaveDocument(filename, pdfBytes, 'scanned', pages.length);
      if (shouldDownload) {
        downloadBytes(pdfBytes, filename);
      }
      onToast(
        shouldDownload
          ? `Saved & downloaded ${filename}`
          : `Saved ${filename} to My Files`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create PDF', 'error');
    } finally {
      setExporting(false);
    }
  };

  const setCropEdge = (edge: 'left' | 'top' | 'right' | 'bottom', valPct: number) => {
    if (!selectedPage) return;
    const v = Math.max(0, Math.min(45, valPct)) / 100;
    const left = edge === 'left' ? v : selectedPage.crop.x;
    const top = edge === 'top' ? v : selectedPage.crop.y;
    const right = edge === 'right' ? v : 1 - (selectedPage.crop.x + selectedPage.crop.w);
    const bottom = edge === 'bottom' ? v : 1 - (selectedPage.crop.y + selectedPage.crop.h);
    const w = Math.max(0.15, 1 - left - right);
    const h = Math.max(0.15, 1 - top - bottom);
    updateSelectedPage({ crop: { x: left, y: top, w, h } });
  };

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleGalleryUpload}
        className="sr-only"
      />

      <ToolHeader
        title="Document Scanner"
        description="Scan paper pages with your camera or import photos, trim edges, apply filters, and export to PDF."
        onBack={() => {
          stopCamera();
          onBack();
        }}
        actions={
          <>
            <button
              type="button"
              onClick={() => (cameraActive ? stopCamera() : startCamera())}
              className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {cameraActive ? <X className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              {cameraActive ? 'Close Camera' : 'Open Camera'}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Import Photos
            </button>
          </>
        }
      />

      {cameraError && (
        <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
          {cameraError}
        </div>
      )}

      {/* Live Camera Viewport */}
      {cameraActive && (
        <div className="mb-6 rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 relative">
          <div className="relative aspect-[4/3] sm:aspect-[16/9] max-h-[520px] mx-auto bg-black flex items-center justify-center overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            {/* Document Framing Guide */}
            <div className="pointer-events-none absolute inset-6 sm:inset-10 border border-white/50 rounded-lg">
              <div className="absolute -top-px -left-px w-6 h-6 border-t-2 border-l-2 border-red-500 rounded-tl-md" />
              <div className="absolute -top-px -right-px w-6 h-6 border-t-2 border-r-2 border-red-500 rounded-tr-md" />
              <div className="absolute -bottom-px -left-px w-6 h-6 border-b-2 border-l-2 border-red-500 rounded-bl-md" />
              <div className="absolute -bottom-px -right-px w-6 h-6 border-b-2 border-r-2 border-red-500 rounded-br-md" />
            </div>
          </div>

          <div className="px-4 py-4 bg-slate-900 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => startCamera(facingMode === 'environment' ? 'user' : 'environment')}
              className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Flip
            </button>

            <button
              type="button"
              onClick={captureFrame}
              aria-label="Capture page"
              className="w-16 h-16 rounded-full bg-white border-4 border-red-600 hover:scale-105 active:scale-95 transition-transform flex items-center justify-center cursor-pointer"
            >
              <span className="w-11 h-11 rounded-full bg-red-600/10" />
            </button>

            <button
              type="button"
              onClick={stopCamera}
              className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Done ({pages.length})
            </button>
          </div>
        </div>
      )}

      {/* Empty State */}
      {pages.length === 0 && !cameraActive && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/70 px-6 py-16 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mb-5">
            <Camera className="w-6 h-6" />
          </div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mb-2">
            Start scanning pages
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-7">
            Use your device camera to scan receipts, ID cards, notes, or contracts — or import existing photos from your gallery to enhance and compile into a clean PDF.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => startCamera()}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Open Camera
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload from Gallery
            </button>
          </div>
        </div>
      )}

      {/* Active Workspace */}
      {selectedPage && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Preview Panel */}
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
                <p className="text-sm font-medium text-slate-900 dark:text-white tabular-nums">
                  Page {pages.findIndex((p) => p.id === selectedPage.id) + 1} of {pages.length}
                  {processing ? ' · Enhancing…' : ''}
                </p>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateSelectedPage({ rotation: (selectedPage.rotation + 270) % 360 })}
                    aria-label="Rotate left"
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSelectedPage({ rotation: (selectedPage.rotation + 90) % 360 })}
                    aria-label="Rotate right"
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCropMode((v) => !v)}
                    className={`min-h-[38px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      cropMode
                        ? 'bg-red-600 text-white border-red-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Crop className="w-3.5 h-3.5" />
                    {cropMode ? 'Done Cropping' : 'Crop Edges'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePage(selectedPage.id)}
                    aria-label="Delete page"
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="bg-slate-100 dark:bg-slate-950 rounded-xl p-4 flex items-center justify-center min-h-[320px] max-h-[540px] overflow-hidden">
                {cropMode ? (
                  <div className="relative inline-block max-h-[480px]">
                    <img
                      src={selectedPage.originalDataUrl}
                      alt="Original scan preview for cropping"
                      className="max-h-[480px] w-auto object-contain rounded"
                    />
                    <div
                      className="absolute border-2 border-red-500 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] pointer-events-none"
                      style={{
                        left: `${selectedPage.crop.x * 100}%`,
                        top: `${selectedPage.crop.y * 100}%`,
                        width: `${selectedPage.crop.w * 100}%`,
                        height: `${selectedPage.crop.h * 100}%`,
                      }}
                    />
                  </div>
                ) : (
                  <img
                    src={selectedPage.processedDataUrl}
                    alt="Enhanced scanned page preview"
                    className="max-h-[480px] w-auto object-contain rounded shadow-sm bg-white"
                  />
                )}
              </div>

              {cropMode && (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <label className="text-xs text-slate-600 dark:text-slate-400">
                    Left Trim: {Math.round(selectedPage.crop.x * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={Math.round(selectedPage.crop.x * 100)}
                      onChange={(e) => setCropEdge('left', Number(e.target.value))}
                      className="w-full mt-1 accent-red-600"
                    />
                  </label>
                  <label className="text-xs text-slate-600 dark:text-slate-400">
                    Top Trim: {Math.round(selectedPage.crop.y * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={Math.round(selectedPage.crop.y * 100)}
                      onChange={(e) => setCropEdge('top', Number(e.target.value))}
                      className="w-full mt-1 accent-red-600"
                    />
                  </label>
                  <label className="text-xs text-slate-600 dark:text-slate-400">
                    Right Trim: {Math.round((1 - selectedPage.crop.x - selectedPage.crop.w) * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={Math.round((1 - selectedPage.crop.x - selectedPage.crop.w) * 100)}
                      onChange={(e) => setCropEdge('right', Number(e.target.value))}
                      className="w-full mt-1 accent-red-600"
                    />
                  </label>
                  <label className="text-xs text-slate-600 dark:text-slate-400">
                    Bottom Trim: {Math.round((1 - selectedPage.crop.y - selectedPage.crop.h) * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={Math.round((1 - selectedPage.crop.y - selectedPage.crop.h) * 100)}
                      onChange={(e) => setCropEdge('bottom', Number(e.target.value))}
                      className="w-full mt-1 accent-red-600"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Thumbnail Strip */}
            <div className="flex items-center gap-3 overflow-x-auto pb-2">
              {pages.map((p, idx) => (
                <div
                  key={p.id}
                  className={`shrink-0 w-24 rounded-xl border p-1.5 bg-white dark:bg-slate-900 transition-colors ${
                    p.id === selectedPage.id
                      ? 'border-red-600'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className="w-full aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 block cursor-pointer"
                  >
                    <img
                      src={p.processedDataUrl}
                      alt={`Page ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="flex items-center justify-between mt-1.5 px-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePage(p.id, -1)}
                      aria-label="Move left"
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={idx === pages.length - 1}
                      onClick={() => movePage(p.id, 1)}
                      aria-label="Move right"
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Controls Sidebar */}
          <div className="lg:col-span-4 space-y-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Scan Filter
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateSelectedPage({ filter: opt.id })}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      selectedPage.filter === opt.id
                        ? 'bg-red-600 text-white border-red-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                <span className="flex justify-between mb-1.5">
                  <span>Brightness</span>
                  <span className="font-mono tabular-nums text-slate-500">{selectedPage.brightness}</span>
                </span>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={selectedPage.brightness}
                  onChange={(e) => updateSelectedPage({ brightness: Number(e.target.value) })}
                  className="w-full accent-red-600"
                />
              </label>

              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                <span className="flex justify-between mb-1.5">
                  <span>Contrast</span>
                  <span className="font-mono tabular-nums text-slate-500">{selectedPage.contrast}</span>
                </span>
                <input
                  type="range"
                  min={-40}
                  max={40}
                  value={selectedPage.contrast}
                  onChange={(e) => updateSelectedPage({ contrast: Number(e.target.value) })}
                  className="w-full accent-red-600"
                />
              </label>
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                PDF File Name
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="mt-1.5 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
                />
              </label>

              <div>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Page Size
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['a4', 'letter', 'fit'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPageSize(sz)}
                      className={`min-h-[36px] rounded-lg text-xs font-medium border uppercase cursor-pointer ${
                        pageSize === sz
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExportPdf(true)}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {exporting ? 'Creating PDF…' : `Create & Download PDF (${pages.length})`}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExportPdf(false)}
                className="w-full min-h-[42px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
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
