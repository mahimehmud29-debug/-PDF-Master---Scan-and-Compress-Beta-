import { useRef, useState } from 'react';
import {
  Search,
  FileText,
  Download,
  Trash2,
  Eye,
  Minimize2,
  PenTool,
  Upload,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { AppView, DocumentCategory, StoredDocument } from '../types/pdf';
import { formatBytes, formatRelativeDate, stripPdfExt } from '../lib/format';

interface FilesViewProps {
  docs: StoredDocument[];
  onUploadPdf: (file: File) => Promise<void>;
  onOpenInTool: (doc: StoredDocument, tool: AppView) => void;
  onDownload: (doc: StoredDocument) => void;
  onRename: (doc: StoredDocument, newName: string) => Promise<void>;
  onDelete: (doc: StoredDocument) => Promise<void>;
  onClearAll: () => Promise<void>;
  onNavigate: (view: AppView) => void;
}

const CATEGORIES: Array<{ id: 'all' | DocumentCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'scanned', label: 'Scanned' },
  { id: 'compressed', label: 'Compressed' },
  { id: 'merged', label: 'Merged' },
  { id: 'edited', label: 'Edited' },
  { id: 'imported', label: 'Imported' },
];

export function FilesView({
  docs,
  onUploadPdf,
  onOpenInTool,
  onDownload,
  onRename,
  onDelete,
  onClearAll,
  onNavigate,
}: FilesViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | DocumentCategory>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'largest' | 'name'>('newest');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);

  const filtered = docs
    .filter((doc) => {
      const matchCat = category === 'all' || doc.category === category;
      const q = query.trim().toLowerCase();
      const matchQ = !q || doc.name.toLowerCase().includes(q);
      return matchCat && matchQ;
    })
    .sort((a, b) => {
      if (sortBy === 'largest') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.updatedAt - a.updatedAt;
    });

  const startRename = (doc: StoredDocument) => {
    setEditingId(doc.id);
    setEditValue(stripPdfExt(doc.name));
  };

  const commitRename = async (doc: StoredDocument) => {
    if (editValue.trim()) {
      await onRename(doc, editValue.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      <input
        ref={uploadRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={async (e) => {
          const files = Array.from(e.target.files || []);
          e.target.value = '';
          for (const f of files) {
            await onUploadPdf(f);
          }
        }}
        className="sr-only"
      />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Files
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {docs.length} {docs.length === 1 ? 'document' : 'documents'} stored privately on this device
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => uploadRef.current?.click()}
            className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Import PDF
          </button>
          {docs.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-red-50 hover:text-red-600 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer"
            >
              Clear All
            </button>
          )}
          {confirmClear && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await onClearAll();
                  setConfirmClear(false);
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-medium cursor-pointer"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat.id
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search files…"
              className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-red-500"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="min-h-[38px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            <option value="newest">Newest</option>
            <option value="largest">Largest</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
      </div>

      {/* Document List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/70 p-12 text-center">
          <FileText className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {docs.length === 0 ? 'Your local library is empty' : 'No matching documents'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            {docs.length === 0
              ? 'Scan a document or import an existing PDF to keep it organized right here in your browser.'
              : 'Try adjusting your search or category filter.'}
          </p>
          {docs.length === 0 && (
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('scan')}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-medium cursor-pointer"
              >
                Scan Document
              </button>
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-medium cursor-pointer"
              >
                Import PDF
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filtered.map((doc) => {
            const isEditing = editingId === doc.id;
            const savedPct =
              doc.originalSizeBytes && doc.originalSizeBytes > doc.sizeBytes
                ? Math.round(((doc.originalSizeBytes - doc.sizeBytes) / doc.originalSizeBytes) * 100)
                : 0;

            return (
              <div
                key={doc.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editValue}
                          autoFocus
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(doc);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg border border-red-500 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white flex-1 min-w-0"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(doc)}
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenInTool(doc, 'viewer')}
                        className="text-sm font-semibold text-slate-900 dark:text-white hover:text-red-600 dark:hover:text-red-400 truncate block max-w-full text-left cursor-pointer"
                      >
                        {doc.name}
                      </button>
                    )}
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 capitalize truncate">
                      {doc.category} · {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                      {formatBytes(doc.sizeBytes)}
                      {savedPct > 0 ? ` · Saved ${savedPct}%` : ''} · {formatRelativeDate(doc.updatedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 pl-13 sm:pl-0">
                  <button
                    type="button"
                    onClick={() => onOpenInTool(doc, 'viewer')}
                    title="Open in Reader"
                    aria-label={`Read ${doc.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInTool(doc, 'compress')}
                    title="Compress"
                    aria-label={`Compress ${doc.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInTool(doc, 'sign')}
                    title="Sign"
                    aria-label={`Sign ${doc.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <PenTool className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startRename(doc)}
                    title="Rename"
                    aria-label={`Rename ${doc.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownload(doc)}
                    title="Download"
                    aria-label={`Download ${doc.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(doc)}
                    title="Delete"
                    aria-label={`Delete ${doc.name}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 text-slate-400 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
