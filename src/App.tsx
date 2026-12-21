/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Home,
  Camera,
  Minimize2,
  LayoutGrid,
  FolderOpen,
  Sun,
  Moon,
} from 'lucide-react';
import {
  ActiveDocumentPayload,
  AppView,
  DocumentCategory,
  StoredDocument,
  ToastMessage,
} from './types/pdf';
import {
  clearAllDocuments,
  computeStorageStats,
  deleteDocument,
  getAllDocuments,
  getDocumentBytes,
  renameDocument,
  saveDocument,
} from './lib/storage';
import { createSamplePdf, getPdfPageCount } from './lib/pdfEngine';
import { fileToUint8Array } from './lib/imageFilters';
import { downloadBytes, uid } from './lib/format';
import { HomeView } from './components/HomeView';
import { ToolsHubView } from './components/ToolsHubView';
import { FilesView } from './components/FilesView';
import { ScannerTool } from './components/ScannerTool';
import { ImageToPdfTool } from './components/ImageToPdfTool';
import { CompressTool } from './components/CompressTool';
import { MergeTool } from './components/MergeTool';
import { SplitTool } from './components/SplitTool';
import { OrganizeTool } from './components/OrganizeTool';
import { WatermarkTool } from './components/WatermarkTool';
import { SignTool } from './components/SignTool';
import { ViewerTool } from './components/ViewerTool';
import { PdfToImagesTool } from './components/PdfToImagesTool';
import { MetadataTool } from './components/MetadataTool';
import { ToastContainer } from './components/Toast';

const DESKTOP_NAV: Array<{ id: AppView; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'scan', label: 'Scan' },
  { id: 'compress', label: 'Compress' },
  { id: 'tools', label: 'Tools' },
  { id: 'files', label: 'Files' },
];

