import { AppItem, AppSettings, ExportManifest } from '../types';

const STORAGE_KEYS = {
  APPS: 'gitapp_hub_installed_apps',
  SETTINGS: 'gitapp_hub_settings',
  VIEW_MODE: 'gitapp_hub_view_mode',
};

export const DEFAULT_SETTINGS: AppSettings = {
  defaultInstallDir: 'D:\\Tools',
  githubToken: '',
  aiProvider: 'gemini',
  geminiApiKey: '',
  geminiModel: 'gemini-1.5-flash',
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  ollamaBaseUrl: 'http://localhost:11434',
  ollamaModel: 'qwen2.5:7b',
};

export class StorageService {
  static getSettings(): AppSettings {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (data) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(data) };
      }
    } catch (e) {
      console.error('Failed to load settings from storage:', e);
    }
    return DEFAULT_SETTINGS;
  }

  static saveSettings(settings: AppSettings): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.error('Failed to save settings to storage:', e);
    }
  }

  static getViewMode(): 'card' | 'list' {
    try {
      const mode = localStorage.getItem(STORAGE_KEYS.VIEW_MODE);
      if (mode === 'card' || mode === 'list') {
        return mode;
      }
    } catch (e) {
      console.error('Failed to load view mode from storage:', e);
    }
    return 'card';
  }

  static saveViewMode(mode: 'card' | 'list'): void {
    try {
      localStorage.setItem(STORAGE_KEYS.VIEW_MODE, mode);
    } catch (e) {
      console.error('Failed to save view mode to storage:', e);
    }
  }

  static getApps(): AppItem[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.APPS);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.error('Failed to load apps from storage:', e);
    }
    return [];
  }

  static saveApps(apps: AppItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.APPS, JSON.stringify(apps));
    } catch (e) {
      console.error('Failed to save apps to storage:', e);
    }
  }

  static addOrUpdateApp(app: AppItem): void {
    const apps = this.getApps();
    const index = apps.findIndex((a) => a.id === app.id);
    if (index >= 0) {
      apps[index] = {
        ...apps[index],
        ...app,
        userNotes: app.userNotes !== undefined ? app.userNotes : apps[index].userNotes,
        customTags: app.customTags !== undefined ? app.customTags : apps[index].customTags,
      };
    } else {
      apps.unshift(app);
    }
    this.saveApps(apps);
  }

  static removeApp(appId: string): void {
    const apps = this.getApps().filter((a) => a.id !== appId);
    this.saveApps(apps);
  }

  static exportManifest(): ExportManifest {
    const apps = this.getApps();
    return {
      version: '1.0.0',
      exportedAt: Date.now(),
      appCount: apps.length,
      apps,
    };
  }

  static downloadManifestFile(): void {
    const manifest = this.exportManifest();
    const jsonStr = JSON.stringify(manifest, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStr = new Date().toISOString().split('T')[0];
    const a = document.createElement('a');
    a.href = url;
    a.download = `gitapp-hub-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  static importManifest(
    manifest: ExportManifest,
    strategy: 'merge' | 'overwrite',
    defaultInstallDir: string
  ): { importedCount: number; newAppsCount: number } {
    if (!manifest.apps || !Array.isArray(manifest.apps)) {
      throw new Error('无效的清单文件格式，未找到 apps 数组');
    }

    const currentApps = strategy === 'overwrite' ? [] : this.getApps();
    const existingIds = new Set(currentApps.map((a) => a.id));
    let newAppsCount = 0;

    const importedApps: AppItem[] = manifest.apps.map((item) => {
      const isExisting = existingIds.has(item.id);
      if (!isExisting) newAppsCount++;

      // If app was already installed locally on Machine B, keep it installed
      const existing = currentApps.find((a) => a.id === item.id);
      if (existing && existing.status === 'installed' && existing.executablePath) {
        return {
          ...item,
          status: 'installed',
          installPath: existing.installPath,
          executablePath: existing.executablePath,
        };
      }

      const isBookmarked = item.isBookmarkedOnly || !item.assetName || item.assetName.includes('无安装包');

      return {
        ...item,
        status: isBookmarked ? 'bookmarked' : 'pending_install',
        installPath: isBookmarked ? '' : `${defaultInstallDir}\\${item.owner}_${item.repo}`,
        executablePath: '',
      };
    });

    if (strategy === 'overwrite') {
      this.saveApps(importedApps);
    } else {
      // Merge: update existing, append new
      const mergedMap = new Map<string, AppItem>();
      currentApps.forEach((a) => mergedMap.set(a.id, a));
      importedApps.forEach((a) => {
        const prev = mergedMap.get(a.id);
        if (prev) {
          mergedMap.set(a.id, {
            ...a,
            status: prev.status === 'installed' ? 'installed' : a.status,
            installPath: prev.installPath || a.installPath,
            executablePath: prev.executablePath || a.executablePath,
            userNotes: prev.userNotes || a.userNotes,
            customTags: Array.from(new Set([...(prev.customTags || []), ...(a.customTags || [])])),
          });
        } else {
          mergedMap.set(a.id, a);
        }
      });
      this.saveApps(Array.from(mergedMap.values()));
    }

    return {
      importedCount: importedApps.length,
      newAppsCount,
    };
  }
}
