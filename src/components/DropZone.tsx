import React, { useRef, useState } from 'react';
import { Upload, FileText } from 'lucide-react';
import { StoredDocument } from '../types/pdf';
import { formatBytes } from '../lib/format';

interface DropZoneProps {
  accept: string;
  multiple?: boolean;
  title: string;
  subtitle: string;
  buttonLabel: string;
  onFilesSelected: (files: File[]) => void;
  onTrySample?: () => void;
  sampleLoading?: boolean;
  recentDocs?: StoredDocument[];
  onPickRecent?: (doc: StoredDocument) => void;
}

export function DropZone({
  accept,
  multiple = false,
  title,
  subtitle,
  buttonLabel,
  onFilesSelected,
  onTrySample,
  sampleLoading = false,
  recentDocs,
  onPickRecent,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]]);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onFilesSelected(multiple ? files : [files[0]]);
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-2xl border border-dashed px-6 py-12 sm:py-16 text-center transition-colors ${
          isDragging
            ? 'border-red-500 bg-red-50/70 dark:bg-red-950/20'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/70 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleInputChange}
          className="sr-only"
        />

        <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-5 text-red-600 dark:text-red-400">
          <Upload className="w-6 h-6" />
        </div>

        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mb-2">
          {title}
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-7 leading-relaxed">
          {subtitle}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {buttonLabel}
          </button>

          {onTrySample && (
            <button
              type="button"
              disabled={sampleLoading}
              onClick={onTrySample}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {sampleLoading ? 'Creating sample…' : 'Try sample PDF'}
            </button>
          )}
        </div>

        <p className="mt-5 text-xs text-slate-400 dark:text-slate-500">
          Files are processed locally on your device · Never uploaded to any server
        </p>
      </div>

      {recentDocs && recentDocs.length > 0 && onPickRecent && (
        <div>
          <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
            Or pick from your local files
          </h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 overflow-hidden">
            {recentDocs.slice(0, 4).map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onPickRecent(doc)}
                className="w-full min-h-[54px] px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
              >
                <FileText className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {doc.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} · {formatBytes(doc.sizeBytes)}
                  </p>
                </div>
                <span className="text-xs font-medium text-red-600 dark:text-red-400 whitespace-nowrap shrink-0">
                  Select
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
