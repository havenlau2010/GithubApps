import React from 'react';
import {
  Play,
  FolderOpen,
  Info,
  RefreshCw,
  Trash2,
  Tag,
  Sparkles,
  ExternalLink,
  Bookmark,
  RotateCcw,
  Download,
} from 'lucide-react';
import { AppItem, ResourceCategory } from '../types';
import { resolveAppCategory } from '../constants/categories';
import { CategoryBadge } from './CategoryBadge';

interface AppListItemProps {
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

export const AppListItem: React.FC<AppListItemProps> = ({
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
    <div className="group bg-slate-900/85 hover:bg-slate-900 border border-slate-800/90 hover:border-slate-700/80 rounded-xl p-4 transition-all duration-200 shadow-md hover:shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
      {/* Left: Avatar & App identity & Summary */}
      <div className="flex items-start md:items-center gap-3.5 flex-1 min-w-0">
        <div
          className={`w-11 h-11 rounded-xl bg-gradient-to-br ${getGradient(
            app.name
          )} flex items-center justify-center font-bold text-white text-sm shadow-md shrink-0`}
        >
          {initial}
        </div>

        <div className="flex-1 min-w-0">
          {/* Top Line: Name + Badges + Repo */}
          <div className="flex flex-wrap items-center gap-2">
            <h3
              onClick={() => onShowDetail(app)}
              className="font-semibold text-slate-100 text-sm sm:text-base group-hover:text-brand-400 transition-colors cursor-pointer truncate max-w-xs"
              title="点击查看详情"
            >
              {app.name}
            </h3>

            <CategoryBadge category={category} onClick={onSelectCategory} compact />

            {isPending && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 animate-pulse shrink-0">
                <Download className="w-2.5 h-2.5" />
                待安装
              </span>
            )}
            {app.hasUpdate && !isPending && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 animate-pulse shrink-0">
                <Sparkles className="w-2.5 h-2.5" />
                有更新
              </span>
            )}
            {isBookmarkedOnly && !isPending && category === 'program' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 shrink-0">
                <Bookmark className="w-2.5 h-2.5" />
                已收录
              </span>
            )}

            <span className="text-slate-600 hidden sm:inline">•</span>

            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="truncate max-w-[140px] font-mono text-[11px] text-slate-400">
                {app.owner}/{app.repo}
              </span>
              <a
                href={app.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="text-slate-500 hover:text-slate-300 p-0.5 rounded transition-colors"
                title="访问 GitHub 仓库"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <span className="text-slate-600 hidden sm:inline">•</span>
            <span className="text-[11px] font-mono text-slate-400 bg-slate-950/60 px-1.5 py-0.5 rounded border border-slate-800">
              {app.installedVersion}
            </span>
          </div>

          {/* Description & Tags */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-xs text-slate-300 line-clamp-1 max-w-xl">
              💡 {app.aiSummary?.oneSentence || app.description || '暂无详细描述'}
            </p>

            {/* Tag Pills */}
            {(app.aiSummary?.tags || []).slice(0, 3).map((tag) => (
              <button
                key={tag}
                onClick={() => onSelectTag(tag)}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-slate-800/80 text-slate-300 hover:bg-brand-600/20 hover:text-brand-300 hover:border-brand-500/30 border border-slate-700/40 transition-colors"
              >
                <Tag className="w-2 h-2" />
                <span>{tag}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2 self-end md:self-center shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-800/80 w-full md:w-auto justify-between md:justify-end">
        {/* Primary Action Button */}
        {isPending ? (
          <button
            onClick={() => onReinstall(app)}
            className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-98 text-white font-medium text-xs shadow-sm transition-all"
            title="立即在此机器下载并安装该工具"
          >
            <Download className="w-3.5 h-3.5" />
            <span>安装工具</span>
          </button>
        ) : !isBookmarkedOnly ? (
          <button
            onClick={() => onLaunch(app)}
            className="flex items-center justify-center gap-1.5 py-1.5 px-3.5 rounded-lg bg-brand-600 hover:bg-brand-500 active:scale-98 text-white font-medium text-xs shadow-sm transition-all"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>启动</span>
          </button>
        ) : (
          <a
            href={app.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-98 text-brand-300 font-medium text-xs border border-slate-700/80 transition-all"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>访问</span>
          </a>
        )}

        {/* Secondary Icons */}
        <div className="flex items-center gap-0.5">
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
