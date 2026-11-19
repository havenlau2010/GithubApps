import React, { useState } from 'react';
import {
  X,
  Share2,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileJson,
  Layers,
  ArrowRight,
  HardDriveDownload,
} from 'lucide-react';
import { AppItem, AppSettings, ExportManifest } from '../types';
import { StorageService } from '../services/storage';

interface BackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  apps: AppItem[];
  settings: AppSettings;
  onImportComplete: (importedCount: number, newCount: number) => void;
  onStartBatchInstall?: () => void;
}

export const BackupModal: React.FC<BackupModalProps> = ({
  isOpen,
  onClose,
  apps,
  settings,
  onImportComplete,
  onStartBatchInstall,
}) => {
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export');
  const [importStrategy, setImportStrategy] = useState<'merge' | 'overwrite'>('merge');
  const [parsedManifest, setParsedManifest] = useState<ExportManifest | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessMsg, setImportSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleExport = () => {
    StorageService.downloadManifestFile();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setParsedManifest(null);
    setImportSuccessMsg(null);

    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const data = JSON.parse(text) as ExportManifest;
        if (!data || !Array.isArray(data.apps)) {
          throw new Error('无效的清单文件：缺少 apps 数组');
        }
        setParsedManifest(data);
      } catch (err: any) {
        setImportError(err.message || '解析 JSON 清单文件失败');
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = () => {
    if (!parsedManifest) return;

    try {
      const { importedCount, newAppsCount } = StorageService.importManifest(
        parsedManifest,
        importStrategy,
        settings.defaultInstallDir
      );

      setImportSuccessMsg(`成功导入 ${importedCount} 个工具（其中新增 ${newAppsCount} 个）！`);
      onImportComplete(importedCount, newAppsCount);
    } catch (err: any) {
      setImportError(err.message || '导入数据失败');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-brand-500/10 text-brand-400">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-white text-base">多机同步与清单备份迁移</h2>
              <p className="text-xs text-slate-400">在 A 机器导出工具资产清单，在 B 机器快速导入并批量下载</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex border-b border-slate-800 bg-slate-950/30 px-6">
          <button
            onClick={() => setActiveTab('export')}
            className={`py-3 px-4 text-xs font-medium border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'export'
                ? 'border-brand-500 text-brand-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>导出清单 (机器 A)</span>
          </button>

          <button
            onClick={() => setActiveTab('import')}
            className={`py-3 px-4 text-xs font-medium border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'import'
                ? 'border-brand-500 text-brand-400 font-semibold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>导入清单 (机器 B)</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
          {activeTab === 'export' ? (
            /* Export Tab */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">当前机器已管理工具总数:</span>
                  <span className="font-bold text-white text-base">{apps.length} 款</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>包含已安装应用:</span>
                  <span className="text-slate-200">
                    {apps.filter((a) => a.status === 'installed' || a.executablePath).length} 款
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>包含功能画像收录:</span>
                  <span className="text-slate-200">
                    {apps.filter((a) => a.isBookmarkedOnly || !a.executablePath).length} 款
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-br from-brand-950/40 to-slate-950 border border-brand-500/30 space-y-2">
                <h4 className="font-semibold text-brand-300 flex items-center gap-1.5">
                  <FileJson className="w-4 h-4 text-brand-400" />
                  <span>导出说明</span>
                </h4>
                <p className="text-slate-300 leading-relaxed text-[11px]">
                  导出的轻量级 JSON 清单包含了所有工具的 GitHub 地址、版本号、AI 提炼的功能定位、适用场景、标签以及您的个人使用备忘笔记。
                </p>
                <p className="text-slate-400 text-[11px]">
                  您可以将该文件发送至机器 B，在机器 B 上一键导入并自动批量下载安装。
                </p>
              </div>

              <button
                onClick={handleExport}
                disabled={apps.length === 0}
                className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white font-medium text-xs transition-all shadow-md shadow-brand-600/20 flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>生成并导出清单文件 (JSON)</span>
              </button>
            </div>
          ) : (
            /* Import Tab */
            <div className="space-y-4">
              <div>
                <label className="block font-medium text-slate-300 mb-2">
                  选择机器 A 导出的清单文件 (.json)
                </label>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-brand-600 file:text-white hover:file:bg-brand-500 cursor-pointer p-2 bg-slate-950 border border-slate-800 rounded-xl"
                />
              </div>

              {importError && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 flex items-start gap-2 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{importError}</span>
                </div>
              )}

              {parsedManifest && (
                <div className="space-y-3 animate-fade-in">
                  {/* File preview */}
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">检测到清单工具数:</span>
                      <span className="font-bold text-white text-sm">{parsedManifest.apps.length} 个</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>导出时间:</span>
                      <span>{new Date(parsedManifest.exportedAt).toLocaleString()}</span>
                    </div>

                    {/* Preview first 4 apps */}
                    <div className="pt-2 border-t border-slate-900 flex flex-wrap gap-1.5">
                      {parsedManifest.apps.slice(0, 6).map((item) => (
                        <span
                          key={item.id}
                          className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 text-[10px]"
                        >
                          {item.name}
                        </span>
                      ))}
                      {parsedManifest.apps.length > 6 && (
                        <span className="text-[10px] text-slate-500 py-0.5">
                          ...+{parsedManifest.apps.length - 6}个
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Strategy selection */}
                  <div>
                    <label className="block font-medium text-slate-300 mb-1.5">导入方式</label>
                    <div className="space-y-2">
                      <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="importStrategy"
                          checked={importStrategy === 'merge'}
                          onChange={() => setImportStrategy('merge')}
                          className="mt-0.5 text-brand-600 focus:ring-brand-500"
                        />
                        <div>
                          <span className="font-semibold text-slate-200">合并追加 (推荐)</span>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            保留机器 B 现有的工具，仅导入新工具并合并标签与使用笔记。
                          </p>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="importStrategy"
                          checked={importStrategy === 'overwrite'}
                          onChange={() => setImportStrategy('overwrite')}
                          className="mt-0.5 text-brand-600 focus:ring-brand-500"
                        />
                        <div>
                          <span className="font-semibold text-slate-200">清空并覆盖</span>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            完全以机器 A 的清单替换本机列表（已有工具文件不会物理删除）。
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>

                  {importSuccessMsg ? (
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 space-y-3">
                      <div className="flex items-center gap-2 font-medium">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        <span>{importSuccessMsg}</span>
                      </div>
                      <p className="text-[11px] text-slate-300">
                        所有工具已纳入本机资产知识库，状态标记为“待安装”。您可以立即开启批量下载：
                      </p>
                      {onStartBatchInstall && (
                        <button
                          onClick={() => {
                            onClose();
                            onStartBatchInstall();
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs flex items-center justify-center gap-1.5 shadow"
                        >
                          <HardDriveDownload className="w-4 h-4" />
                          <span>立即一键批量下载与安装这些工具</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={handleConfirmImport}
                      className="w-full py-3 px-4 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium text-xs transition-all shadow-md shadow-brand-600/20 flex items-center justify-center gap-2"
                    >
                      <Upload className="w-4 h-4" />
                      <span>确认导入清单到本机</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};
