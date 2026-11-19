import React, { useState } from 'react';
import {
  X,
  Settings,
  Folder,
  Key,
  Bot,
  Save,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Zap,
} from 'lucide-react';
import { AppSettings } from '../types';
import { TauriBridge } from '../services/tauriBridge';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
}) => {
  if (!isOpen) return null;

  const [formData, setFormData] = useState<AppSettings>({ ...settings });
  const [testingStatus, setTestingStatus] = useState<'idle' | 'testing' | 'success' | 'failed'>('idle');
  const [testResultMsg, setTestResultMsg] = useState<string | null>(null);

  const handleBrowseDir = async () => {
    const dir = await TauriBridge.selectDirectory(formData.defaultInstallDir);
    if (dir) {
      setFormData((prev) => ({ ...prev, defaultInstallDir: dir }));
    }
  };

  const handleTestAI = async () => {
    setTestingStatus('testing');
    setTestResultMsg(null);

    try {
      if (formData.aiProvider === 'gemini') {
        if (!formData.geminiApiKey) throw new Error('请先填入 Gemini API Key');
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${formData.geminiModel || 'gemini-1.5-flash'}:generateContent?key=${formData.geminiApiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Respond with "OK" in JSON: {"status":"OK"}' }] }],
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      } else if (formData.aiProvider === 'openai') {
        if (!formData.openaiApiKey) throw new Error('请先填入 OpenAI API Key');
        const url = `${(formData.openaiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '')}/chat/completions`;
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${formData.openaiApiKey}`,
          },
          body: JSON.stringify({
            model: formData.openaiModel || 'gpt-4o-mini',
            messages: [{ role: 'user', content: 'hi' }],
            max_tokens: 5,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      } else if (formData.aiProvider === 'ollama') {
        const url = `${(formData.ollamaBaseUrl || 'http://localhost:11434').replace(/\/+$/, '')}/api/tags`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Ollama 服务未响应: HTTP ${res.status}`);
      }
      setTestingStatus('success');
      setTestResultMsg('AI 接口连接成功！');
    } catch (e: any) {
      setTestingStatus('failed');
      setTestResultMsg(`连接测试失败: ${e.message}`);
    }
  };

  const handleSave = () => {
    onSaveSettings(formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-slate-800 text-slate-200">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-white text-base">全局设置</h2>
              <p className="text-xs text-slate-400">配置安装目录、GitHub API 与 AI 摘要大模型</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Section 1: Storage Dir */}
          <div className="space-y-2">
            <label className="block font-medium text-slate-200 flex items-center gap-1.5">
              <Folder className="w-4 h-4 text-brand-400" />
              <span>默认软件安装根目录</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={formData.defaultInstallDir}
                onChange={(e) => setFormData({ ...formData, defaultInstallDir: e.target.value })}
                className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 font-mono focus:outline-none focus:border-brand-500"
              />
              <button
                onClick={handleBrowseDir}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors shrink-0"
              >
                浏览...
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              每个通过 URL 安装的开源工具将在此目录下创建独立的子文件夹，便于集中隔离管理与干净卸载。
            </p>
          </div>

          {/* Section 2: GitHub Token */}
          <div className="space-y-2">
            <label className="block font-medium text-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Key className="w-4 h-4 text-amber-400" />
                <span>GitHub Personal Access Token (可选)</span>
              </div>
              <a
                href="https://github.com/settings/tokens/new"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-brand-400 hover:underline flex items-center gap-1"
              >
                <span>前往生成 Token</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </label>
            <input
              type="password"
              value={formData.githubToken}
              onChange={(e) => setFormData({ ...formData, githubToken: e.target.value })}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxx (不填时受限于 60次/小时 限制)"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-slate-200 font-mono focus:outline-none focus:border-brand-500"
            />
          </div>

          {/* Section 3: AI Provider */}
          <div className="space-y-3 pt-3 border-t border-slate-800/80">
            <label className="block font-medium text-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Bot className="w-4 h-4 text-brand-400" />
                <span>AI 功能画像提供商 (用于深度研读 README 萃取特性)</span>
              </div>
            </label>

            {/* Provider Tabs */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'gemini', label: 'Google Gemini' },
                { id: 'openai', label: 'OpenAI/兼容' },
                { id: 'ollama', label: '本地 Ollama' },
                { id: 'none', label: '无 AI (仅规则)' },
              ].map((p) => (
                <button
                  key={p.id}
                  onClick={() => setFormData({ ...formData, aiProvider: p.id as any })}
                  className={`py-2 px-2 rounded-xl text-center font-medium transition-all ${
                    formData.aiProvider === p.id
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-slate-950 text-slate-400 border border-slate-800 hover:bg-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Config Fields by Provider */}
            {formData.aiProvider === 'gemini' && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div>
                  <label className="block text-slate-300 mb-1">Gemini API Key:</label>
                  <input
                    type="password"
                    value={formData.geminiApiKey}
                    onChange={(e) => setFormData({ ...formData, geminiApiKey: e.target.value })}
                    placeholder="AIzaSy..."
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">模型名称:</label>
                  <input
                    type="text"
                    value={formData.geminiModel}
                    onChange={(e) => setFormData({ ...formData, geminiModel: e.target.value })}
                    placeholder="gemini-1.5-flash"
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200"
                  />
                </div>
              </div>
            )}

            {formData.aiProvider === 'openai' && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div>
                  <label className="block text-slate-300 mb-1">Base URL (支持 DeepSeek / 代理等):</label>
                  <input
                    type="text"
                    value={formData.openaiBaseUrl}
                    onChange={(e) => setFormData({ ...formData, openaiBaseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">API Key:</label>
                  <input
                    type="password"
                    value={formData.openaiApiKey}
                    onChange={(e) => setFormData({ ...formData, openaiApiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Model Name:</label>
                  <input
                    type="text"
                    value={formData.openaiModel}
                    onChange={(e) => setFormData({ ...formData, openaiModel: e.target.value })}
                    placeholder="gpt-4o-mini 或 deepseek-chat"
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200"
                  />
                </div>
              </div>
            )}

            {formData.aiProvider === 'ollama' && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div>
                  <label className="block text-slate-300 mb-1">Ollama Base URL:</label>
                  <input
                    type="text"
                    value={formData.ollamaBaseUrl}
                    onChange={(e) => setFormData({ ...formData, ollamaBaseUrl: e.target.value })}
                    placeholder="http://localhost:11434"
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">本地模型名称 (需已 ollama pull):</label>
                  <input
                    type="text"
                    value={formData.ollamaModel}
                    onChange={(e) => setFormData({ ...formData, ollamaModel: e.target.value })}
                    placeholder="qwen2.5:7b 或 llama3.2"
                    className="w-full px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-slate-200"
                  />
                </div>
              </div>
            )}

            {/* Test connection */}
            {formData.aiProvider !== 'none' && (
              <div className="flex items-center justify-between pt-1">
                <button
                  onClick={handleTestAI}
                  disabled={testingStatus === 'testing'}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-brand-300 font-medium transition-colors"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{testingStatus === 'testing' ? '正在连接测试...' : '测试 AI 接口连通性'}</span>
                </button>

                {testResultMsg && (
                  <span
                    className={`flex items-center gap-1 text-[11px] ${
                      testingStatus === 'success' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {testingStatus === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{testResultMsg}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/50 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-medium text-xs transition-all flex items-center gap-2 shadow-md shadow-brand-600/20"
          >
            <Save className="w-4 h-4" />
            <span>保存配置</span>
          </button>
        </div>
      </div>
    </div>
  );
};
