import React, { useState, useEffect } from 'react';
import {
  X,
  Play,
  FolderOpen,
  Sparkles,
  Tag,
  Compass,
  FileText,
  Save,
  Check,
  ExternalLink,
  Bookmark,
  RotateCcw,
} from 'lucide-react';
import { AppItem, ResourceCategory } from '../types';
import { TauriBridge } from '../services/tauriBridge';
import { RESOURCE_CATEGORIES, resolveAppCategory } from '../constants/categories';
import { CategoryBadge, CategoryIcon } from './CategoryBadge';

interface AppDetailModalProps {
  app: AppItem | null;
  isOpen: boolean;
  onClose: () => void;
  onLaunch: (app: AppItem) => void;
  onOpenDir: (app: AppItem) => void;
  onReinstall: (app: AppItem) => void;
  onUpdateAppNotes: (appId: string, notes: string, customTags: string[], category: ResourceCategory) => void;
}

export const AppDetailModal: React.FC<AppDetailModalProps> = ({
  app,
  isOpen,
  onClose,
  onLaunch,
  onOpenDir,
  onReinstall,
  onUpdateAppNotes,
}) => {
  const [notes, setNotes] = useState(app?.userNotes || '');
  const [customTagsInput, setCustomTagsInput] = useState((app?.customTags || []).join(', '));
  const [selectedCategory, setSelectedCategory] = useState<ResourceCategory>(
    app ? resolveAppCategory(app) : 'program'
  );
  const [isSaved, setIsSaved] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    if (app) {
      setNotes(app.userNotes || '');
      setCustomTagsInput((app.customTags || []).join(', '));
      setSelectedCategory(resolveAppCategory(app));
      setIsSaved(false);
    }
  }, [app?.id, isOpen]);

  if (!isOpen || !app) return null;

  const handleSaveNotes = () => {
    const tagsArray = customTagsInput
      .split(/[,，\s]+/)
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);
    onUpdateAppNotes(app.id, notes, tagsArray, selectedCategory);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleRescan = async () => {
    if (!app.installPath) return;
    setIsScanning(true);
    const res = await TauriBridge.rescanExecutable(app.installPath, app.id);
    setIsScanning(false);
    if (res.success && res.executablePath) {
      alert(`已重新定位主程序:\n${res.executablePath}`);
      window.location.reload();
    } else {
      alert(res.error || '未在安装目录中检测到 .exe 可执行文件');
    }
  };

  const isBookmarkedOnly = app.isBookmarkedOnly || !app.executablePath;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-600/20 text-brand-400 border border-brand-500/30 flex items-center justify-center font-bold text-sm">
              {(app.name || 'A').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold text-white text-base">{app.name}</h2>
                <CategoryBadge category={selectedCategory} />
                <span className="text-xs text-slate-400 font-mono">({app.installedVersion})</span>
                {isBookmarkedOnly && selectedCategory === 'program' && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 flex items-center gap-1">
                    <Bookmark className="w-3 h-3" />
                    已收录
                  </span>
                )}
              </div>
              <a
                href={app.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1 mt-0.5"
              >
                <span>{app.owner}/{app.repo}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* AI Knowledge Profile */}
          <div className="p-4 rounded-xl bg-gradient-to-b from-brand-950/40 to-slate-950 border border-brand-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-brand-300">
                <Sparkles className="w-4 h-4 text-brand-400" />
                <span>AI 功能核心画像</span>
              </div>
              <span className="text-[10px] text-slate-500 font-mono">
                由 {app.aiSummary?.generatedBy?.toUpperCase() || 'FALLBACK'} 提炼
              </span>
            </div>

            {/* 1-Sentence Core Purpose */}
            <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800">
              <span className="text-xs text-slate-400 block mb-1">💡 核心功能定位:</span>
              <p className="text-sm font-semibold text-white leading-relaxed">
                {app.aiSummary?.oneSentence || app.description || '暂无描述'}
              </p>
            </div>

            {/* Core features list */}
            {app.aiSummary?.coreFeatures && app.aiSummary.coreFeatures.length > 0 && (
              <div className="text-xs">
                <span className="text-slate-400 block mb-1.5 font-medium">✨ 核心功能亮点:</span>
                <ul className="space-y-1.5 pl-4 list-disc text-slate-300">
                  {app.aiSummary.coreFeatures.map((feat, i) => (
                    <li key={i}>{feat}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Usage Scenarios */}
            {app.aiSummary?.useCases && (
              <div className="flex items-start gap-2 text-xs text-slate-300 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80">
                <Compass className="w-4 h-4 text-brand-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-400">何时使用: </span>
                  <span>{app.aiSummary.useCases}</span>
                </div>
              </div>
            )}

            {/* Tags */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(app.aiSummary?.tags || []).map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded-md bg-brand-500/10 text-brand-300 border border-brand-500/20 text-[11px]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          {/* User Notes & Custom Tags */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <FileText className="w-4 h-4 text-slate-400" />
                <span>自定义备忘笔记与标签 (个人心得 / 常用命令行)</span>
              </div>
              <button
                onClick={handleSaveNotes}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-brand-300 font-medium transition-colors"
              >
                {isSaved ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">已保存</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>保存笔记</span>
                  </>
                )}
              </button>
            </div>

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="记录您在这个工具上的使用备忘，例如：常用启动参数、账号密码规则、与其它工具配合的心得..."
              rows={3}
              className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-brand-500"
            />

            <div>
              <label className="block text-[11px] text-slate-400 mb-1.5">
                资源分类 (切换后点击右上角“保存笔记”生效):
              </label>
              <div className="flex flex-wrap gap-1.5">
                {RESOURCE_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-all ${
                        active
                          ? cat.activeTabClass + ' border-transparent'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      <CategoryIcon category={cat.id} className="w-3.5 h-3.5" />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                自定义个性化标签 (以逗号分隔，例如: 工作必备, 离线, 逆向):
              </label>
              <input
                type="text"
                value={customTagsInput}
                onChange={(e) => setCustomTagsInput(e.target.value)}
                placeholder="标签1, 标签2..."
                className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-brand-500"
              />
            </div>
          </div>

          {/* Technical Info */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 text-xs space-y-1.5 text-slate-400 font-mono">
            {app.installPath ? (
              <div className="flex items-center justify-between">
                <span>安装目录:</span>
                <button
                  onClick={() => onOpenDir(app)}
                  className="text-brand-400 hover:underline flex items-center gap-1"
                >
                  <span className="truncate max-w-xs">{app.installPath}</span>
                  <FolderOpen className="w-3 h-3 shrink-0" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span>安装状态:</span>
                <span className="text-slate-300">未下载本地安装包（已收录项目知识画像）</span>
              </div>
            )}
            {app.installPath && (
              <div className="flex items-center justify-between">
                <span>主执行文件:</span>
                <div className="flex items-center gap-2">
                  <span className="text-slate-300 truncate max-w-xs">{app.executablePath || '未找到'}</span>
                  <button
                    onClick={handleRescan}
                    disabled={isScanning}
                    className="text-[11px] text-brand-400 hover:text-brand-300 underline shrink-0"
                    title="在安装目录中重新扫描 .exe 主程序"
                  >
                    {isScanning ? '扫描中...' : '[重新扫描]'}
                  </button>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span>收录时间:</span>
              <span className="text-slate-300">{new Date(app.installedAt).toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {app.installPath && (
              <button
                onClick={() => onOpenDir(app)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
              >
                <FolderOpen className="w-4 h-4" />
                <span>打开文件夹</span>
              </button>
            )}
            <button
              onClick={() => {
                onClose();
                onReinstall(app);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-amber-200 text-xs transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>重新安装此工具</span>
            </button>
          </div>

          {!isBookmarkedOnly ? (
            <button
              onClick={() => onLaunch(app)}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium text-xs shadow-md shadow-brand-600/20 active:scale-95"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>立即启动此工具</span>
            </button>
          ) : (
            <a
              href={app.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-brand-300 font-medium text-xs border border-slate-700 active:scale-95 transition-all"
            >
              <ExternalLink className="w-4 h-4" />
              <span>访问 GitHub 仓库主页</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
