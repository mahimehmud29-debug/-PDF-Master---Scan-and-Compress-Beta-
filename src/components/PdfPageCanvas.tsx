import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { renderPageToCanvas } from '../lib/pdfEngine';

interface PdfPageCanvasProps {
  proxy: PDFDocumentProxy;
  pageNumber: number;
  scale?: number;
  rotation?: number;
  className?: string;
}

export function PdfPageCanvas({
  proxy,
  pageNumber,
  scale = 1,
  rotation = 0,
  className = '',
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;

    setRendering(true);
    renderPageToCanvas(proxy, pageNumber, canvas, scale, rotation)
      .catch(() => {
        // Ignore cancellation errors on rapid re-renders
      })
      .finally(() => {
        if (active) setRendering(false);
      });

    return () => {
      active = false;
    };
  }, [proxy, pageNumber, scale, rotation]);

  return (
    <div className="relative inline-block leading-none">
      <canvas ref={canvasRef} className={`block max-w-full h-auto ${className}`} />
      {rendering && (
        <div className="absolute inset-0 bg-white/70 dark:bg-slate-900/50 flex items-center justify-center">
          <div className="w-5 h-5 border-2 border-slate-300 border-t-red-600 rounded-full animate-spin" />
        </div>
      )}
    </div>
  );
}
