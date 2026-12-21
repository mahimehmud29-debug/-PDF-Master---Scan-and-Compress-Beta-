import { useEffect, useState } from 'react';
import {
  RotateCw,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  Download,
  Save,
  RotateCcw,
} from 'lucide-react';
import { ActiveDocumentPayload, StoredDocument } from '../types/pdf';
import { destroyPdfProxy, loadPdfProxy, organizePdf, renderPageThumbnailDataUrl } from '../lib/pdfEngine';
import { fileToUint8Array } from '../lib/imageFilters';
import { downloadBytes, stripPdfExt, uid } from '../lib/format';
import { ToolHeader } from './ToolHeader';
import { DropZone } from './DropZone';

interface OrganizedPage {
  id: string;
  sourcePageNumber: number;
  rotationDelta: number;
  thumbUrl: string;
}

interface OrganizeToolProps {
  initialDoc: ActiveDocumentPayload | null;
  recentDocs: StoredDocument[];
  onPickRecent: (doc: StoredDocument) => Promise<ActiveDocumentPayload | null>;
  onTrySample: () => Promise<ActiveDocumentPayload>;
  onBack: () => void;
  onSaveDocument: (name: string, bytes: Uint8Array, category: 'edited', pageCount: number) => Promise<void>;
  onToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

export function OrganizeTool({
  initialDoc,
  recentDocs,
  onPickRecent,
  onTrySample,
  onBack,
  onSaveDocument,
  onToast,
}: OrganizeToolProps) {
  const [source, setSource] = useState<ActiveDocumentPayload | null>(initialDoc);
  const [pages, setPages] = useState<OrganizedPage[]>([]);
  const [initialSnapshot, setInitialSnapshot] = useState<OrganizedPage[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);

  useEffect(() => {
    if (initialDoc) setSource(initialDoc);
  }, [initialDoc]);

  useEffect(() => {
    let active = true;
    if (!source) {
      setPages([]);
      return;
    }

    (async () => {
      setLoading(true);
      try {
        const proxy = await loadPdfProxy(source.bytes);
        const list: OrganizedPage[] = [];
        for (let i = 1; i <= proxy.numPages; i++) {
          if (!active) break;
          const thumbUrl = await renderPageThumbnailDataUrl(proxy, i, 240);
          list.push({
            id: uid('pg'),
            sourcePageNumber: i,
            rotationDelta: 0,
            thumbUrl,
          });
        }
        destroyPdfProxy(proxy);
        if (active) {
          setPages(list);
          setInitialSnapshot(list);
        }
      } catch {
        onToast('Unable to load PDF pages.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [source]);

  const rotatePage = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotationDelta: (p.rotationDelta + 90) % 360 } : p))
    );
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const duplicatePage = (idx: number) => {
    setPages((prev) => {
      const orig = prev[idx];
      const copy = [...prev];
      copy.splice(idx + 1, 0, { ...orig, id: uid('pg') });
      return copy;
    });
  };

  const removePage = (id: string) => {
    if (pages.length <= 1) {
      onToast('A PDF must keep at least one page.', 'info');
      return;
    }
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const handleExport = async (shouldDownload: boolean) => {
    if (!source || pages.length === 0) return;
    setSaving(true);
    try {
      const outBytes = await organizePdf(
        source.bytes,
        pages.map((p) => ({ sourcePageNumber: p.sourcePageNumber, rotationDelta: p.rotationDelta }))
      );
      const outName = `${stripPdfExt(source.name)}-organized.pdf`;
      await onSaveDocument(outName, outBytes, 'edited', pages.length);
      if (shouldDownload) downloadBytes(outBytes, outName);
      onToast(shouldDownload ? `Downloaded ${outName}` : `Saved ${outName}`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save organized PDF', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <ToolHeader
        title="Organize Pages"
        description="Visually reorder, rotate, duplicate, or remove pages from any PDF document."
        onBack={onBack}
        actions={
          source && (
            <>
              <button
                type="button"
                onClick={() => setPages(initialSnapshot)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleExport(false)}
                className="min-h-[40px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleExport(true)}
                className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                {saving ? 'Saving…' : 'Export PDF'}
              </button>
            </>
          )
        }
      />

      {!source ? (
        <DropZone
          accept="application/pdf,.pdf"
          title="Select a PDF to organize"
          subtitle="Open any PDF to visually rearrange page order, rotate sideways scans, duplicate, or delete unwanted pages."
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
      ) : loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-16 text-center text-sm text-slate-500">
          Rendering page grid…
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              {source.name} · {pages.length} {pages.length === 1 ? 'page' : 'pages'}
            </p>
            <button
              type="button"
              onClick={() => setSource(null)}
              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
            >
              Choose different file
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {pages.map((p, idx) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-col"
              >
                <div className="aspect-[3/4] rounded-xl bg-slate-100 dark:bg-slate-950 overflow-hidden flex items-center justify-center p-1">
                  <img
                    src={p.thumbUrl}
                    alt={`Page ${idx + 1}`}
                    style={{ transform: `rotate(${p.rotationDelta}deg)` }}
                    className="max-w-full max-h-full object-contain bg-white shadow-sm transition-transform duration-150"
                  />
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums px-0.5">
                  <span>#{idx + 1}</span>
                  <span>src {p.sourcePageNumber}</span>
                </div>

                <div className="mt-2 grid grid-cols-5 gap-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => movePage(idx, -1)}
                    aria-label="Move left"
                    className="min-h-[32px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pages.length - 1}
                    onClick={() => movePage(idx, 1)}
                    aria-label="Move right"
                    className="min-h-[32px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-25 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotatePage(p.id)}
                    aria-label="Rotate 90 degrees"
                    className="min-h-[32px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicatePage(idx)}
                    aria-label="Duplicate page"
                    className="min-h-[32px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removePage(p.id)}
                    aria-label="Delete page"
                    className="min-h-[32px] rounded-lg hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 flex items-center justify-center text-slate-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
