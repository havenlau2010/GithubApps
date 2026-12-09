import React from 'react';
import { Play, FolderOpen, Info, RefreshCw, Trash2, Tag, Compass, Sparkles, ExternalLink, Bookmark, RotateCcw, Download } from 'lucide-react';
import { AppItem, ResourceCategory } from '../types';
import { resolveAppCategory } from '../constants/categories';
import { CategoryBadge } from './CategoryBadge';

interface AppCardProps {
  app: AppItem;
  onLaunch: (app: AppItem) => void;
  onOpenDir: (app: AppItem) => void;
  onShowDetail: (app: AppItem) => void;
  onCheckUpdate: (app: AppItem) => void;
  onReinstall: (app: AppItem) => void;
  onUninstall: (app: AppItem) => void;
  onSelectTag: (tag: string) => void;
  onSelectCategory?: (category: ResourceCategory) => void;
}

export const AppCard: React.FC<AppCardProps> = ({
  app,
  onLaunch,
  onOpenDir,
  onShowDetail,
  onCheckUpdate,
  onReinstall,
  onUninstall,
  onSelectTag,
  onSelectCategory,
}) => {
  // Generate stable gradient from name
  const getGradient = (str: string) => {
    const gradients = [
      'from-blue-600 to-indigo-600',
      'from-emerald-600 to-teal-600',
      'from-violet-600 to-purple-600',
      'from-amber-600 to-orange-600',
      'from-pink-600 to-rose-600',
      'from-cyan-600 to-blue-600',
    ];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const index = Math.abs(hash) % gradients.length;
    return gradients[index];
  };

  const initial = (app.name || app.repo || 'A').slice(0, 2).toUpperCase();
  const isPending = app.status === 'pending_install';
  const isBookmarkedOnly = app.isBookmarkedOnly || (!app.executablePath && !isPending);
  const category = resolveAppCategory(app);

  return (
    <div className="group relative bg-slate-900/90 border border-slate-800 hover:border-slate-700 hover:bg-slate-900 rounded-xl p-5 transition-all duration-200 flex flex-col justify-between shadow-lg hover:shadow-xl">
      {/* Top row: Avatar, Name, Version, Repo Link */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-xl bg-gradient-to-br ${getGradient(
                app.name
              )} flex items-center justify-center font-bold text-white text-base shadow-md shrink-0`}
            >
              {initial}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-semibold text-slate-100 text-base group-hover:text-brand-400 transition-colors line-clamp-1">
                  {app.name}
                </h3>
                <CategoryBadge category={category} onClick={onSelectCategory} compact />
                {isPending && (
                  <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 animate-pulse">
                    <Download className="w-3 h-3" />
                    待安装
                  </span>
                )}
                {app.hasUpdate && !isPending && (
                  <span className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 animate-pulse">
                    <Sparkles className="w-3 h-3" />
                    有更新
                  </span>
                )}
                {isBookmarkedOnly && !isPending && category === 'program' && (
                  <span className="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                    <Bookmark className="w-3 h-3" />
                    已收录
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                <span>{app.owner}/{app.repo}</span>
                <span>•</span>
                <span className="font-mono text-slate-500">{app.installedVersion}</span>
              </div>
            </div>
          </div>

          <a
            href={app.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="text-slate-500 hover:text-slate-300 p-1 rounded hover:bg-slate-800 transition-colors"
            title="查看 GitHub 仓库"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>

        {/* Core Value Statement (The 1-Sentence Summary) */}
        <div className="mt-4 p-2.5 rounded-lg bg-slate-950/70 border border-slate-800/80">
          <p className="text-xs font-medium text-slate-200 leading-relaxed line-clamp-2">
            💡 {app.aiSummary?.oneSentence || app.description || '暂无详细描述'}
          </p>
        </div>

        {/* Use-cases / When to use */}
        {app.aiSummary?.useCases && (
          <div className="mt-2.5 flex items-start gap-1.5 text-xs text-slate-400">
            <Compass className="w-3.5 h-3.5 text-brand-400 shrink-0 mt-0.5" />
            <span className="line-clamp-1 text-[11px]">
              <strong className="text-slate-300">何时用:</strong> {app.aiSummary.useCases}
            </span>
          </div>
        )}

        {/* Tags */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(app.aiSummary?.tags || []).slice(0, 4).map((tag) => (
            <button
              key={tag}
              onClick={() => onSelectTag(tag)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-slate-800/80 text-slate-300 hover:bg-brand-600/20 hover:text-brand-300 hover:border-brand-500/30 border border-slate-700/50 transition-colors"
            >
              <Tag className="w-2.5 h-2.5" />
              <span>{tag}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="mt-5 pt-3.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
        {/* Primary Action: Launch, Install Pending, or Visit GitHub */}
        {isPending ? (
          <button
            onClick={() => onReinstall(app)}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-medium text-xs shadow-sm transition-all"
            title="立即在此机器下载并安装该工具"
          >
            <Download className="w-3.5 h-3.5" />
            <span>立即安装此工具</span>
          </button>
        ) : !isBookmarkedOnly ? (
          <button
            onClick={() => onLaunch(app)}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-brand-600 hover:bg-brand-500 active:scale-98 text-white font-medium text-xs shadow-sm transition-all"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>立即启动</span>
          </button>
        ) : (
          <a
            href={app.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-98 text-brand-300 font-medium text-xs border border-slate-700/80 transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>访问 GitHub</span>
          </a>
        )}

        {/* Secondary Icons */}
        <div className="flex items-center gap-1">
          {app.installPath ? (
            <button
              onClick={() => onOpenDir(app)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="打开所在文件夹"
            >
              <FolderOpen className="w-4 h-4" />
            </button>
          ) : null}
          <button
            onClick={() => onShowDetail(app)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            title="查看功能详情与备忘笔记"
          >
            <Info className="w-4 h-4" />
          </button>
          <button
            onClick={() => onCheckUpdate(app)}
            className={`p-1.5 rounded-lg transition-colors ${
              app.hasUpdate
                ? 'text-emerald-400 hover:bg-emerald-500/10'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
            title="检查更新"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => onReinstall(app)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-amber-500/10 transition-colors"
            title="重新安装 / 覆盖安装此版本"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={() => onUninstall(app)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
            title={app.installPath ? "卸载工具与文件" : "从知识库移除"}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
