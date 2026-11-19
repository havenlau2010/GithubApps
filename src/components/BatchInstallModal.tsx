import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Play,
  Pause,
  CheckCircle2,
  AlertCircle,
  HardDriveDownload,
  Loader2,
  Clock,
} from 'lucide-react';
import { AppItem, AppSettings } from '../types';
import { GitHubApiService } from '../services/githubApi';
import { TauriBridge, ProgressInfo } from '../services/tauriBridge';
import { StorageService } from '../services/storage';

interface BatchInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingApps: AppItem[];
  settings: AppSettings;
  onAllCompleted: () => void;
}

interface QueueItem {
  app: AppItem;
  status: 'waiting' | 'running' | 'success' | 'failed';
  error?: string;
  progress?: ProgressInfo;
}

export const BatchInstallModal: React.FC<BatchInstallModalProps> = ({
  isOpen,
  onClose,
  pendingApps,
  settings,
  onAllCompleted,
}) => {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const stopRequested = useRef(false);

  // Initialize queue whenever opened with pending apps
  useEffect(() => {
    if (isOpen) {
      setQueue(
        pendingApps.map((app) => ({
          app,
          status: 'waiting',
        }))
      );
      setIsRunning(false);
      setCurrentIndex(-1);
      stopRequested.current = false;
    }
  }, [isOpen, pendingApps]);

  if (!isOpen) return null;

  const startBatchInstall = async () => {
    if (queue.length === 0) return;
    setIsRunning(true);
    stopRequested.current = false;

    for (let i = 0; i < queue.length; i++) {
      if (stopRequested.current) break;
      if (queue[i].status === 'success') continue;

      setCurrentIndex(i);
      setQueue((prev) => {
        const next = [...prev];
        next[i].status = 'running';
        next[i].progress = { stage: 'downloading', percent: 10, text: '正在检索最新 Windows 安装包...' };
        return next;
      });

      const currentItem = queue[i];
      const targetApp = currentItem.app;

      try {
        // 1. Inspect repo to find the best Windows asset
        const inspected = await GitHubApiService.inspectRepo(
          targetApp.owner,
          targetApp.repo,
          settings.githubToken
        );

        const asset = inspected.recommendedAsset || (inspected.allAssets.length > 0 ? inspected.allAssets[0] : null);
        if (!asset) {
          throw new Error('未检索到可用安装包（已作为纯画像收录）');
        }

        const targetDir = targetApp.installPath || `${settings.defaultInstallDir}\\${targetApp.id}`;

        // 2. Download and install with streaming progress
        const installRes = await TauriBridge.installAppWithProgress(
          targetApp.id,
          asset.browser_download_url,
          asset.name,
          targetDir,
          (prog) => {
            setQueue((prev) => {
              const next = [...prev];
              next[i].progress = prog;
              return next;
            });
          }
        );

        if (!installRes.success) {
          throw new Error(installRes.error || '安装执行失败');
        }

        // 3. Mark success and update local app
        const updatedApp: AppItem = {
          ...targetApp,
          status: 'installed',
          installPath: installRes.installPath,
          executablePath: installRes.executablePath,
          installedVersion: inspected.latestRelease?.tag_name || targetApp.installedVersion,
          assetName: asset.name,
        };

        StorageService.addOrUpdateApp(updatedApp);

        setQueue((prev) => {
          const next = [...prev];
          next[i].status = 'success';
          next[i].progress = { stage: 'completed', percent: 100, text: '安装完成' };
          return next;
        });
      } catch (err: any) {
        console.error(`Batch install failed for ${targetApp.name}:`, err);
        setQueue((prev) => {
          const next = [...prev];
          next[i].status = 'failed';
          next[i].error = err.message || '安装失败';
          return next;
        });
      }
    }

    setIsRunning(false);
    onAllCompleted();
  };

  const handleStop = () => {
    stopRequested.current = true;
    setIsRunning(false);
  };

  const successCount = queue.filter((q) => q.status === 'success').length;
  const overallPercent = queue.length > 0 ? Math.round((successCount / queue.length) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
              <HardDriveDownload className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-white text-base">一键批量下载与安装 (机器 B 部署)</h2>
              <p className="text-xs text-slate-400">
                按顺序自动从 GitHub 获取各工具的安装资产并部署到本机
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isRunning}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 disabled:opacity-30 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Overall Progress Banner */}
        <div className="p-5 bg-slate-950/70 border-b border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium">
              总进度: 已完成 {successCount} / {queue.length} 个
            </span>
            <span className="font-mono text-emerald-400 font-bold">{overallPercent}%</span>
          </div>
          <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-brand-500 to-emerald-400 h-full rounded-full transition-all duration-300 shadow"
              style={{ width: `${overallPercent}%` }}
            />
          </div>
        </div>

        {/* Queue Items List */}
        <div className="p-6 overflow-y-auto space-y-3 flex-1 text-xs">
          {queue.map((item, idx) => (
            <div
              key={item.app.id}
              className={`p-3.5 rounded-xl border transition-all ${
                item.status === 'running'
                  ? 'bg-slate-950 border-brand-500 shadow-md shadow-brand-500/10'
                  : item.status === 'success'
                  ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-300'
                  : item.status === 'failed'
                  ? 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                  : 'bg-slate-950/60 border-slate-800/80 text-slate-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-slate-800 flex items-center justify-center text-[10px] text-slate-300 font-mono">
                    {idx + 1}
                  </span>
                  <span className="font-semibold text-slate-100 text-sm">{item.app.name}</span>
                  <span className="text-[11px] text-slate-400">
                    ({item.app.owner}/{item.app.repo})
                  </span>
                </div>

                {/* Status Badge */}
                <div>
                  {item.status === 'waiting' && (
                    <span className="flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="w-3.5 h-3.5" />
                      <span>排队中</span>
                    </span>
                  )}
                  {item.status === 'running' && (
                    <span className="flex items-center gap-1.5 text-[11px] text-brand-400 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>安装中...</span>
                    </span>
                  )}
                  {item.status === 'success' && (
                    <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>已安装</span>
                    </span>
                  )}
                  {item.status === 'failed' && (
                    <span className="flex items-center gap-1 text-[11px] text-rose-400">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{item.error || '失败'}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Progress Detail if Running */}
              {item.status === 'running' && item.progress && (
                <div className="mt-3 space-y-1.5 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 truncate max-w-sm">{item.progress.text}</span>
                    <span className="font-mono text-brand-400 font-bold">{item.progress.percent}%</span>
                  </div>
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-brand-500 h-full rounded-full transition-all duration-200"
                      style={{ width: `${item.progress.percent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {isRunning ? '任务正在执行中，请勿关闭窗口...' : successCount === queue.length ? '全部工具安装完成！' : '准备就绪'}
          </span>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <button
                onClick={handleStop}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-amber-300 font-medium flex items-center gap-1.5"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>暂停任务</span>
              </button>
            ) : (
              <button
                onClick={startBatchInstall}
                disabled={successCount === queue.length || queue.length === 0}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium text-xs flex items-center gap-2 shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{successCount > 0 ? '继续批量安装剩余项' : '立即开始批量下载与安装'}</span>
              </button>
            )}

            <button
              onClick={onClose}
              disabled={isRunning}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-xs text-slate-300 transition-colors"
            >
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
