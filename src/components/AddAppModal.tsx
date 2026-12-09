import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Download,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Folder,
  Star,
  FileArchive,
  Clipboard,
  Bookmark,
  Info,
  RotateCcw,
} from 'lucide-react';
import { GitHubApiService } from '../services/githubApi';
import { AISummarizerService } from '../services/aiSummarizer';
import { TauriBridge, ProgressInfo } from '../services/tauriBridge';
import { AppItem, AppSettings, GitHubAsset, RepoInspectionResult, AISummary, ResourceCategory } from '../types';
import { RESOURCE_CATEGORIES, inferCategoryFromRepo, isValidCategory } from '../constants/categories';
import { CategoryIcon } from './CategoryBadge';
import { InstallProgressCard } from './InstallProgressCard';

interface AddAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onAppInstalled: (newApp: AppItem) => void;
  initialUrl?: string;
  isReinstall?: boolean;
}

export const AddAppModal: React.FC<AddAppModalProps> = ({
  isOpen,
  onClose,
  settings,
  onAppInstalled,
  initialUrl,
  isReinstall,
}) => {
  const [urlInput, setUrlInput] = useState(initialUrl || '');
  const [loadingPhase, setLoadingPhase] = useState<'idle' | 'inspecting' | 'analyzing' | 'installing'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Parsing progress
  const [parseProgress, setParseProgress] = useState<{ percent: number; text: string }>({
    percent: 0,
    text: '',
  });

  // Installation & Download progress
  const [installProgress, setInstallProgress] = useState<ProgressInfo | null>(null);

  // Inspected results
  const [inspected, setInspected] = useState<RepoInspectionResult | null>(null);
  const [aiSummary, setAiSummary] = useState<AISummary | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<GitHubAsset | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ResourceCategory>('program');
  const [customInstallDir, setCustomInstallDir] = useState('');

  // Reset internal states every time the modal is opened
  useEffect(() => {
    if (isOpen) {
      setLoadingPhase('idle');
      setErrorMsg(null);
      setUrlInput(initialUrl || '');
      setInspected(null);
      setAiSummary(null);
      setSelectedAsset(null);
      setSelectedCategory('program');
      setCustomInstallDir('');
      setInstallProgress(null);
      setParseProgress({ percent: 0, text: '' });

      // If in reinstall mode and initialUrl is present, auto-inspect immediately
      if (isReinstall && initialUrl) {
        setTimeout(() => {
          doInspect(initialUrl);
        }, 100);
      }
    }
  }, [isOpen, initialUrl, isReinstall]);

  const handleClose = () => {
    setLoadingPhase('idle');
    setErrorMsg(null);
    setUrlInput('');
    setInspected(null);
    setAiSummary(null);
    setSelectedAsset(null);
    setSelectedCategory('program');
    setCustomInstallDir('');
    setInstallProgress(null);
    setParseProgress({ percent: 0, text: '' });
    onClose();
  };

  if (!isOpen) return null;

  // Handle URL paste from clipboard
  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrlInput(text.trim());
      }
    } catch (e) {
      console.warn('Clipboard read error:', e);
    }
  };

  // Inspect Repo & Trigger AI summary with staged progress
  const doInspect = async (targetUrl: string) => {
    if (!targetUrl.trim()) return;

    setErrorMsg(null);
    setInspected(null);
    setAiSummary(null);
    setSelectedAsset(null);
    setInstallProgress(null);

    const parsed = GitHubApiService.parseRepoUrl(targetUrl);
    if (!parsed) {
      setErrorMsg('无法解析输入的 GitHub 地址，请输入形如 "https://github.com/owner/repo" 或 "owner/repo"');
      return;
    }

    try {
      setLoadingPhase('inspecting');
      setParseProgress({ percent: 20, text: '正在连接 GitHub API 解析仓库基础信息...' });

      // 1. Inspect Repo & Releases
      const result = await GitHubApiService.inspectRepo(
        parsed.owner,
        parsed.repo,
        settings.githubToken
      );

      setParseProgress({ percent: 50, text: '已获取 Release 清单，正在筛选 Windows 资产包...' });
      setInspected(result);
      setSelectedAsset(result.recommendedAsset || (result.allAssets.length > 0 ? result.allAssets[0] : null));
      setCustomInstallDir(`${settings.defaultInstallDir}\\${result.owner}_${result.repo}`);

      // 2. Trigger AI feature summary
      setLoadingPhase('analyzing');
      setParseProgress({ percent: 75, text: '正在读取项目 README 并请求 AI 提炼功能画像...' });

      const hasAssets = result.allAssets.length > 0;
      const summary = await AISummarizerService.summarize(
        result.name,
        result.description,
        result.topics,
        result.readmeSnippet,
        settings,
        hasAssets
      );
      setAiSummary(summary);
      setSelectedCategory(
        isValidCategory(summary.category)
          ? summary.category
          : inferCategoryFromRepo(result.name, result.description, result.topics, hasAssets, result.readmeSnippet)
      );
      setParseProgress({ percent: 100, text: '仓库解析与功能画像生成完成！' });
      setLoadingPhase('idle');
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || '获取仓库信息失败，请稍后重试');
      setLoadingPhase('idle');
    }
  };

  // Save tool profile only (bookmarked / no installer)
  const handleSaveOnly = () => {
    if (!inspected) return;

    const appId = `${inspected.owner}_${inspected.repo}`;
    const newApp: AppItem = {
      id: appId,
      owner: inspected.owner,
      repo: inspected.repo,
      name: inspected.name,
      repoUrl: `https://github.com/${inspected.owner}/${inspected.repo}`,
      description: inspected.description,
      category: selectedCategory,
      installedVersion: inspected.latestRelease?.tag_name || '仅收录/仓库',
      latestVersion: inspected.latestRelease?.tag_name,
      hasUpdate: false,
      installedAt: Date.now(),
      installPath: '',
      executablePath: '',
      assetName: '未下载安装包 (已收录画像)',
      aiSummary:
        aiSummary ||
        AISummarizerService.generateFallback(
          inspected.name,
          inspected.description,
          inspected.topics,
          false,
          inspected.readmeSnippet
        ),
      status: 'bookmarked',
      isBookmarkedOnly: true,
    };

    onAppInstalled(newApp);
    handleClose();
  };

  // Confirm download and installation with progress
  const handleInstall = async () => {
    if (!inspected || !selectedAsset) return;

    setLoadingPhase('installing');
    setErrorMsg(null);
    setInstallProgress({
      stage: 'connecting',
      percent: 2,
      text: '正在准备下载通道...',
    });

    const appId = `${inspected.owner}_${inspected.repo}`;
    const targetDir = customInstallDir || `${settings.defaultInstallDir}\\${appId}`;

    try {
      // Execute installation via Tauri Bridge with real-time progress callback
      const installRes = await TauriBridge.installAppWithProgress(
        appId,
        selectedAsset.browser_download_url,
        selectedAsset.name,
        targetDir,
        (progress) => {
          setInstallProgress(progress);
        }
      );

      if (!installRes.success) {
        throw new Error(installRes.error || '安装执行失败');
      }

      const newApp: AppItem = {
        id: appId,
        owner: inspected.owner,
        repo: inspected.repo,
        name: inspected.name,
        repoUrl: `https://github.com/${inspected.owner}/${inspected.repo}`,
        description: inspected.description,
        category: selectedCategory,
        installedVersion: inspected.latestRelease?.tag_name || 'latest',
        latestVersion: inspected.latestRelease?.tag_name,
        hasUpdate: false,
        installedAt: Date.now(),
        installPath: installRes.installPath,
        executablePath: installRes.executablePath,
        assetName: selectedAsset.name,
        aiSummary:
          aiSummary ||
          AISummarizerService.generateFallback(
            inspected.name,
            inspected.description,
            inspected.topics,
            true,
            inspected.readmeSnippet
          ),
        status: 'installed',
        isBookmarkedOnly: false,
      };

      onAppInstalled(newApp);
      // Wait a brief moment to show 100% completion
      setTimeout(() => {
        handleClose();
      }, 700);
    } catch (err: any) {
      console.error('Install failed:', err);
      setErrorMsg(`下载安装失败: ${err.message || '未知错误'}`);
      setLoadingPhase('idle');
    }
  };

  // Current active step for the top pipeline (1: Parse, 2: Download, 3: Install)
  const currentStep =
    loadingPhase === 'installing' && installProgress?.stage === 'installing'
      ? 3
      : loadingPhase === 'installing'
      ? 2
      : inspected
      ? 2
      : 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-brand-500/10 text-brand-400">
              {isReinstall ? <RotateCcw className="w-5 h-5 text-amber-400" /> : <Download className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-semibold text-white text-base">
                {isReinstall ? `重新安装工具 - ${inspected?.name || 'GitHub 项目'}` : '导入与收录 GitHub 工具'}
              </h2>
              <p className="text-xs text-slate-400">
                {isReinstall ? '拉取最新 Release 安装包重新部署并校准主程序' : '自动解析 Release 资产、提取 AI 画像并安装至指定目录'}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Step Milestone Header */}
        <div className="flex items-center justify-between px-6 py-2.5 bg-slate-950/40 border-b border-slate-800/80 text-xs">
          <div className={`flex items-center gap-1.5 font-medium ${currentStep >= 1 ? 'text-brand-400' : 'text-slate-500'}`}>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                currentStep > 1
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : currentStep === 1
                  ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {currentStep > 1 ? '✓' : '1'}
            </span>
            <span>1. 仓库与AI解析</span>
          </div>

          <div className={`w-10 h-0.5 ${currentStep >= 2 ? 'bg-brand-500/50' : 'bg-slate-800'}`} />

          <div className={`flex items-center gap-1.5 font-medium ${currentStep >= 2 ? 'text-brand-400' : 'text-slate-500'}`}>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                currentStep > 2
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : currentStep === 2
                  ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {currentStep > 2 ? '✓' : '2'}
            </span>
            <span>2. 资产包下载</span>
          </div>

          <div className={`w-10 h-0.5 ${currentStep >= 3 ? 'bg-brand-500/50' : 'bg-slate-800'}`} />

          <div className={`flex items-center gap-1.5 font-medium ${currentStep >= 3 ? 'text-emerald-400' : 'text-slate-500'}`}>
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                currentStep === 3
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              3
            </span>
            <span>3. 解压与部署</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Step 1: Input URL */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              GitHub 仓库 URL 或 "owner/repo"
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && doInspect(urlInput)}
                  placeholder="例如: https://github.com/rustdesk/rustdesk 或 massgravel/Microsoft-Activation-Scripts"
                  className="w-full pl-3.5 pr-10 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-brand-500"
                />
                <button
                  onClick={handlePasteClipboard}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1 rounded"
                  title="从剪贴板粘贴"
                >
                  <Clipboard className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={() => doInspect(urlInput)}
                disabled={loadingPhase !== 'idle' || !urlInput.trim()}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-medium text-sm transition-all flex items-center gap-2 shrink-0 shadow-md shadow-brand-600/20"
              >
                {loadingPhase === 'inspecting' || loadingPhase === 'analyzing' ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>解析中...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>解析仓库</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Parsing Progress Bar (Shown while inspecting/analyzing) */}
          {(loadingPhase === 'inspecting' || loadingPhase === 'analyzing') && (
            <div className="p-4 rounded-xl bg-slate-950 border border-brand-500/30 space-y-2.5 animate-fade-in shadow-inner">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-brand-300 font-medium">
                  <Sparkles className="w-4 h-4 text-brand-400 animate-spin" />
                  <span>{parseProgress.text}</span>
                </div>
                <span className="font-mono text-brand-400 font-bold">{parseProgress.percent}%</span>
              </div>
              <div className="w-full bg-slate-800/80 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-brand-600 via-indigo-500 to-indigo-400 h-full rounded-full transition-all duration-300 shadow-sm shadow-brand-500/50"
                  style={{ width: `${parseProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Installing & Downloading Progress Bar (Shown while installing) */}
          {loadingPhase === 'installing' && installProgress && (
            <InstallProgressCard progress={installProgress} />
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-start gap-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Inspected Content */}
          {inspected && (
            <div className="space-y-4 pt-2 border-t border-slate-800/80 animate-fade-in">
              {/* Repo Basic Info Header */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white text-base">{inspected.name}</span>
                    <span className="text-xs text-slate-400">({inspected.owner}/{inspected.repo})</span>
                    {inspected.latestRelease && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-400 font-mono">
                        {inspected.latestRelease.tag_name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">
                    {inspected.description || '项目暂无官方描述'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-amber-400 bg-amber-500/10 px-2 py-1 rounded-lg border border-amber-500/20 shrink-0">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span>{inspected.stars.toLocaleString()}</span>
                </div>
              </div>

              {/* AI Feature Profiling Section */}
              <div className="p-4 rounded-xl bg-gradient-to-b from-brand-950/40 to-slate-950 border border-brand-500/30">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-brand-300">
                    <Sparkles className="w-4 h-4 text-brand-400" />
                    <span>AI 功能知识画像</span>
                  </div>
                  {aiSummary && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      引擎: {aiSummary.generatedBy.toUpperCase()}
                    </span>
                  )}
                </div>

                {aiSummary ? (
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <span className="text-slate-400">核心定位: </span>
                      <strong className="text-slate-100">{aiSummary.oneSentence}</strong>
                    </div>

                    {aiSummary.coreFeatures && aiSummary.coreFeatures.length > 0 && (
                      <div>
                        <span className="text-slate-400 block mb-1">主要功能:</span>
                        <ul className="space-y-1 pl-4 list-disc text-slate-300">
                          {aiSummary.coreFeatures.map((feat, idx) => (
                            <li key={idx}>{feat}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {aiSummary.useCases && (
                      <div className="text-slate-400">
                        <span>适用场景: </span>
                        <span className="text-slate-200">{aiSummary.useCases}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {aiSummary.tags.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded-md bg-brand-500/10 text-brand-300 border border-brand-500/20 text-[11px]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Resource Category Selector */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    资源分类 (已智能识别，可手动微调)
                  </label>
                  <span className="text-[11px] text-slate-500">用于首页分类筛选</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {RESOURCE_CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                          active
                            ? cat.activeTabClass + ' border-transparent'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                        title={cat.description}
                      >
                        <CategoryIcon category={cat.id} className="w-3.5 h-3.5" />
                        <span>{cat.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Release Asset Selector or No Asset Notice */}
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  安装资产选择 / 存储方式
                </label>
                {inspected.allAssets.length > 0 ? (
                  <div className="space-y-2">
                    <select
                      value={selectedAsset ? selectedAsset.id : 'none'}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'none') {
                          setSelectedAsset(null);
                        } else {
                          const id = Number(val);
                          const found = inspected.allAssets.find((a) => a.id === id);
                          if (found) setSelectedAsset(found);
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-brand-500"
                    >
                      {inspected.allAssets.map((asset) => (
                        <option key={asset.id} value={asset.id}>
                          {asset.name} ({(asset.size / (1024 * 1024)).toFixed(1)} MB){' '}
                          {asset.isRecommended ? '★ [智能推荐 Windows 包]' : ''}
                        </option>
                      ))}
                      <option value="none">-- 暂不下载安装包，仅保存功能画像 --</option>
                    </select>
                    {selectedAsset ? (
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <FileArchive className="w-3.5 h-3.5 text-brand-400" />
                        <span>选中: <strong className="text-slate-300">{selectedAsset.name}</strong></span>
                        <span>•</span>
                        <span>{(selectedAsset.size / (1024 * 1024)).toFixed(2)} MB</span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">
                        已选择仅收录工具知识画像，不下载本地安装包。
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-300 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-slate-200">该项目未检索到可下载的预编译安装包</p>
                      <p className="mt-0.5 text-slate-400">
                        可能为收藏文章、电子书籍、Awesome 聚合列表、纯源码或脚本。您依然可以选择对应分类并保存其知识画像，以便日后按分类筛选查阅！
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Target Directory */}
              {selectedAsset && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    目标安装目录 (每个软件独立子目录)
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 relative">
                      <Folder className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                      <input
                        type="text"
                        value={customInstallDir}
                        onChange={(e) => setCustomInstallDir(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 font-mono"
                      />
                    </div>
                    <button
                      onClick={async () => {
                        const dir = await TauriBridge.selectDirectory(customInstallDir);
                        if (dir) setCustomInstallDir(dir);
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                    >
                      浏览...
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-end gap-3">
          <button
            onClick={handleClose}
            className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            取消
          </button>

          {/* If repo inspected and asset is selected: show Install and Save-Only */}
          {inspected && selectedAsset && (
            <>
              {!isReinstall && (
                <button
                  onClick={handleSaveOnly}
                  disabled={loadingPhase !== 'idle'}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-xs transition-colors flex items-center gap-1.5"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>仅收录画像不安装</span>
                </button>
              )}

              <button
                onClick={handleInstall}
                disabled={loadingPhase !== 'idle'}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-medium text-xs transition-all shadow-md shadow-brand-600/20 flex items-center gap-2"
              >
                {loadingPhase === 'installing' ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>正在下载与安装...</span>
                  </>
                ) : isReinstall ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    <span>确认重新安装</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>一键下载并安装</span>
                  </>
                )}
              </button>
            </>
          )}

          {/* If repo inspected but NO asset is selected/available: show Save-Only as primary action */}
          {inspected && !selectedAsset && (
            <button
              onClick={handleSaveOnly}
              disabled={loadingPhase !== 'idle'}
              className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium text-xs transition-all shadow-md shadow-brand-600/20 flex items-center gap-2"
            >
              <Bookmark className="w-4 h-4" />
              <span>保存工具画像 (加入知识库)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
