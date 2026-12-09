export type ResourceCategory = 'program' | 'article' | 'book' | 'collection' | 'other';

export interface AISummary {
  oneSentence: string;
  coreFeatures: string[];
  useCases: string;
  tags: string[];
  category?: ResourceCategory;
  generatedBy: 'gemini' | 'openai' | 'ollama' | 'fallback';
}

export interface InstallProgressInfo {
  stage: 'idle' | 'connecting' | 'downloading' | 'installing' | 'completed' | 'error';
  percent: number;
  text: string;
  loadedBytes?: number;
  totalBytes?: number;
  speedBytesPerSec?: number;
  etaSeconds?: number;
  extractedFiles?: number;
  totalFiles?: number;
}

export interface AppItem {
  id: string; // owner_repo
  owner: string;
  repo: string;
  name: string;
  repoUrl: string;
  description: string;
  category?: ResourceCategory;
  installedVersion: string;
  latestVersion?: string;
  hasUpdate?: boolean;
  installedAt: number;
  lastLaunchedAt?: number;
  installPath: string;
  executablePath: string;
  assetName: string;
  aiSummary: AISummary;
  userNotes?: string;
  customTags?: string[];
  status: 'installed' | 'bookmarked' | 'pending_install' | 'installing' | 'updating' | 'error';
  isBookmarkedOnly?: boolean;
  errorMessage?: string;
}

export interface ExportManifest {
  version: string;
  exportedAt: number;
  appCount: number;
  apps: AppItem[];
}

export interface GitHubAsset {
  id: number;
  name: string;
  size: number;
  browser_download_url: string;
  score?: number;
  isRecommended?: boolean;
}

export interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  assets: GitHubAsset[];
}

export interface RepoInspectionResult {
  owner: string;
  repo: string;
  name: string;
  description: string;
  topics: string[];
  stars: number;
  license?: string;
  readmeSnippet: string;
  latestRelease: GitHubRelease | null;
  recommendedAsset: GitHubAsset | null;
  allAssets: GitHubAsset[];
}

export interface AppSettings {
  defaultInstallDir: string;
  githubToken: string;
  aiProvider: 'gemini' | 'openai' | 'ollama' | 'none';
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
}
