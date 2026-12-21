import React, { useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Download,
  Save,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { StoredDocument } from '../types/pdf';
import { getPdfPageCount, mergeItemsToPdf, MergeInputItem } from '../lib/pdfEngine';
import { fileToDataUrl, fileToUint8Array } from '../lib/imageFilters';
import { downloadBytes, formatBytes, sanitizePdfName, uid } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';

interface EnrichedMergeItem extends MergeInputItem {
  pageCount: number;
  sizeBytes: number;
}

interface MergeToolProps {
  recentDocs: StoredDocument[];
  onLoadRecentBytes: (doc: StoredDocument) => Promise<Uint8Array | null>;
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'merged', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MergeTool({
  recentDocs,
  onLoadRecentBytes,
  onBack,
  onSaveDocument,
  onToast,
}: MergeToolProps) {
  const [items, setItems] = useState<EnrichedMergeItem[]>([]);
  const [docName, setDocName] = useState('merged-document');
  const [merging, setMerging] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const addRef = useRef<HTMLInputElement>(null);

  const totalPages = items.reduce((acc, i) => acc + i.pageCount, 0);
  const totalSize = items.reduce((acc, i) => acc + i.sizeBytes, 0);

  const addFiles = async (files: File[]) => {
    const added: EnrichedMergeItem[] = [];
    for (const file of files) {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        try {
          const bytes = await fileToUint8Array(file);
          const pageCount = await getPdfPageCount(bytes);
          added.push({
            id: uid('m'),
            name: file.name,
            type: 'pdf',
            bytes,
            pageCount,
            sizeBytes: bytes.byteLength,
          });
        } catch {
          onToast(`Could not read PDF: ${file.name}`, 'error');
        }
      } else if (file.type.startsWith('image/')) {
        try {
          const dataUrl = await fileToDataUrl(file);
          added.push({
            id: uid('m'),
            name: file.name,
            type: 'image',
            dataUrl,
            pageCount: 1,
            sizeBytes: file.size,
          });
        } catch {
          onToast(`Could not read image: ${file.name}`, 'error');
        }
      }
    }
    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
    }
  };

  const addRecent = async (doc: StoredDocument) => {
    const bytes = await onLoadRecentBytes(doc);
    if (!bytes) return;
    setItems((prev) => [
      ...prev,
      {
        id: uid('m'),
        name: doc.name,
        type: 'pdf',
        bytes,
        pageCount: doc.pageCount,
        sizeBytes: bytes.byteLength,
      },
    ]);
    onToast(`Added ${doc.name}`, 'info');
  };

  const move = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [el] = copy.splice(idx, 1);
      copy.splice(target, 0, el);
      return copy;
    });
  };

  const remove = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMerge = async (shouldDownload: boolean) => {
    if (items.length < 2) {
      onToast('Add at least 2 files to merge.', 'info');
      return;
    }
    setMerging(true);
    setProgress({ current: 0, total: items.length });
    try {
      const { bytes, pageCount } = await mergeItemsToPdf(items, (current, total) =>
        setProgress({ current, total })
      );
      const filename = sanitizePdfName(docName);
      await onSaveDocument(filename, bytes, 'merged', pageCount);
      if (shouldDownload) downloadBytes(bytes, filename);
      onToast(
        shouldDownload ? `Merged ${pageCount} pages into ${filename}` : `Saved ${filename} to My Files`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to merge PDFs', 'error');
    } finally {
      setMerging(false);
    }
  };

  return (
    <div>
      <input
        ref={addRef}
        type="file"
        accept="application/pdf,.pdf,image/*"
        multiple
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          if (files.length) addFiles(files);
        }}
        className="sr-only"
      />

      <ToolHeader
        title="Merge PDFs"
        description="Combine multiple PDFs and images into one unified, ordered document."
        onBack={onBack}
        actions={
          items.length > 0 && (
            <button
              type="button"
              onClick={() => addRef.current?.click()}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add More Files
            </button>
          )
        }
      />

      {items.length === 0 ? (
        <DropZone
          accept="application/pdf,.pdf,image/*"
          multiple
          title="Select PDFs or images to merge"
          subtitle="You can mix PDF documents and image files together, then reorder them in any sequence before merging."
          buttonLabel="Choose Files"
          onFilesSelected={addFiles}
          recentDocs={recentDocs}
          onPickRecent={addRecent}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {items.map((item, idx) => (
                <div key={item.id} className="p-3.5 flex items-center gap-3.5">
                  <span className="font-mono text-xs text-slate-400 w-5 text-center tabular-nums">
                    {idx + 1}
                  </span>
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      item.type === 'pdf'
                        ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                        : 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400'
                    }`}
                  >
                    {item.type === 'pdf' ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      {item.type.toUpperCase()} · {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {formatBytes(item.sizeBytes)}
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
                      disabled={idx === items.length - 1}
                      onClick={() => move(idx, 1)}
                      aria-label="Move down"
                      className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(item.id)}
                      aria-label="Remove file"
                      className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 flex items-center justify-center text-slate-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {recentDocs.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Quick-add from My Files
                </p>
                <div className="flex flex-wrap gap-2">
                  {recentDocs.slice(0, 5).map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => addRecent(doc)}
                      className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 text-xs text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 max-w-[200px] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      <span className="truncate">{doc.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Merge Summary
              </h2>
              <div className="grid grid-cols-2 gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {items.length}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Input files</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                    {totalPages}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Combined pages</p>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 tabular-nums">
                Estimated total size: {formatBytes(totalSize)}
              </p>
            </div>

            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Output File Name
              <input
                type="text"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                className="mt-1.5 w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
              />
            </label>

            {merging && (
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-red-600 transition-all"
                  style={{
                    width: `${progress.total ? (progress.current / progress.total) * 100 : 15}%`,
                  }}
                />
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={merging || items.length < 2}
                onClick={() => handleMerge(true)}
                className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {merging ? 'Merging…' : 'Merge & Download'}
              </button>
              <button
                type="button"
                disabled={merging || items.length < 2}
                onClick={() => handleMerge(false)}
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
