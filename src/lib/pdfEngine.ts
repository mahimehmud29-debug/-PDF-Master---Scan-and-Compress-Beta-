import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { SignaturePlacement } from '../types/pdf';
import { cloneBytes } from './format';

// Offline-bundled worker so PDF rendering works with zero external CDN calls.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export async function loadPdfProxy(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const safeCopy = cloneBytes(bytes);
  const task = pdfjsLib.getDocument({ data: safeCopy });
  return await task.promise;
}

export function destroyPdfProxy(proxy: PDFDocumentProxy | null | undefined): void {
  if (!proxy) return;
  const candidate = proxy as PDFDocumentProxy & { destroy?: () => Promise<void> | void; cleanup?: () => void };
  if (typeof candidate.destroy === 'function') {
    Promise.resolve(candidate.destroy()).catch(() => {});
  } else if (typeof candidate.cleanup === 'function') {
    try {
      candidate.cleanup();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  try {
    const doc = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
    return doc.getPageCount();
  } catch {
    const proxy = await loadPdfProxy(bytes);
    const count = proxy.numPages;
    destroyPdfProxy(proxy);
    return count;
  }
}

export async function renderPageToCanvas(
  proxy: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.25,
  extraRotation = 0
): Promise<{ width: number; height: number }> {
  const page = await proxy.getPage(pageNumber);
  const baseRotation = (page.rotate || 0) + extraRotation;
  const viewport = page.getViewport({ scale, rotation: ((baseRotation % 360) + 360) % 360 });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas');

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return { width: canvas.width, height: canvas.height };
}

export async function renderPageThumbnailDataUrl(
  proxy: PDFDocumentProxy,
  pageNumber: number,
  maxWidth = 240,
  extraRotation = 0
): Promise<string> {
  const page = await proxy.getPage(pageNumber);
  const unscaled = page.getViewport({ scale: 1, rotation: (((page.rotate || 0) + extraRotation) % 360 + 360) % 360 });
  const scale = maxWidth / Math.max(unscaled.width, 1);
  const viewport = page.getViewport({ scale, rotation: (((page.rotate || 0) + extraRotation) % 360 + 360) % 360 });

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  return canvas.toDataURL('image/jpeg', 0.78);
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const len = binary.length;
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function normalizeImageToJpegOrPng(dataUrl: string): Promise<{ bytes: Uint8Array; isPng: boolean }> {
  const isPng = dataUrl.startsWith('data:image/png');
  const isJpeg = dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg');
  if (isPng || isJpeg) {
    return { bytes: dataUrlToBytes(dataUrl), isPng };
  }

  // Convert WebP / BMP / etc. to JPEG via canvas for pdf-lib compatibility
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const jpeg = canvas.toDataURL('image/jpeg', 0.92);
      resolve({ bytes: dataUrlToBytes(jpeg), isPng: false });
    };
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = dataUrl;
  });
}

export interface ImagesToPdfOptions {
  pageSize: 'a4' | 'letter' | 'fit';
  orientation: 'auto' | 'portrait' | 'landscape';
  margin: 'none' | 'small' | 'normal';
}

