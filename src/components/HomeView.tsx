import {
  Camera,
  Minimize2,
  Files,
  Image as ImageIcon,
  FileText,
  ArrowRight,
  Download,
  Eye,
  Scissors,
  PenTool,
  Stamp,
  LayoutGrid,
  FileImage,
} from 'lucide-react';
import { AppView, StorageStats, StoredDocument } from '../types/pdf';
import { formatBytes, formatRelativeDate } from '../lib/format';

interface HomeViewProps {
  docs: StoredDocument[];
  stats: StorageStats;
  onNavigate: (view: AppView) => void;
  onOpenDocInTool: (doc: StoredDocument, targetTool: AppView) => void;
  onDownloadDoc: (doc: StoredDocument) => void;
}

const FEATURED_ACTIONS: Array<{
  id: AppView;
  title: string;
  subtitle: string;
  icon: typeof Camera;
  iconClass: string;
  bgClass: string;
}> = [
  {
    id: 'scan',
    title: 'Scan Document',
    subtitle: 'Camera & filters',
    icon: Camera,
    iconClass: 'text-red-600 dark:text-red-400',
    bgClass: 'bg-red-50 dark:bg-red-950/50',
  },
  {
    id: 'compress',
    title: 'Compress PDF',
    subtitle: 'Shrink file size',
    icon: Minimize2,
    iconClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/50',
  },
  {
    id: 'merge',
    title: 'Merge PDFs',
    subtitle: 'Combine files',
    icon: Files,
    iconClass: 'text-indigo-600 dark:text-indigo-400',
    bgClass: 'bg-indigo-50 dark:bg-indigo-950/50',
  },
  {
    id: 'img2pdf',
    title: 'Images to PDF',
    subtitle: 'Photos to document',
    icon: ImageIcon,
    iconClass: 'text-sky-600 dark:text-sky-400',
    bgClass: 'bg-sky-50 dark:bg-sky-950/50',
  },
  {
    id: 'split',
    title: 'Split & Extract',
    subtitle: 'Pick specific pages',
    icon: Scissors,
    iconClass: 'text-amber-600 dark:text-amber-400',
    bgClass: 'bg-amber-50 dark:bg-amber-950/50',
  },
  {
    id: 'organize',
    title: 'Organize Pages',
    subtitle: 'Reorder & rotate',
    icon: LayoutGrid,
    iconClass: 'text-violet-600 dark:text-violet-400',
    bgClass: 'bg-violet-50 dark:bg-violet-950/50',
  },
  {
    id: 'sign',
    title: 'Sign PDF',
    subtitle: 'Draw & place signature',
    icon: PenTool,
    iconClass: 'text-teal-600 dark:text-teal-400',
    bgClass: 'bg-teal-50 dark:bg-teal-950/50',
  },
  {
    id: 'watermark',
    title: 'Watermark',
    subtitle: 'Text & page numbers',
    icon: Stamp,
    iconClass: 'text-rose-600 dark:text-rose-400',
    bgClass: 'bg-rose-50 dark:bg-rose-950/50',
  },
];

export function HomeView({
  docs,
  stats,
  onNavigate,
  onOpenDocInTool,
  onDownloadDoc,
}: HomeViewProps) {
  return (
    <div className="space-y-8">
      {/* Primary Hero Banner */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-xl">
          <p className="text-xs font-medium text-red-600 dark:text-red-400 mb-2">
            On-Device PDF Studio · 100% Private
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            Scan, compress, and manage PDFs right from your device
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg">
            Capture sharp document scans, shrink oversized files, merge pages, add signatures, and read PDFs locally with zero server uploads.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              Scan Document
            </button>
            <button
              type="button"
              onClick={() => onNavigate('compress')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Minimize2 className="w-4 h-4" />
              Compress PDF
            </button>
          </div>
        </div>

        {/* Clean single-elevation numeric summary strip */}
        <div className="grid grid-cols-3 gap-4 sm:gap-6 pt-5 lg:pt-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 lg:pl-8 shrink-0">
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {stats.totalFiles}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Saved PDFs
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {stats.totalPages}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Total Pages
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatBytes(stats.totalBytesSaved, 1)}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Space Saved
            </p>
          </div>
        </div>
      </section>

      {/* Quick Tools Grid */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            PDF Tools
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('tools')}
            className="text-sm font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            All 11 tools
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
          {FEATURED_ACTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-4 sm:p-5 text-left transition-colors cursor-pointer"
              >
                <div className={`w-11 h-11 rounded-xl ${item.bgClass} ${item.iconClass} flex items-center justify-center mb-3.5 transition-transform duration-150 group-hover:scale-[1.04]`}>
                  <Icon className="w-5 h-5" />
                </div>
                <p className="font-display text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                  {item.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {item.subtitle}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Secondary Row: Reader + Export + Recent Files */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Documents */}
        <section className="lg:col-span-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Recent Files
            </h2>
            {docs.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('files')}
                className="text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                View all
              </button>
            )}
          </div>

          {docs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
              <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
                <FileText className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                No saved documents yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                Documents you scan, compress, merge, or edit are saved here privately in your browser.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('scan')}
                className="mt-4 min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-900 text-xs font-medium transition-colors cursor-pointer"
              >
                Scan your first document
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {docs.slice(0, 5).map((doc) => {
                const saved =
                  doc.originalSizeBytes && doc.originalSizeBytes > doc.sizeBytes
                    ? Math.round(((doc.originalSizeBytes - doc.sizeBytes) / doc.originalSizeBytes) * 100)
                    : 0;
                return (
                  <div
                    key={doc.id}
                    className="px-4 py-3.5 flex items-center gap-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenDocInTool(doc, 'viewer')}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {doc.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
                          {doc.pageCount} {doc.pageCount === 1 ? 'page' : 'pages'} · {formatBytes(doc.sizeBytes)}
                          {saved > 0 ? ` · Saved ${saved}%` : ''} · {formatRelativeDate(doc.updatedAt)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenDocInTool(doc, 'viewer')}
                        aria-label={`Open ${doc.name}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadDoc(doc)}
                        aria-label={`Download ${doc.name}`}
                        className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Secondary Shortcuts */}
        <section className="lg:col-span-4 space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mb-4">
            More Utilities
          </h2>

          <button
            type="button"
            onClick={() => onNavigate('viewer')}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 p-4 flex items-center gap-3.5 text-left transition-colors cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">PDF Reader</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Open, zoom, jump pages & print</p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('pdf2img')}
            className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 p-4 flex items-center gap-3.5 text-left transition-colors cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <FileImage className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">PDF to Images</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Save pages as PNG or JPG</p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          <div className="rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-4">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Local Offline Privacy
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              Every scan, compression, signature, and merge runs strictly inside your browser. Your documents stay on your device.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
