/**
 * Tauri Bridge - abstraction layer between React frontend and native backend.
 * Provides real native execution when in Tauri app, and connects to Vite dev server API
 * when previewing in browser, ensuring Windows native actions (streaming download progress,
 * unzipping, launching, and explorer opening) work in both modes!
 */

export interface InstallResult {
  success: boolean;
  installPath: string;
  executablePath: string;
  error?: string;
}

export interface ActionResult {
  success: boolean;
  error?: string;
  notInstalled?: boolean;
  repairedExecutablePath?: string;
}

export interface ProgressInfo {
  stage: 'connecting' | 'downloading' | 'installing' | 'completed' | 'error';
  percent: number;
  text: string;
  loadedBytes?: number;
  totalBytes?: number;
  speedBytesPerSec?: number;
  etaSeconds?: number;
  extractedFiles?: number;
  totalFiles?: number;
}

export class TauriBridge {
  static isTauri(): boolean {
    return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  }

  /**
   * Native invoke wrapper
   */
  private static async invoke<T>(cmd: string, args?: Record<string, any>): Promise<T> {
    if (this.isTauri()) {
      const { invoke } = await import('@tauri-apps/api/core');
      return await invoke<T>(cmd, args);
    }
    throw new Error('Not running inside Tauri');
  }

  /**
   * Pick a directory on Windows via native dialog
   */
  static async selectDirectory(defaultPath?: string): Promise<string | null> {
    if (this.isTauri()) {
      try {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const selected = await open({
          directory: true,
          multiple: false,
          defaultPath,
        });
        return (selected as string) || null;
      } catch (e) {
        console.error('Directory picker failed:', e);
      }
    }
    return window.prompt('请输入目标安装目录 (例如 D:\\Tools):', defaultPath || 'D:\\Tools');
  }

  /**
   * Download and install the asset package with real streaming progress
   */
  static async installAppWithProgress(
    appId: string,
    downloadUrl: string,
    assetName: string,
    targetDir: string,
    onProgress: (info: ProgressInfo) => void
  ): Promise<InstallResult> {
    if (this.isTauri()) {
      onProgress({ stage: 'connecting', percent: 2, text: '正在初始化下载通道...' });

      try {
        const { Channel, invoke } = await import('@tauri-apps/api/core');
        const onEvent = new Channel<ProgressInfo>();
        onEvent.onmessage = (msg) => {
          onProgress({
            stage: msg.stage || 'downloading',
            percent: msg.percent ?? 0,
            text: msg.text || '',
            loadedBytes: msg.loadedBytes,
            totalBytes: msg.totalBytes,
            speedBytesPerSec: msg.speedBytesPerSec,
            etaSeconds: msg.etaSeconds,
            extractedFiles: msg.extractedFiles,
            totalFiles: msg.totalFiles,
          });
        };

        const res = await invoke<InstallResult>('install_app', {
          appId,
          downloadUrl,
          assetName,
          targetDir,
          onEvent,
        });
        onProgress({ stage: 'completed', percent: 100, text: '安装完成！主程序已就绪。' });
        return res;
      } catch (e: any) {
        return {
          success: false,
          installPath: '',
          executablePath: '',
          error: e?.message || String(e),
        };
      }
    }

    // In browser preview mode: connect to /api/install-stream via EventSource
    return new Promise((resolve) => {
      const query = new URLSearchParams({
        appId,
        downloadUrl,
        assetName,
        targetDir,
      }).toString();

      const es = new EventSource(`/api/install-stream?${query}`);

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'progress') {
            onProgress({
              stage: data.stage,
              percent: data.percent,
              text: data.text,
              loadedBytes: data.loadedBytes,
              totalBytes: data.totalBytes,
              speedBytesPerSec: data.speedBytesPerSec,
              etaSeconds: data.etaSeconds,
              extractedFiles: data.extractedFiles,
              totalFiles: data.totalFiles,
            });
          } else if (data.type === 'done') {
            es.close();
            onProgress({
              stage: 'completed',
              percent: 100,
              text: data.text || '安装完成！',
              loadedBytes: data.loadedBytes,
              totalBytes: data.totalBytes,
            });
            resolve({
              success: true,
              installPath: data.installPath,
              executablePath: data.executablePath,
            });
          } else if (data.type === 'error') {
            es.close();
            resolve({
              success: false,
              installPath: '',
              executablePath: '',
              error: data.error || '下载安装失败',
            });
          }
        } catch (err: any) {
          console.error('SSE parse error:', err);
        }
      };