const MOBILE_TABS: Array<{ id: AppView; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'scan', label: 'Scan', icon: Camera },
  { id: 'compress', label: 'Compress', icon: Minimize2 },
  { id: 'tools', label: 'Tools', icon: LayoutGrid },
  { id: 'files', label: 'Files', icon: FolderOpen },
];

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [docs, setDocs] = useState<StoredDocument[]>([]);
  const [activeDoc, setActiveDoc] = useState<ActiveDocumentPayload | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pdf_master_theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('pdf_master_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const refreshDocs = useCallback(async () => {
    const list = await getAllDocuments();
    setDocs(list);
  }, []);

  useEffect(() => {
    refreshDocs();
  }, [refreshDocs]);

  const pushToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const navigate = useCallback((nextView: AppView, clearActive = true) => {
    if (clearActive) setActiveDoc(null);
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSaveDocument = useCallback(
    async (
      name: string,
      bytes: Uint8Array,
      category: DocumentCategory,
      pageCount: number,
      originalSizeBytes?: number
    ) => {
      await saveDocument({ name, bytes, category, pageCount, originalSizeBytes });
      await refreshDocs();
    },
    [refreshDocs]
  );

  const loadRecentPayload = useCallback(
    async (doc: StoredDocument): Promise<ActiveDocumentPayload | null> => {
      const bytes = await getDocumentBytes(doc.id);
      if (!bytes) {
        pushToast('Could not load saved PDF from device storage.', 'error');
        return null;
      }
      return { id: doc.id, name: doc.name, bytes, category: doc.category };
    },
    [pushToast]
  );

  const handleOpenDocInTool = useCallback(
    async (doc: StoredDocument, targetTool: AppView) => {
      const payload = await loadRecentPayload(doc);
      if (!payload) return;
      setActiveDoc(payload);
      setView(targetTool);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [loadRecentPayload]
  );

  const handleDownloadDoc = useCallback(
    async (doc: StoredDocument) => {
      const bytes = await getDocumentBytes(doc.id);
      if (!bytes) {
        pushToast('File data unavailable.', 'error');
        return;
      }
      downloadBytes(bytes, doc.name);
      pushToast(`Downloaded ${doc.name}`, 'success');
    },
    [pushToast]
  );

  const handleUploadPdfToLibrary = useCallback(
    async (file: File) => {
      try {
        const bytes = await fileToUint8Array(file);
        const pageCount = await getPdfPageCount(bytes);
        await saveDocument({
          name: file.name,
          bytes,
          category: 'imported',
          pageCount,
        });
        await refreshDocs();
        pushToast(`Imported ${file.name}`, 'success');
      } catch {
        pushToast(`Could not import ${file.name}`, 'error');
      }
    },
    [refreshDocs, pushToast]
  );

  const handleRenameDoc = useCallback(
    async (doc: StoredDocument, newName: string) => {
      await renameDocument(doc.id, newName);
      await refreshDocs();
      pushToast('File renamed', 'success');
    },
    [refreshDocs, pushToast]
  );

  const handleDeleteDoc = useCallback(
    async (doc: StoredDocument) => {
      await deleteDocument(doc.id);
      await refreshDocs();
      pushToast(`Deleted ${doc.name}`, 'info');
    },
    [refreshDocs, pushToast]
  );

  const handleClearAll = useCallback(async () => {
    await clearAllDocuments();
    await refreshDocs();
    pushToast('All local files removed', 'info');
  }, [refreshDocs, pushToast]);

  const handleTrySample = useCallback(async (): Promise<ActiveDocumentPayload> => {
    const sample = await createSamplePdf();
    pushToast('Loaded 3-page sample PDF', 'info');
    return { name: sample.name, bytes: sample.bytes };
  }, [pushToast]);

  const stats = computeStorageStats(docs);

  const isNavActive = (id: AppView) => {
    if (view === id) return true;
    if (id === 'tools' && !['home', 'scan', 'compress', 'files'].includes(view)) return true;
    return false;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#111827] dark:bg-[#0B1120] dark:text-[#F1F5F9]">
      {/* Desktop 3-Zone Top Bar */}
      <header className="hidden lg:block sticky top-0 z-30 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            PDF Master
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="flex items-center gap-7 text-sm font-medium" aria-label="Primary navigation">
            {DESKTOP_NAV.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-red-600 text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => navigate('scan')}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Scan Document
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top App Bar (52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          PDF Master
        </button>

        <button
          type="button"
          onClick={() => setDarkMode((d) => !d)}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 lg:pb-12">
        {view === 'home' && (
          <HomeView
            docs={docs}
            stats={stats}
            onNavigate={(v) => navigate(v)}
            onOpenDocInTool={handleOpenDocInTool}
            onDownloadDoc={handleDownloadDoc}
          />
        )}

        {view === 'tools' && <ToolsHubView onNavigate={(v) => navigate(v)} />}

        {view === 'files' && (
          <FilesView
            docs={docs}
            onUploadPdf={handleUploadPdfToLibrary}
            onOpenInTool={handleOpenDocInTool}
            onDownload={handleDownloadDoc}
            onRename={handleRenameDoc}
            onDelete={handleDeleteDoc}
            onClearAll={handleClearAll}
            onNavigate={(v) => navigate(v)}
          />
        )}

        {view === 'scan' && (
          <ScannerTool
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}

        {view === 'img2pdf' && (
          <ImageToPdfTool
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}

        {view === 'compress' && (
          <CompressTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onBack={() => navigate('home')}
            onSaveDocument={handleSaveDocument}
            onToast={pushToast}
          />
        )}

        {view === 'merge' && (
          <MergeTool
            recentDocs={docs}
            onLoadRecentBytes={(doc) => getDocumentBytes(doc.id)}
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}

        {view === 'split' && (
          <SplitTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}

        {view === 'organize' && (
          <OrganizeTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}

        {view === 'watermark' && (
          <WatermarkTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}

        {view === 'sign' && (
          <SignTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}

        {view === 'viewer' && (
          <ViewerTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onSendToTool={(payload, tool) => {
              setActiveDoc(payload);
              setView(tool);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBack={() => navigate('home')}
            onToast={pushToast}
          />
        )}

        {view === 'pdf2img' && (
          <PdfToImagesTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onBack={() => navigate('home')}
            onToast={pushToast}
          />
        )}

        {view === 'metadata' && (
          <MetadataTool
            initialDoc={activeDoc}
            recentDocs={docs}
            onPickRecent={loadRecentPayload}
            onTrySample={handleTrySample}
            onBack={() => navigate('home')}
            onSaveDocument={(name, bytes, category, pageCount) =>
              handleSaveDocument(name, bytes, category, pageCount)
            }
            onToast={pushToast}
          />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden lg:block border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
        <div className="max-w-[1280px] mx-auto px-6 py-5 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>PDF Master · All files stay strictly on your device</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => navigate('tools')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              All Tools
            </button>
            <button
              type="button"
              onClick={() => navigate('files')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              My Files
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              {darkMode ? 'Light mode' : 'Dark mode'}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Tab Bar (60px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = isNavActive(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate(tab.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
