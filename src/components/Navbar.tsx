import React from 'react';
import { Search, Plus, Settings, Sparkles, Filter, X, Share2 } from 'lucide-react';

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
  availableTags: string[];
  totalApps: number;
  onOpenAddModal: () => void;
  onOpenSettingsModal: () => void;
  onOpenBackupModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  onSearchChange,
  selectedTag,
  onSelectTag,
  availableTags,
  totalApps,
  onOpenAddModal,
  onOpenSettingsModal,
  onOpenBackupModal,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Logo & Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-400 flex items-center justify-center shadow-lg shadow-brand-500/20">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight text-white">GitApp Hub</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-400 border border-brand-500/20">
                  MVP
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                GitHub 开源工具资产与知识库管理
              </p>
            </div>
          </div>

          {/* Search Bar */}
          <div className="flex-1 max-w-md relative">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索工具名称、功能描述或标签 (如: 图片压缩, 代理)..."
                className="w-full pl-10 pr-10 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={onOpenBackupModal}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-slate-300 hover:text-white bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-colors text-xs font-medium"
              title="多机同步与清单备份迁移 (从机器A导出，在机器B导入并批量安装)"
            >
              <Share2 className="w-4 h-4 text-brand-400" />
              <span className="hidden sm:inline">同步迁移</span>
            </button>

            <button
              onClick={onOpenAddModal}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-medium text-sm transition-all shadow-md shadow-brand-600/25 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>导入工具</span>
            </button>

            <button
              onClick={onOpenSettingsModal}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-850 bg-slate-900 border border-slate-800 transition-colors"
              title="设置 (配置存储路径、API Key 等)"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Quick Tag Pills (if any apps exist) */}
        {availableTags.length > 0 && (
          <div className="flex items-center gap-2 py-2.5 overflow-x-auto scrollbar-none text-xs border-t border-slate-900">
            <div className="flex items-center gap-1 text-slate-400 shrink-0 mr-1">
              <Filter className="w-3.5 h-3.5" />
              <span>标签筛选:</span>
            </div>
            <button
              onClick={() => onSelectTag(null)}
              className={`px-2.5 py-1 rounded-full transition-colors shrink-0 ${
                selectedTag === null
                  ? 'bg-brand-600 text-white font-medium'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              全部 ({totalApps})
            </button>
            {availableTags.map((tag) => (
              <button
                key={tag}
                onClick={() => onSelectTag(selectedTag === tag ? null : tag)}
                className={`px-2.5 py-1 rounded-full transition-colors shrink-0 flex items-center gap-1 ${
                  selectedTag === tag
                    ? 'bg-brand-600 text-white font-medium'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <span>#{tag}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
};
