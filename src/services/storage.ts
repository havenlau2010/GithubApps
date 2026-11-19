import { AppItem, AppSettings } from '../types';

const STORAGE_KEYS = {
  APPS: 'gitapp_hub_installed_apps',
  SETTINGS: 'gitapp_hub_settings',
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
}