      es.onerror = () => {
        es.close();
        // Fallback to standard POST install
        this.installApp(appId, downloadUrl, assetName, targetDir).then(resolve);
      };
    });
  }

  /**
   * Fallback standard install without streaming
   */
  static async installApp(
    appId: string,
    downloadUrl: string,
    assetName: string,
    targetDir: string
  ): Promise<InstallResult> {
    if (this.isTauri()) {
      try {
        const { Channel, invoke } = await import('@tauri-apps/api/core');
        return await invoke<InstallResult>('install_app', {
          appId,
          downloadUrl,
          assetName,
          targetDir,
          onEvent: new Channel<ProgressInfo>(),
        });
      } catch (e: any) {
        return {
          success: false,
          installPath: '',
          executablePath: '',
          error: e?.message || String(e),
        };
      }
    }

    try {
      const res = await fetch('/api/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appId, downloadUrl, assetName, targetDir }),
      });
      const data = await res.json();
      return data;
    } catch (e: any) {
      console.error('Install via backend bridge failed:', e);
      return {
        success: false,
        installPath: '',
        executablePath: '',
        error: `下载执行失败: ${e?.message || '无法连接后台下载服务'}`,
      };
    }
  }

  /**
   * Launch the installed executable on Windows
   */
  static async launchApp(
    executablePath: string,
    installPath?: string,
    appId?: string
  ): Promise<ActionResult> {
    if (!executablePath && !installPath) {
      return { success: false, error: '未指定可执行文件或安装路径' };
    }

    if (this.isTauri()) {
      try {
        const ok = await this.invoke<boolean>('launch_app', { executablePath });
        return { success: ok };
      } catch (e: any) {
        console.error('Failed to launch app via Tauri:', e);
        return { success: false, error: e?.message || String(e) };
      }
    }

    // In browser mode: invoke Vite backend bridge
    try {
      const res = await fetch('/api/launch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ executablePath, installPath, appId }),
      });
      const data = await res.json();
      return data;
    } catch (e: any) {
      console.warn('Vite bridge api unreachable:', e);
      return {
        success: false,
        error: '无法连接本地启动服务，请在桌面端运行或检查本地服务',
      };
    }
  }

  /**
   * Rescan directory to find main .exe
   */
  static async rescanExecutable(
    installPath: string,
    appId: string
  ): Promise<{ success: boolean; executablePath?: string; error?: string }> {
    try {
      const res = await fetch('/api/rescan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ installPath, appId }),
      });
      return await res.json();
    } catch (e: any) {
      return { success: false, error: e?.message || '连接扫描服务失败' };
    }
  }

  /**
   * Open directory in Windows File Explorer
   */
  static async openDirectory(dirPath: string): Promise<ActionResult> {
    if (!dirPath) {
      return { success: false, error: '未指定目录路径' };
    }

    if (this.isTauri()) {
      try {
        const ok = await this.invoke<boolean>('open_directory', { dirPath });
        return { success: ok };
      } catch (e: any) {
        console.error('Failed to open directory via Tauri:', e);
        return { success: false, error: e?.message || String(e) };
      }
    }

    // In browser mode: invoke Vite backend bridge
    try {
      const res = await fetch('/api/open-dir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dirPath }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('Vite bridge api unreachable:', e);
    }
    return { success: true };
  }

  /**
   * Uninstall app and clean files
   */
  static async uninstallApp(installPath: string, executablePath: string): Promise<ActionResult> {
    if (this.isTauri()) {
      try {
        const ok = await this.invoke<boolean>('uninstall_app', { installPath, executablePath });
        return { success: ok };
      } catch (e: any) {
        console.error('Failed to uninstall app via Tauri:', e);
        return { success: false, error: e?.message || String(e) };
      }
    }

    // In browser mode: invoke Vite backend bridge
    try {
      const res = await fetch('/api/uninstall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ installPath, executablePath }),
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('Vite bridge api unreachable:', e);
    }
    return { success: true };
  }
}