export async function imagesToPdf(
  dataUrls: string[],
  options: ImagesToPdfOptions = { pageSize: 'a4', orientation: 'auto', margin: 'small' }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('PDF Master');

  const marginPts = options.margin === 'none' ? 0 : options.margin === 'small' ? 20 : 44;

  for (const url of dataUrls) {
    const { bytes, isPng } = await normalizeImageToJpegOrPng(url);
    const img = isPng ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
    const { width: imgW, height: imgH } = img.scale(1);

    let pageW = imgW;
    let pageH = imgH;

    if (options.pageSize === 'a4' || options.pageSize === 'letter') {
      const stdW = options.pageSize === 'a4' ? 595.28 : 612;
      const stdH = options.pageSize === 'a4' ? 841.89 : 792;
      const useLandscape =
        options.orientation === 'landscape' ||
        (options.orientation === 'auto' && imgW > imgH);
      pageW = useLandscape ? stdH : stdW;
      pageH = useLandscape ? stdW : stdH;
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    if (options.pageSize === 'fit') {
      page.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });
    } else {
      const maxW = Math.max(10, pageW - marginPts * 2);
      const maxH = Math.max(10, pageH - marginPts * 2);
      const ratio = Math.min(maxW / imgW, maxH / imgH);
      const drawW = imgW * ratio;
      const drawH = imgH * ratio;
      page.drawImage(img, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  return await pdfDoc.save({ useObjectStreams: true });
}

export interface CompressOptions {
  scale: number;     // e.g. 0.9 to 1.8 (affects DPI)
  quality: number;   // 0.25 to 0.9 (JPEG quality)
  grayscale?: boolean;
}

export interface CompressResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  pageCount: number;
  savedPercent: number;
  usedStructuralFallback: boolean;
}

export async function compressPdf(
  inputBytes: Uint8Array,
  options: CompressOptions,
  onProgress?: (current: number, total: number) => void
): Promise<CompressResult> {
  const originalSize = inputBytes.byteLength;
  const proxy = await loadPdfProxy(inputBytes);
  const totalPages = proxy.numPages;

  const outDoc = await PDFDocument.create();
  outDoc.setCreator('PDF Master');

  for (let i = 1; i <= totalPages; i++) {
    const page = await proxy.getPage(i);
    const origViewport = page.getViewport({ scale: 1 });
    const renderViewport = page.getViewport({ scale: options.scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(renderViewport.width));
    canvas.height = Math.max(1, Math.ceil(renderViewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderViewport, canvas }).promise;

    if (options.grayscale) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      for (let p = 0; p < d.length; p += 4) {
        const luma = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        d[p] = luma;
        d[p + 1] = luma;
        d[p + 2] = luma;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    const jpegDataUrl = canvas.toDataURL('image/jpeg', options.quality);
    const jpgBytes = dataUrlToBytes(jpegDataUrl);
    const jpgImg = await outDoc.embedJpg(jpgBytes);

    const newPage = outDoc.addPage([origViewport.width, origViewport.height]);
    newPage.drawImage(jpgImg, {
      x: 0,
      y: 0,
      width: origViewport.width,
      height: origViewport.height,
    });

    canvas.width = 0;
    canvas.height = 0;
    onProgress?.(i, totalPages);
  }

  destroyPdfProxy(proxy);
  const reencodedBytes = await outDoc.save({ useObjectStreams: true });

  // Also test structural object-stream optimization if the PDF is mostly vector text
  let finalBytes = reencodedBytes;
  let usedStructuralFallback = false;

  if (reencodedBytes.byteLength >= originalSize) {
    try {
      const src = await PDFDocument.load(cloneBytes(inputBytes), { ignoreEncryption: true });
      const structural = await src.save({ useObjectStreams: true });
      if (structural.byteLength < reencodedBytes.byteLength) {
        finalBytes = structural;
        usedStructuralFallback = true;
      }
    } catch {
      // Keep reencoded bytes
    }
  }

  const savedPercent = originalSize > 0 ? Math.round(((originalSize - finalBytes.byteLength) / originalSize) * 100) : 0;

  return {
    bytes: finalBytes,
    originalSize,
    compressedSize: finalBytes.byteLength,
    pageCount: totalPages,
    savedPercent,
    usedStructuralFallback,
  };
}

export interface MergeInputItem {
  id: string;
  name: string;
  type: 'pdf' | 'image';
  bytes?: Uint8Array;
  dataUrl?: string;
}

export async function mergeItemsToPdf(
  items: MergeInputItem[],
  onProgress?: (current: number, total: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const merged = await PDFDocument.create();
  merged.setCreator('PDF Master');

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type === 'pdf' && item.bytes) {
      const src = await PDFDocument.load(cloneBytes(item.bytes), { ignoreEncryption: true });
      const indices = src.getPageIndices();
      const copied = await merged.copyPages(src, indices);
      copied.forEach((p) => merged.addPage(p));
    } else if (item.type === 'image' && item.dataUrl) {
      const { bytes, isPng } = await normalizeImageToJpegOrPng(item.dataUrl);
      const img = isPng ? await merged.embedPng(bytes) : await merged.embedJpg(bytes);
      const { width: w, height: h } = img.scale(1);
      const pageW = 595.28;
      const pageH = 841.89;
      const isLand = w > h;
      const pw = isLand ? pageH : pageW;
      const ph = isLand ? pageW : pageH;
      const ratio = Math.min((pw - 32) / w, (ph - 32) / h);
      const page = merged.addPage([pw, ph]);
      page.drawImage(img, {
        x: (pw - w * ratio) / 2,
        y: (ph - h * ratio) / 2,
        width: w * ratio,
        height: h * ratio,
      });
    }
    onProgress?.(i + 1, items.length);
  }

  const outBytes = await merged.save({ useObjectStreams: true });
  return { bytes: outBytes, pageCount: merged.getPageCount() };
}

export async function extractPdfPages(bytes: Uint8Array, pageNumbers1Indexed: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  out.setCreator('PDF Master');

  const valid = pageNumbers1Indexed
    .map((p) => p - 1)
    .filter((idx) => idx >= 0 && idx < src.getPageCount());

  const copied = await out.copyPages(src, valid);
  copied.forEach((p) => out.addPage(p));
  return await out.save({ useObjectStreams: true });
}

export interface PagePlanItem {
  sourcePageNumber: number; // 1-indexed
  rotationDelta: number;    // 0, 90, 180, 270
}

export async function organizePdf(bytes: Uint8Array, plan: PagePlanItem[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  out.setCreator('PDF Master');

  for (const entry of plan) {
    const [copied] = await out.copyPages(src, [entry.sourcePageNumber - 1]);
    if (entry.rotationDelta % 360 !== 0) {
      const currentRot = copied.getRotation().angle || 0;
      copied.setRotation(degrees((currentRot + entry.rotationDelta) % 360));
    }
    out.addPage(copied);
  }

  return await out.save({ useObjectStreams: true });
}

function hexToRgbValues(hex: string) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

export interface WatermarkOptions {
  enableWatermark: boolean;
  text: string;
  opacity: number;    // 0.05..0.85
  fontSize: number;   // 16..96
  angle: number;      // -90..90
  colorHex: string;
  layout: 'center' | 'tiled';
  enablePageNumbers: boolean;
  pageNumberFormat: 'number' | 'ofTotal' | 'pageOfTotal';
  pageNumberPosition: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-right';
  pageNumberColorHex: string;
}

export async function applyWatermarkAndNumbers(
  bytes: Uint8Array,
  opts: WatermarkOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;

  const wmColor = hexToRgbValues(opts.colorHex);
  const numColor = hexToRgbValues(opts.pageNumberColorHex);

  pages.forEach((page, idx) => {
    const { width, height } = page.getSize();

    if (opts.enableWatermark && opts.text.trim()) {
      const text = opts.text.trim();
      const textWidth = fontBold.widthOfTextAtSize(text, opts.fontSize);
      if (opts.layout === 'center') {
        const rad = (opts.angle * Math.PI) / 180;
        const cx = width / 2;
        const cy = height / 2;
        page.drawText(text, {
          x: cx - (textWidth / 2) * Math.cos(rad) + (opts.fontSize / 3) * Math.sin(rad),
          y: cy - (textWidth / 2) * Math.sin(rad) - (opts.fontSize / 3) * Math.cos(rad),
          size: opts.fontSize,
          font: fontBold,
          color: wmColor,
          opacity: opts.opacity,
          rotate: degrees(opts.angle),
        });
      } else {
        const stepX = Math.max(textWidth + 64, 180);
        const stepY = Math.max(opts.fontSize * 3.4, 130);
        for (let y = -stepY * 0.2; y < height + stepY; y += stepY) {
          for (let x = -stepX * 0.3; x < width + stepX; x += stepX) {
            page.drawText(text, {
              x,
              y,
              size: Math.min(opts.fontSize, 42),
              font: fontBold,
              color: wmColor,
              opacity: opts.opacity,
              rotate: degrees(opts.angle),
            });
          }
        }
      }
    }

    if (opts.enablePageNumbers) {
      const label =
        opts.pageNumberFormat === 'number'
          ? `${idx + 1}`
          : opts.pageNumberFormat === 'ofTotal'
            ? `${idx + 1} / ${total}`
            : `Page ${idx + 1} of ${total}`;
      const size = 10;
      const lw = fontReg.widthOfTextAtSize(label, size);
      let x = width / 2 - lw / 2;
      let y = 22;

      if (opts.pageNumberPosition === 'bottom-right') {
        x = width - lw - 28;
        y = 22;
      } else if (opts.pageNumberPosition === 'bottom-left') {
        x = 28;
        y = 22;
      } else if (opts.pageNumberPosition === 'top-right') {
        x = width - lw - 28;
        y = height - 28;
      }

      page.drawText(label, {
        x,
        y,
        size,
        font: fontReg,
        color: numColor,
        opacity: 0.85,
      });
    }
  });

  return await doc.save({ useObjectStreams: true });
}

export async function applySignaturesToPdf(
  bytes: Uint8Array,
  placements: SignaturePlacement[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
  const pages = doc.getPages();

  for (const sig of placements) {
    const pageIdx = sig.pageNumber - 1;
    if (pageIdx < 0 || pageIdx >= pages.length) continue;
    const page = pages[pageIdx];
    const { width: pw, height: ph } = page.getSize();

    const sigBytes = dataUrlToBytes(sig.dataUrl);
    const pngImg = await doc.embedPng(sigBytes);
    const aspect = pngImg.height / Math.max(pngImg.width, 1);

    const drawW = pw * sig.widthRatio;
    const drawH = drawW * aspect;
    const x = pw * sig.xRatio;
    const y = ph - ph * sig.yRatio - drawH;

    page.drawImage(pngImg, { x, y, width: drawW, height: drawH });
  }

  return await doc.save({ useObjectStreams: true });
}

export async function convertPdfToImages(
  bytes: Uint8Array,
  format: 'png' | 'jpeg',
  scale: number,
  pageNumbers?: number[],
  onProgress?: (current: number, total: number) => void
): Promise<Array<{ pageNumber: number; dataUrl: string; width: number; height: number }>> {
  const proxy = await loadPdfProxy(bytes);
  const targets =
    pageNumbers && pageNumbers.length > 0
      ? pageNumbers
      : Array.from({ length: proxy.numPages }, (_, i) => i + 1);

  const results: Array<{ pageNumber: number; dataUrl: string; width: number; height: number }> = [];

  for (let i = 0; i < targets.length; i++) {
    const pageNum = targets[i];
    const page = await proxy.getPage(pageNum);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mime, format === 'jpeg' ? 0.92 : undefined);
    results.push({ pageNumber: pageNum, dataUrl, width: canvas.width, height: canvas.height });
    canvas.width = 0;
    canvas.height = 0;
    onProgress?.(i + 1, targets.length);
  }

  destroyPdfProxy(proxy);
  return results;
}

export interface PdfMetadataInfo {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  pageCount: number;
}

export async function readPdfMetadata(bytes: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    pageCount: doc.getPageCount(),
  };
}

export async function writePdfMetadata(
  bytes: Uint8Array,
  meta: Omit<PdfMetadataInfo, 'pageCount'>
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
  doc.setTitle(meta.title);
  doc.setAuthor(meta.author);
  doc.setSubject(meta.subject);
  doc.setKeywords(meta.keywords.split(',').map((k) => k.trim()).filter(Boolean));
  doc.setCreator(meta.creator || 'PDF Master');
  doc.setProducer(meta.producer || 'PDF Master');
  return await doc.save({ useObjectStreams: true });
}

/**
 * Generates a realistic multi-page sample PDF locally so users can immediately
 * test Compress, Merge, Split, Organize, Sign, Watermark, and Viewer tools.
 */
export async function createSamplePdf(): Promise<{ bytes: Uint8Array; name: string; pageCount: number }> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);

  const pagesData = [
    {
      heading: 'Quarterly Service Report',
      sub: 'Document Reference · Q4 Summary · 3 Pages',
      accent: rgb(0.86, 0.15, 0.15),
      lines: [
        'Executive Summary',
        'All regional offices completed annual documentation audits on schedule.',
        'Physical receipts and contracts were digitized and archived locally.',
        '',
        'Key Figures',
        '1. Scanned Documents Processed: 1,248 pages',
        '2. Average PDF Size Reduction: 64.2% after optimization',
        '3. Digital Signature Turnaround: Under 12 hours',
        '4. Archive Storage Reclaimed: 4.8 GB across department drives',
      ],
    },
    {
      heading: 'Expense Breakdown',
      sub: 'Page 2 · Operations & Field Logistics',
      accent: rgb(0.08, 0.35, 0.65),
      lines: [
        'Category                          Amount (USD)     Status',
        '-----------------------------------------------------------',
        'Office Supplies & Paper           $1,420.00        Cleared',
        'Equipment Maintenance             $2,850.00        Cleared',
        'Courier & Shipping                $640.50          Pending',
        'Client Workshops                  $3,190.00        Cleared',
        'Software Renewals                 $1,980.00        Cleared',
        '-----------------------------------------------------------',
        'Total Recorded                    $10,080.50',
      ],
    },
    {
      heading: 'Authorization & Sign-off',
      sub: 'Page 3 · Approval Sheet',
      accent: rgb(0.11, 0.51, 0.33),
      lines: [
        'By signing below, the reviewer confirms the accuracy of the records',
        'contained in this three-page report.',
        '',
        'Notes:',
        'Try opening this file in Sign PDF to draw and place a signature on',
        'the line below, or test Watermark, Compress, Split, and Organize.',
        '',
        '',
        'Authorized Signature: ____________________________________',
        '',
        'Date: _________________________    Location: ______________',
      ],
    },
  ];

  for (let i = 0; i < pagesData.length; i++) {
    const info = pagesData[i];
    const page = doc.addPage([595.28, 841.89]);
    const { width, height } = page.getSize();

    // Header band
    page.drawRectangle({ x: 0, y: height - 110, width, height: 110, color: rgb(0.97, 0.98, 0.99) });
    page.drawRectangle({ x: 0, y: height - 110, width, height: 3, color: info.accent });

    page.drawText('PDF MASTER', { x: 48, y: height - 46, size: 10, font: bold, color: info.accent });
    page.drawText(info.heading, { x: 48, y: height - 76, size: 22, font: bold, color: rgb(0.08, 0.11, 0.16) });
    page.drawText(info.sub, { x: 48, y: height - 96, size: 10, font: reg, color: rgb(0.4, 0.45, 0.52) });

    // Body text
    let y = height - 170;
    for (const line of info.lines) {
      const isHeading = line === 'Executive Summary' || line === 'Key Figures' || line === 'Notes:';
      page.drawText(line, {
        x: 48,
        y,
        size: isHeading ? 13 : 11,
        font: isHeading ? bold : reg,
        color: isHeading ? rgb(0.08, 0.11, 0.16) : rgb(0.24, 0.28, 0.35),
      });
      y -= isHeading ? 24 : 20;
    }

    // Subtle visual chart block on page 1 to make compression visible
    if (i === 0) {
      const barBaseY = 230;
      const values = [0.72, 0.55, 0.88, 0.64, 0.93];
      const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
      page.drawRectangle({ x: 48, y: barBaseY - 10, width: width - 96, height: 170, color: rgb(0.96, 0.97, 0.98) });
      page.drawText('Monthly Document Throughput', { x: 64, y: barBaseY + 135, size: 11, font: bold, color: rgb(0.15, 0.19, 0.26) });
      values.forEach((v, idx) => {
        const bx = 78 + idx * 92;
        const bh = v * 95;
        page.drawRectangle({ x: bx, y: barBaseY + 18, width: 46, height: bh, color: info.accent, opacity: 0.82 });
        page.drawText(labels[idx], { x: bx + 13, y: barBaseY + 3, size: 9, font: reg, color: rgb(0.35, 0.4, 0.47) });
      });
    }

    page.drawText(`Sample Document · Page ${i + 1} of 3`, {
      x: 48,
      y: 36,
      size: 9,
      font: reg,
      color: rgb(0.55, 0.59, 0.65),
    });
  }

  doc.setTitle('Quarterly Service Report');
  doc.setAuthor('PDF Master Sample');
  doc.setCreator('PDF Master');

  const bytes = await doc.save({ useObjectStreams: false });
  return { bytes, name: 'sample-service-report.pdf', pageCount: 3 };
}
