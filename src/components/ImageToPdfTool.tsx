import React, { useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Download,
  Save,
  Image as ImageIcon,
} from 'lucide-react';
import { fileToDataUrl } from '../lib/imageFilters';
import { imagesToPdf } from '../lib/pdfEngine';
import { downloadBytes, sanitizePdfName, uid } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';

interface ImageItem {
  id: string;
  name: string;
  dataUrl: string;
  sizeBytes: number;
}

interface ImageToPdfToolProps {
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'imported', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function ImageToPdfTool({ onBack, onSaveDocument, onToast }: ImageToPdfToolProps) {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [docName, setDocName] = useState('images-document');
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [margin, setMargin] = useState<'none' | 'small' | 'normal'>('small');
  const [building, setBuilding] = useState(false);
  const addMoreRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) {
      onToast('Please choose image files (JPG, PNG, WebP).', 'error');
      return;
    }
    try {
      const next: ImageItem[] = [];
      for (const file of valid) {
        const dataUrl = await fileToDataUrl(file);
        next.push({
          id: uid('img'),
          name: file.name,
          dataUrl,
          sizeBytes: file.size,
        });
      }
      setImages((prev) => [...prev, ...next]);
    } catch {
      onToast('Failed to read selected images.', 'error');
    }
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const remove = (id: string) => {
    setImages((prev) => prev.filter((item) => item.id !== id));
  };

  const handleConvert = async (shouldDownload: boolean) => {
    if (images.length === 0) return;
    setBuilding(true);
    try {
      const pdfBytes = await imagesToPdf(
        images.map((i) => i.dataUrl),
        { pageSize, orientation, margin }
      );
      const filename = sanitizePdfName(docName);
      await onSaveDocument(filename, pdfBytes, 'imported', images.length);
      if (shouldDownload) {
        downloadBytes(pdfBytes, filename);
      }
      onToast(
        shouldDownload ? `Converted & downloaded ${filename}` : `Saved ${filename} to My Files`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Conversion failed', 'error');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div>
      <input
        ref={addMoreRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (files.length) addFiles(files);
        }}
        className="sr-only"
      />

      <ToolHeader
        title="Images to PDF"
        description="Combine JPG, PNG, or WebP photos into a clean single or multi-page PDF document."
        onBack={onBack}
        actions={
          images.length > 0 && (
            <button
              type="button"
              onClick={() => addMoreRef.current?.click()}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Images
            </button>
          )
        }
      />

      {images.length === 0 ? (
        <DropZone
          accept="image/*"
          multiple
          title="Select images to convert"
          subtitle="Choose one or multiple JPG, PNG, or WebP photos from your device gallery to turn them into a single PDF."
          buttonLabel="Choose Images"
          onFilesSelected={addFiles}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {images.map((item, idx) => (
                <div key={item.id} className="p-3.5 flex items-center gap-4">
                  <div className="w-12 h-14 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                    {item.dataUrl ? (
                      <img src={item.dataUrl} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      Page {idx + 1} · {(item.sizeBytes / 1024).toFixed(0)} KB
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      aria-label="Move up"
                      className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === images.length - 1}
                      onClick={() => move(idx, 1)}
                      aria-label="Move down"
                      className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      aria-label="Remove image"
                      className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 flex items-center justify-center text-slate-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Output PDF Name
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                className="mt-1.5 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
              />
            </label>

            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">Page Size</p>
              <div className="grid grid-cols-3 gap-1.5">
                {(['a4', 'letter', 'fit'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPageSize(sz)}
                    className={`min-h-[38px] rounded-lg text-xs font-medium border uppercase cursor-pointer ${
                      pageSize === sz
                        ? 'bg-red-600 text-white border-red-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {pageSize !== 'fit' && (
              <>
                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">Orientation</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['auto', 'portrait', 'landscape'] as const).map((ori) => (
                      <button
                        key={ori}
                        type="button"
                        onClick={() => setOrientation(ori)}
                        className={`min-h-[38px] rounded-lg text-xs font-medium border capitalize cursor-pointer ${
                          orientation === ori
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {ori}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">Page Margins</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['none', 'small', 'normal'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMargin(m)}
                        className={`min-h-[38px] rounded-lg text-xs font-medium border capitalize cursor-pointer ${
                          margin === m
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={building}
                onClick={() => handleConvert(true)}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {building ? 'Converting…' : `Create & Download (${images.length})`}
              </button>
              <button
                type="button"
                disabled={building}
                onClick={() => handleConvert(false)}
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
