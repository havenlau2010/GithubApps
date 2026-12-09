import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  RefreshCw,
  Plus,
  PackageOpen,
  HardDriveDownload,
  LayoutGrid,
  List,
  FolderKanban,
} from 'lucide-react';
import { AppItem, AppSettings, ResourceCategory } from './types';
import { StorageService } from './services/storage';
import { TauriBridge } from './services/tauriBridge';
import { GitHubApiService } from './services/githubApi';
import { RESOURCE_CATEGORIES, resolveAppCategory } from './constants/categories';
import { CategoryIcon } from './components/CategoryBadge';
import { Navbar } from './components/Navbar';
import { AppCard } from './components/AppCard';
import { AppListItem } from './components/AppListItem';
import { AddAppModal } from './components/AddAppModal';
import { AppDetailModal } from './components/AppDetailModal';
import { SettingsModal } from './components/SettingsModal';
import { BackupModal } from './components/BackupModal';
import { BatchInstallModal } from './components/BatchInstallModal';

export const App: React.FC = () => {
  const [apps, setApps] = useState<AppItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(StorageService.getSettings());
  const [viewMode, setViewMode] = useState<'card' | 'list'>(StorageService.getViewMode());

  const handleToggleViewMode = (mode: 'card' | 'list') => {
    setViewMode(mode);
    StorageService.saveViewMode(mode);
  };

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ResourceCategory | 'all'>('all');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [prefilledUrl, setPrefilledUrl] = useState('');
  const [isReinstallMode, setIsReinstallMode] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isBatchInstallModalOpen, setIsBatchInstallModalOpen] = useState(false);
  const [activeDetailApp, setActiveDetailApp] = useState<AppItem | null>(null);

  // Batch checking updates
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);

  // Load apps on mount
  useEffect(() => {
    setApps(StorageService.getApps());
  }, []);

  // Compute all available unique tags
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    apps.forEach((app) => {
      (app.aiSummary?.tags || []).forEach((t) => set.add(t));
      (app.customTags || []).forEach((t) => set.add(t));
    });
    return Array.from(set).slice(0, 15);
  }, [apps]);

  // Count items per category
  const categoryCounts = useMemo(() => {
    const counts: Record<ResourceCategory, number> = {
      program: 0,
      article: 0,
      book: 0,
      collection: 0,
      other: 0,
    };
    apps.forEach((app) => {
      const cat = resolveAppCategory(app);
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [apps]);

  // Filtered apps based on category, search & active tag
  const filteredApps = useMemo(() => {
    return apps.filter((app) => {
      // 0. Category filter
      if (selectedCategory !== 'all') {
        if (resolveAppCategory(app) !== selectedCategory) return false;
      }

      // 1. Tag filter
      if (selectedTag) {
        const hasAiTag = (app.aiSummary?.tags || []).includes(selectedTag);
        const hasCustomTag = (app.customTags || []).includes(selectedTag);
        if (!hasAiTag && !hasCustomTag) return false;
      }

      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const inName = app.name.toLowerCase().includes(q);
        const inRepo = `${app.owner}/${app.repo}`.toLowerCase().includes(q);
        const inSummary = (app.aiSummary?.oneSentence || '').toLowerCase().includes(q);
        const inFeatures = (app.aiSummary?.coreFeatures || []).some((f) =>
          f.toLowerCase().includes(q)
        );
        const inTags = [...(app.aiSummary?.tags || []), ...(app.customTags || [])].some((t) =>
          t.toLowerCase().includes(q)
        );
        const inNotes = (app.userNotes || '').toLowerCase().includes(q);

        return inName || inRepo || inSummary || inFeatures || inTags || inNotes;
      }

      return true;
    });
  }, [apps, selectedCategory, selectedTag, searchQuery]);

  // Pending apps to download (imported from Machine A manifest)
  const pendingApps = useMemo(() => {
    return apps.filter((a) => a.status === 'pending_install');
  }, [apps]);

  // Actions
  const handleLaunch = async (app: AppItem) => {
    if (!app.executablePath && !app.installPath) {
      if (app.repoUrl) {
        window.open(app.repoUrl, '_blank');
      }
      return;
    }

    const res = await TauriBridge.launchApp(app.executablePath, app.installPath, app.id);
    if (!res.success) {
      if (res.notInstalled) {
        const shouldRedownload = window.confirm(
          `未在本地找到可执行文件：\n${app.executablePath || '未配置'}\n\n可能原因：该应用在之前的演示模式下未实际下载，或安装包解压目录变动。\n\n是否立即重新自动下载并安装？`
        );
        if (shouldRedownload) {
          setPrefilledUrl(app.repoUrl);
          setIsAddModalOpen(true);
        }
      } else {
        alert(`启动失败: ${res.error || '未找到可执行文件，请检查文件是否存在'}`);
      }
      return;
    }

    // Update last launched and auto-repaired path if any
    let updated = { ...app, lastLaunchedAt: Date.now() };
    if (res.repairedExecutablePath && res.repairedExecutablePath !== app.executablePath) {
      updated.executablePath = res.repairedExecutablePath;
    }
    StorageService.addOrUpdateApp(updated);
    setApps(StorageService.getApps());
  };

  const handleOpenDir = async (app: AppItem) => {
    if (!app.installPath) {
      alert('该工具为仅收录画像模式，未在本地建立安装目录。');
      return;
    }
    const res = await TauriBridge.openDirectory(app.installPath);
    if (!res.success) {
      alert(`无法打开目录: ${res.error || '目录可能已被移动或删除'}`);
    }
  };

  const handleReinstall = (app: AppItem) => {
    setPrefilledUrl(app.repoUrl);
    setIsReinstallMode(true);
    setIsAddModalOpen(true);
  };

  const handleUninstall = async (app: AppItem) => {
    const isBookmarked = app.isBookmarkedOnly || !app.installPath;
    const confirmMsg = isBookmarked
      ? `确定要从知识库中移除 "${app.name}" 的画像记录吗？`
      : `确定要完全卸载 "${app.name}" 吗？\n这将安全删除目录：\n${app.installPath}`;

    const ok = window.confirm(confirmMsg);
    if (!ok) return;

    if (app.installPath) {
      await TauriBridge.uninstallApp(app.installPath, app.executablePath);
    }
    StorageService.removeApp(app.id);
    setApps(StorageService.getApps());
  };

  const handleCheckUpdate = async (app: AppItem) => {
    try {
      const inspected = await GitHubApiService.inspectRepo(
        app.owner,
        app.repo,
        settings.githubToken
      );
      if (inspected.latestRelease) {
        const latestTag = inspected.latestRelease.tag_name;
        const hasUpdate = latestTag !== app.installedVersion;
        const updated = {
          ...app,
          latestVersion: latestTag,
          hasUpdate,
        };
        StorageService.addOrUpdateApp(updated);
        setApps(StorageService.getApps());

        if (hasUpdate) {
          alert(`发现新版本 ${latestTag}！（当前安装版本: ${app.installedVersion}）`);
        } else {
          alert(`"${app.name}" 已经是最新版本 (${app.installedVersion})。`);
        }
      }
    } catch (e: any) {
      alert(`检查更新失败: ${e.message}`);
    }
  };

  // Batch check updates for all apps
  const handleCheckAllUpdates = async () => {
    if (apps.length === 0) return;
    setIsCheckingUpdates(true);

    try {
      for (const app of apps) {
        try {
          const inspected = await GitHubApiService.inspectRepo(
            app.owner,
            app.repo,
            settings.githubToken
          );
          if (inspected.latestRelease) {
            const latestTag = inspected.latestRelease.tag_name;
            const hasUpdate = latestTag !== app.installedVersion;
            StorageService.addOrUpdateApp({
              ...app,
              latestVersion: latestTag,
              hasUpdate,
            });
          }
        } catch (e) {
          console.warn(`Check update failed for ${app.name}:`, e);
        }
      }
      setApps(StorageService.getApps());
    } finally {
      setIsCheckingUpdates(false);
    }
  };

  const handleAppInstalled = (newApp: AppItem) => {
    StorageService.addOrUpdateApp(newApp);
    setApps(StorageService.getApps());
  };

  const handleUpdateNotes = (
    appId: string,
    notes: string,
    customTags: string[],
    category?: ResourceCategory
  ) => {
    const app = apps.find((a) => a.id === appId);
    if (app) {
      const updated: AppItem = {
        ...app,
        userNotes: notes,
        customTags,
        category: category || app.category,
      };
      StorageService.addOrUpdateApp(updated);
      setApps(StorageService.getApps());
      setActiveDetailApp(updated);
    }
  };

  const handleSaveSettings = (newSettings: AppSettings) => {
    StorageService.saveSettings(newSettings);
    setSettings(newSettings);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col">
      {/* Top Navigation */}
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedTag={selectedTag}
        onSelectTag={setSelectedTag}
        availableTags={availableTags}
        totalApps={apps.length}
        onOpenAddModal={() => {
          setPrefilledUrl('');
          setIsReinstallMode(false);
          setIsAddModalOpen(true);
        }}
        onOpenSettingsModal={() => setIsSettingsModalOpen(true)}
        onOpenBackupModal={() => setIsBackupModalOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Pending Apps Banner (Multi-device imported apps ready to download) */}
        {pendingApps.length > 0 && (
          <div className="mb-6 p-4 rounded-xl bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-950 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 shrink-0">
                <HardDriveDownload className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">
                    已从清单导入 {pendingApps.length} 款待安装工具
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono">
                    机器 B 待就绪
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  已收录其 AI 功能知识画像与配置。点击右侧按钮即可一键批量从 GitHub 下载并安装至本机。
                </p>
              </div>
            </div>

            <button
              onClick={() => setIsBatchInstallModalOpen(true)}
              className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 active:scale-95 transition-all shrink-0"
            >
              <HardDriveDownload className="w-4 h-4" />
              <span>一键批量下载安装 ({pendingApps.length})</span>
            </button>
          </div>
        )}
        {/* Category Filter Tabs */}
        {apps.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2 pb-4 border-b border-slate-800/80">
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mr-1 shrink-0">
              <FolderKanban className="w-3.5 h-3.5 text-brand-400" />
              <span>资源分类:</span>
            </div>

            <button
              onClick={() => setSelectedCategory('all')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all border ${
                selectedCategory === 'all'
                  ? 'bg-brand-600 text-white border-brand-500 shadow-sm shadow-brand-600/25'
                  : 'bg-slate-900/90 text-slate-400 border-slate-800 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <span>全部</span>
              <span className="font-mono text-[11px] opacity-80">({apps.length})</span>
            </button>

            {RESOURCE_CATEGORIES.map((cat) => {
              const count = categoryCounts[cat.id] || 0;
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(active ? 'all' : cat.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all border ${
                    active
                      ? cat.activeTabClass + ' border-transparent'
                      : count > 0
                      ? 'bg-slate-900/90 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                      : 'bg-slate-900/40 text-slate-500 border-slate-800/60 hover:text-slate-300 hover:border-slate-700/80'
                  }`}
                  title={cat.description}
                >
                  <CategoryIcon category={cat.id} className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                  <span className="font-mono text-[11px] opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Sub-header info bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-brand-400" />
            <h1 className="text-sm font-semibold text-slate-200">GitHub 资产与知识库清单</h1>
            <span className="text-xs text-slate-500 font-mono">({filteredApps.length} / {apps.length})</span>
          </div>

          <div className="flex items-center gap-2.5">
            {/* View Mode Switcher (Card / List) */}
            <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400">
              <button
                onClick={() => handleToggleViewMode('card')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  viewMode === 'card'
                    ? 'bg-slate-800 text-brand-400 shadow-sm'
                    : 'hover:text-slate-200'
                }`}
                title="卡片网格模式"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">卡片</span>
              </button>
              <button
                onClick={() => handleToggleViewMode('list')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  viewMode === 'list'
                    ? 'bg-slate-800 text-brand-400 shadow-sm'
                    : 'hover:text-slate-200'
                }`}
                title="紧凑列表模式"
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">列表</span>
              </button>
            </div>

            {apps.length > 0 && (
              <button
                onClick={handleCheckAllUpdates}
                disabled={isCheckingUpdates}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 text-xs text-slate-300 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isCheckingUpdates ? 'animate-spin text-brand-400' : ''}`} />
                <span>{isCheckingUpdates ? '正在全量检测更新...' : '检测全部更新'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Empty State */}
        {apps.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center max-w-md mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-500 mb-4 shadow-inner">
              <PackageOpen className="w-8 h-8 text-brand-400" />
            </div>
            <h2 className="text-lg font-bold text-slate-100 mb-2">暂无已管理的开源工具</h2>
            <p className="text-xs text-slate-400 mb-6 leading-relaxed">
              输入任意 GitHub 仓库链接，系统将自动匹配 Windows 安装包，并调用 AI 生成该工具的核心功能知识画像。
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium text-sm transition-all shadow-lg shadow-brand-600/30"
            >
              <Plus className="w-4 h-4" />
              <span>立即导入第一个工具</span>
            </button>

            {/* Recommended starter tools */}
            <div className="mt-10 p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 text-left w-full">
              <span className="text-xs font-semibold text-slate-300 block mb-2.5">
                🔥 试试粘贴以下热门开源工具地址：
              </span>
              <div className="space-y-1.5 text-xs text-slate-400 font-mono">
                <div
                  onClick={() => {
                    setPrefilledUrl('https://github.com/rustdesk/rustdesk');
                    setIsAddModalOpen(true);
                  }}
                  className="p-1.5 rounded hover:bg-slate-800 cursor-pointer flex items-center justify-between text-brand-400"
                >
                  <span>rustdesk/rustdesk</span>
                  <span className="text-[11px] text-slate-500">开源远程桌面</span>
                </div>
                <div
                  onClick={() => {
                    setPrefilledUrl('https://github.com/notepad-plus-plus/notepad-plus-plus');
                    setIsAddModalOpen(true);
                  }}
                  className="p-1.5 rounded hover:bg-slate-800 cursor-pointer flex items-center justify-between text-brand-400"
                >
                  <span>notepad-plus-plus/notepad-plus-plus</span>
                  <span className="text-[11px] text-slate-500">经典文本编辑器</span>
                </div>
                <div
                  onClick={() => {
                    setPrefilledUrl('https://github.com/ShareX/ShareX');
                    setIsAddModalOpen(true);
                  }}
                  className="p-1.5 rounded hover:bg-slate-800 cursor-pointer flex items-center justify-between text-brand-400"
                >
                  <span>ShareX/ShareX</span>
                  <span className="text-[11px] text-slate-500">全能截图录屏</span>
                </div>
              </div>
            </div>
          </div>
        ) : filteredApps.length === 0 ? (
          /* Search / Filter Empty State */
          <div className="py-16 text-center space-y-3">
            <p className="text-xs text-slate-400">
              当前筛选条件下暂无匹配项目{searchQuery ? `（关键词: "${searchQuery}"）` : ''}。
            </p>
            <button
              onClick={() => {
                setSelectedCategory('all');
                setSelectedTag(null);
                setSearchQuery('');
              }}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors"
            >
              清空全部筛选条件
            </button>
          </div>
        ) : viewMode === 'card' ? (
          /* Apps Grid (Card Mode) */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredApps.map((app) => (
              <AppCard
                key={app.id}
                app={app}
                onLaunch={handleLaunch}
                onOpenDir={handleOpenDir}
                onShowDetail={setActiveDetailApp}
                onCheckUpdate={handleCheckUpdate}
                onReinstall={handleReinstall}
                onUninstall={handleUninstall}
                onSelectTag={(tag) => setSelectedTag(tag)}
                onSelectCategory={(cat) => setSelectedCategory(cat)}
              />
            ))}
          </div>
        ) : (
          /* Apps List (List Mode) */
          <div className="space-y-3">
            {filteredApps.map((app) => (
              <AppListItem
                key={app.id}
                app={app}
                onLaunch={handleLaunch}
                onOpenDir={handleOpenDir}
                onShowDetail={setActiveDetailApp}
                onCheckUpdate={handleCheckUpdate}
                onReinstall={handleReinstall}
                onUninstall={handleUninstall}
                onSelectTag={(tag) => setSelectedTag(tag)}
                onSelectCategory={(cat) => setSelectedCategory(cat)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Modals */}
      <AddAppModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setPrefilledUrl('');
          setIsReinstallMode(false);
        }}
        settings={settings}
        onAppInstalled={handleAppInstalled}
        initialUrl={prefilledUrl}
        isReinstall={isReinstallMode}
      />

      <AppDetailModal
        app={activeDetailApp}
        isOpen={!!activeDetailApp}
        onClose={() => setActiveDetailApp(null)}
        onLaunch={handleLaunch}
        onOpenDir={handleOpenDir}
        onReinstall={handleReinstall}
        onUpdateAppNotes={handleUpdateNotes}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
      />

      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
        apps={apps}
        settings={settings}
        onImportComplete={(imported, newCount) => {
          setApps(StorageService.getApps());
        }}
        onStartBatchInstall={() => {
          setIsBatchInstallModalOpen(true);
        }}
      />

      <BatchInstallModal
        isOpen={isBatchInstallModalOpen}
        onClose={() => setIsBatchInstallModalOpen(false)}
        pendingApps={pendingApps}
        settings={settings}
        onAllCompleted={() => {
          setApps(StorageService.getApps());
        }}
      />
    </div>
  );
};
