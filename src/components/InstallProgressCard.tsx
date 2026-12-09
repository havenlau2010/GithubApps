import React from 'react';
import { Gauge, HardDrive, Clock, CheckCircle2, PackageCheck } from 'lucide-react';
import { ProgressInfo } from '../services/tauriBridge';
import { formatBytes, formatEta, formatSpeed } from '../utils/format';

interface InstallProgressCardProps {
  progress: ProgressInfo;
  compact?: boolean;
}

/**
 * Detailed download & installation progress panel with live speed, byte counters,
 * ETA, and extraction file progress so users always see live activity.
 */
export const InstallProgressCard: React.FC<InstallProgressCardProps> = ({
  progress,
  compact = false,
}) => {
  const isCompleted = progress.stage === 'completed';
  const isDownloading = progress.stage === 'downloading';
  const isConnecting = progress.stage === 'connecting';

  const stageLabel = isConnecting
    ? '阶段 1/3: 正在连接远程服务器'
    : isDownloading
    ? '阶段 2/3: 正在下载安装包资产'
    : isCompleted
    ? '已完成安装与程序识别'
    : '阶段 3/3: 正在解压并识别主程序';

  const etaText = formatEta(progress.etaSeconds);
  const hasSpeed = isDownloading && (progress.speedBytesPerSec || 0) > 0;
  const hasBytes = (progress.loadedBytes || 0) > 0 || (progress.totalBytes || 0) > 0;
  const hasFiles = (progress.totalFiles || 0) > 0;

  return (
    <div
      className={`${
        compact ? 'p-3 space-y-2' : 'p-4 space-y-3'
      } rounded-xl bg-slate-950 border border-brand-500/30 animate-fade-in shadow-inner`}
    >
      {/* Top status line */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {isCompleted ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <div className="w-4 h-4 border-2 border-brand-400 border-t-transparent rounded-full animate-spin shrink-0" />
          )}
          <span className="font-medium text-slate-200 truncate">{progress.text}</span>
        </div>
        <span
          className={`font-mono font-bold shrink-0 ${
            isCompleted ? 'text-emerald-400' : 'text-brand-400'
          }`}
        >
          {progress.percent}%
        </span>
      </div>

      {/* Smooth animated progress bar */}
      <div className="w-full bg-slate-800/90 h-2.5 rounded-full overflow-hidden relative">
        <div
          className={`h-full rounded-full transition-all duration-200 relative ${
            isCompleted
              ? 'bg-emerald-500'
              : 'bg-gradient-to-r from-brand-500 via-indigo-500 to-emerald-400 shadow-md shadow-brand-500/40'
          }`}
          style={{ width: `${Math.max(2, Math.min(100, progress.percent))}%` }}
        >
          {!isCompleted && (
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-pulse" />
          )}
        </div>
      </div>

      {/* Detailed telemetry row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <span className="text-slate-400">{stageLabel}</span>

        <div className="flex flex-wrap items-center gap-3 font-mono text-slate-300">
          {hasSpeed && (
            <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
              <Gauge className="w-3 h-3" />
              <span>{formatSpeed(progress.speedBytesPerSec)}</span>
            </span>
          )}

          {hasBytes && (
            <span className="inline-flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-slate-400" />
              <span>
                {formatBytes(progress.loadedBytes)}
                {progress.totalBytes && progress.totalBytes > 0
                  ? ` / ${formatBytes(progress.totalBytes)}`
                  : ''}
              </span>
            </span>
          )}

          {hasFiles && (
            <span className="inline-flex items-center gap-1 text-brand-300">
              <PackageCheck className="w-3 h-3" />
              <span>
                {progress.extractedFiles ?? 0} / {progress.totalFiles} 文件
              </span>
            </span>
          )}

          {etaText && isDownloading && (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Clock className="w-3 h-3" />
              <span>{etaText}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
