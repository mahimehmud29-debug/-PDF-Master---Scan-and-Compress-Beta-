import { ScanFilter } from '../types/pdf';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

export async function processScanImage(params: {
  dataUrl: string;
  filter: ScanFilter;
  brightness: number; // -50..50
  contrast: number;   // -50..50
  rotation: number;   // 0,90,180,270
  crop: { x: number; y: number; w: number; h: number };
  maxDimension?: number;
  quality?: number;
}): Promise<string> {
  const img = await loadImage(params.dataUrl);
  const { crop, rotation, filter, brightness, contrast } = params;
  const maxDim = params.maxDimension ?? 2000;

  const sx = Math.max(0, Math.min(img.width - 1, Math.round(crop.x * img.width)));
  const sy = Math.max(0, Math.min(img.height - 1, Math.round(crop.y * img.height)));
  const sw = Math.max(1, Math.min(img.width - sx, Math.round(crop.w * img.width)));
  const sh = Math.max(1, Math.min(img.height - sy, Math.round(crop.h * img.height)));

  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const rotNorm = ((rotation % 360) + 360) % 360;
  const swap = rotNorm === 90 || rotNorm === 270;

  const canvas = document.createElement('canvas');
  canvas.width = swap ? dh : dw;
  canvas.height = swap ? dw : dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return params.dataUrl;

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotNorm * Math.PI) / 180);
  ctx.drawImage(img, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  if (filter !== 'original' || brightness !== 0 || contrast !== 0) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    // Precompute brightness/contrast factor
    const bOffset = brightness * 2.2;
    let cFactor = (259 * (contrast * 2 + 255)) / (255 * (259 - contrast * 2));

    if (filter === 'magic') {
      // Sample luminance for gentle document white-point stretch
      let sum = 0;
      const step = Math.max(4, Math.floor(data.length / 40000) * 4);
      let count = 0;
      for (let i = 0; i < data.length; i += step) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        count++;
      }
      const avg = count ? sum / count : 140;
      const targetBoost = avg < 165 ? 18 : 8;
      cFactor *= 1.24;

      for (let i = 0; i < data.length; i += 4) {
        let r = cFactor * (data[i] + bOffset + targetBoost - 128) + 128;
        let g = cFactor * (data[i + 1] + bOffset + targetBoost - 128) + 128;
        let b = cFactor * (data[i + 2] + bOffset + targetBoost - 128) + 128;
        // Gently push very bright near-whites toward crisp paper white
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma > 212) {
          const blend = (luma - 212) / 43;
          r = r + (255 - r) * blend * 0.7;
          g = g + (255 - g) * blend * 0.7;
          b = b + (255 - b) * blend * 0.7;
        }
        data[i] = clampByte(r);
        data[i + 1] = clampByte(g);
        data[i + 2] = clampByte(b);
      }
    } else if (filter === 'grayscale') {
      for (let i = 0; i < data.length; i += 4) {
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const v = clampByte(cFactor * (luma + bOffset - 128) + 128);
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
      }
    } else if (filter === 'bw') {
      // Compute threshold based on mean luminance
      let sum = 0;
      const step = Math.max(4, Math.floor(data.length / 40000) * 4);
      let count = 0;
      for (let i = 0; i < data.length; i += step) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        count++;
      }
      const threshold = clampByte((count ? sum / count : 140) - 8 - brightness * 1.4);
      const sharp = 1.65 + (contrast + 50) / 100;

      for (let i = 0; i < data.length; i += 4) {
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const val = luma > threshold ? 255 : Math.max(0, Math.min(255, (luma - threshold) * sharp + 128));
        const crisp = val > 180 ? 255 : val < 95 ? 18 : val;
        data[i] = crisp;
        data[i + 1] = crisp;
        data[i + 2] = crisp;
      }
    } else {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = clampByte(cFactor * (data[i] + bOffset - 128) + 128);
        data[i + 1] = clampByte(cFactor * (data[i + 1] + bOffset - 128) + 128);
        data[i + 2] = clampByte(cFactor * (data[i + 2] + bOffset - 128) + 128);
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  return canvas.toDataURL('image/jpeg', params.quality ?? 0.88);
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function fileToUint8Array(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}
