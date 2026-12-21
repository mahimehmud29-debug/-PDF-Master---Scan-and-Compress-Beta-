import { useEffect, useState } from 'react';
import { Download, Save, RotateCcw, Eraser } from 'lucide-react';
import { ActiveDocumentPayload, StoredDocument } from '../types/pdf';
import { PdfMetadataInfo, readPdfMetadata, writePdfMetadata } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { downloadBytes, stripPdfExt } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';

interface MetadataToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'edited', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function MetadataTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onBack,
  onSaveDocument,
  onToast,
}: MetadataToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [meta, setMeta] = useState<PdfMetadataInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (initialDoc) setSource(initialDoc);
  }, [initialDoc]);

  useEffect(() => {
    if (!source) {
      setMeta(null);
      return;
    }
    readPdfMetadata(source.bytes)
      .then(setMeta)
      .catch(() => onToast('Could not read metadata from this PDF.', 'error'));
  }, [source]);

  const handleSave = async (shouldDownload: boolean) => {
    if (!source || !meta) return;
    setSaving(true);
    try {
      const outBytes = await writePdfMetadata(source.bytes, {
        title: meta.title,
        author: meta.author,
        subject: meta.subject,
        keywords: meta.keywords,
        creator: meta.creator,
        producer: meta.producer,
      });
      const outName = `${stripPdfExt(source.name)}-updated.pdf`;
      await onSaveDocument(outName, outBytes, 'edited', meta.pageCount);
      if (shouldDownload) downloadBytes(outBytes, outName);
      onToast(shouldDownload ? `Downloaded ${outName}` : `Saved ${outName}`, 'success');
    } catch {
      onToast('Failed to update metadata.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ToolHeader
        title="Edit PDF Properties"
        description="Inspect, update, or clear document title, author, subject, and keywords."
        onBack={onBack}
        actions={
          source && (
            <button
              type="button"
              onClick={() => setSource(null)}
              className="min-h-[40px] px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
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
          title="Select a PDF to inspect properties"
          subtitle="Clean up or personalize document metadata before sharing professionally."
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
      ) : meta ? (
        <div className="max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{source.name}</p>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">{meta.pageCount} pages</p>
            </div>
            <button
              type="button"
              onClick={() =>
                setMeta({
                  ...meta,
                  title: '',
                  author: '',
                  subject: '',
                  keywords: '',
                  creator: '',
                  producer: '',
                })
              }
              className="text-xs font-medium text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              Strip all metadata
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                { key: 'title', label: 'Document Title' },
                { key: 'author', label: 'Author' },
                { key: 'subject', label: 'Subject' },
                { key: 'keywords', label: 'Keywords (comma separated)' },
                { key: 'creator', label: 'Creator App' },
                { key: 'producer', label: 'Producer' },
              ] as const
            ).map(({ key, label }) => (
              <label key={key} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {label}
                <input
                  type="text"
                  value={meta[key]}
                  onChange={(e) => setMeta({ ...meta, [key]: e.target.value })}
                  className="mt-1.5 w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(true)}
              className="min-h-[44px] px-6 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Save & Download
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave(false)}
              className="min-h-[44px] px-5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save to My Files
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
