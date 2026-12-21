import { useState } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import { AppView } from '../types/pdf';
import { TOOL_GROUPS, TOOLS_CATALOG } from '../lib/toolsCatalog';

interface ToolsHubViewProps {
  onNavigate: (view: AppView) => void;
}

export function ToolsHubView({ onNavigate }: ToolsHubViewProps) {
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('All');

  const filtered = TOOLS_CATALOG.filter((tool) => {
    const matchesGroup = activeGroup === 'All' || tool.group === activeGroup;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      !q ||
      tool.title.toLowerCase().includes(q) ||
      tool.description.toLowerCase().includes(q) ||
      tool.group.toLowerCase().includes(q);
    return matchesGroup && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            All PDF Tools
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Every tool processes files locally in your browser with no upload limits.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-red-500"
          />
        </div>
      </div>

      {/* Interactive segmented filter tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['All', ...TOOL_GROUPS].map((group) => (
          <button
            key={group}
            type="button"
            onClick={() => setActiveGroup(group)}
            className={`min-h-[38px] px-4 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeGroup === group
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {group}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">No tools match "{query}"</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveGroup('All');
            }}
            className="mt-3 text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onNavigate(tool.id)}
                className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-5 text-left flex flex-col justify-between transition-colors cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className={`w-11 h-11 rounded-xl ${tool.accentBg} ${tool.accentText} flex items-center justify-center shrink-0`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors mt-1" />
                  </div>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mb-1">{tool.group}</p>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {tool.title}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                    {tool.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
