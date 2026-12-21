import {
  Camera,
  Minimize2,
  Files,
  Scissors,
  LayoutGrid,
  Image as ImageIcon,
  Stamp,
  PenTool,
  Eye,
  FileImage,
  FileCog,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AppView } from '../types/pdf';

export interface ToolCatalogItem {
  id: AppView;
  title: string;
  description: string;
  group: 'Capture & Create' | 'Optimize & Combine' | 'Edit & Read';
  icon: LucideIcon;
  accentBg: string;
  accentText: string;
}

export const TOOLS_CATALOG: ToolCatalogItem[] = [
  {
    id: 'scan',
    title: 'Scan Document',
    description: 'Capture paper docs with camera, crop edges, apply B&W or color filters, and export PDF.',
    group: 'Capture & Create',
    icon: Camera,
    accentBg: 'bg-red-50 dark:bg-red-950/50',
    accentText: 'text-red-600 dark:text-red-400',
  },
  {
    id: 'img2pdf',
    title: 'Images to PDF',
    description: 'Convert JPG, PNG, or WebP gallery photos into a clean single or multi-page PDF.',
    group: 'Capture & Create',
    icon: ImageIcon,
    accentBg: 'bg-sky-50 dark:bg-sky-950/50',
    accentText: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'compress',
    title: 'Compress PDF',
    description: 'Reduce heavy PDF file size with selectable quality levels for email and messaging.',
    group: 'Optimize & Combine',
    icon: Minimize2,
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/50',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'merge',
    title: 'Merge PDFs',
    description: 'Combine multiple PDF documents and images into one properly ordered master file.',
    group: 'Optimize & Combine',
    icon: Files,
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/50',
    accentText: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'split',
    title: 'Split & Extract',
    description: 'Pick pages visually or type ranges like 1-3, 5 to extract or split into single files.',
    group: 'Optimize & Combine',
    icon: Scissors,
    accentBg: 'bg-amber-50 dark:bg-amber-950/50',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'organize',
    title: 'Organize Pages',
    description: 'Reorder, rotate 90°, duplicate, or delete individual pages from a visual grid.',
    group: 'Edit & Read',
    icon: LayoutGrid,
    accentBg: 'bg-violet-50 dark:bg-violet-950/50',
    accentText: 'text-violet-600 dark:text-violet-400',
  },
  {
    id: 'watermark',
    title: 'Watermark & Numbers',
    description: 'Stamp custom text watermarks and automatic page numbering across every page.',
    group: 'Edit & Read',
    icon: Stamp,
    accentBg: 'bg-rose-50 dark:bg-rose-950/50',
    accentText: 'text-rose-600 dark:text-rose-400',
  },
  {
    id: 'sign',
    title: 'Sign PDF',
    description: 'Draw or type your signature and place it accurately onto any page of a PDF.',
    group: 'Edit & Read',
    icon: PenTool,
    accentBg: 'bg-teal-50 dark:bg-teal-950/50',
    accentText: 'text-teal-600 dark:text-teal-400',
  },
  {
    id: 'viewer',
    title: 'PDF Reader',
    description: 'Fast built-in viewer with zoom, rotation, page thumbnails, jump navigation, and print.',
    group: 'Edit & Read',
    icon: Eye,
    accentBg: 'bg-slate-100 dark:bg-slate-800/80',
    accentText: 'text-slate-700 dark:text-slate-300',
  },
  {
    id: 'pdf2img',
    title: 'PDF to Images',
    description: 'Export selected or all PDF pages as high-resolution PNG or JPG image files.',
    group: 'Capture & Create',
    icon: FileImage,
    accentBg: 'bg-orange-50 dark:bg-orange-950/50',
    accentText: 'text-orange-600 dark:text-orange-400',
  },
  {
    id: 'metadata',
    title: 'Edit Properties',
    description: 'Inspect, update, or clear PDF title, author, subject, and keyword metadata.',
    group: 'Edit & Read',
    icon: FileCog,
    accentBg: 'bg-zinc-100 dark:bg-zinc-800/80',
    accentText: 'text-zinc-700 dark:text-zinc-300',
  },
];

export const TOOL_GROUPS: Array<ToolCatalogItem['group']> = [
  'Capture & Create',
  'Optimize & Combine',
  'Edit & Read',
];
